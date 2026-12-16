<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref } from 'vue';
import axios from 'axios';
import { createApi } from './services/api';
import { Utilities } from './services/utilities';
import { translate } from './services/language.js';
import { askConfirm, setDialogLabels } from './services/dialog.js';
import { setNotifyLabels } from './services/notify.js';
import BuilderPanel from './components/builder/BuilderPanel.vue';
import BuilderTree from './components/builder/BuilderTree.vue';
import 'bootstrap/scss/bootstrap.scss'
import './assets/base.scss'
import './assets/builder.scss'

/**
 * The front-end builder: the settings on the left, the real page in a frame on the right.
 *
 * The server keeps a draft of the layout that is checked out to the editor (task=builder.* of
 * com_astroid). The frame shows a page of the site rendered with that draft. Its script,
 * builder-canvas.js, tells this app what the editor points at; this app tells it to refresh after
 * every change of the draft.
 *
 * The page is a document of its own, like the one of Template Options, so the settings look the
 * same in both.
 *
 * config: endpoint, token, target ({style} or {type, template, name}), title, return, text, theme,
 * colorMode (1 when the template has a dark colour mode), keepalive ({url, interval}), constant
 * and language (the same as the Layout Builder gets).
 */
const props = defineProps(['config']);
const config = props.config;
const t = config.text || {};
const KINDS = ['section', 'row', 'column', 'element'];

provide('theme', ref(config.theme === 'dark' ? 'dark' : 'light'));
provide('constant', config.constant);
provide('language', config.language);
provide('api', createApi(config.constant));
provide('promotion', ref(null));
provide('utilities', Utilities());
// The dialogs and messages of the shared field components, in the language of the CMS.
setDialogLabels({
    cancel: translate(config.language, 'ASTROID_MANAGER_CANCEL', 'Cancel'),
    ok: translate(config.language, 'ASTROID_MANAGER_OK', 'OK'),
    yes: translate(config.language, 'ASTROID_MANAGER_YES', 'Yes'),
    confirm: translate(config.language, 'ASTROID_MANAGER_CONFIRM_LABEL', 'Please confirm'),
    notice: translate(config.language, 'ASTROID_MANAGER_NOTICE_LABEL', 'Notice'),
});
setNotifyLabels({
    close: translate(config.language, 'ASTROID_MANAGER_CLOSE', 'Close'),
    error: translate(config.language, 'ASTROID_MANAGER_ERROR_LABEL', 'Error'),
    requestFailed: translate(config.language, 'ASTROID_MANAGER_REQUEST_FAILED', 'The request failed. Check your connection and try again.'),
});

const layout = ref(null);
const target = ref(null);
const frame = ref(null);
const side = ref(null);
const frameUrl = ref('');
const state = ref('loading');      // loading | ready | ended
const sync = ref('');              // '' | draft | saving | saved
const dirty = ref(false);
const busy = ref(false);
const interact = ref(false);
const notice = ref(null);          // { type, text, action?, actionText? }
const selected = ref('');          // the path of the selected part
const panelKey = ref(0);
const onPage = ref({});            // the paths the page shows

let previewUrl = '';
let renewTimer = null;
let treeScroll = 0;
let aliveTimer = null;
let draftTimer = null;
let sending = false;
let again = false;
let leaving = false;

// ---- server ---------------------------------------------------------------------------------

function fields(task, extra) {
    const data = new URLSearchParams();
    data.append('option', 'com_astroid');
    data.append('task', 'builder.' + task);
    data.append(config.token, '1');
    Object.keys(config.target).forEach(key => data.append(key, config.target[key]));
    Object.keys(extra || {}).forEach(key => data.append(key, extra[key]));
    return data;
}
async function post(task, extra) {
    const response = await axios.post(config.endpoint, fields(task, extra), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    if (!response.data || response.data.success !== true) {
        const error = new Error(response.data && response.data.message ? response.data.message : 'Unexpected answer');
        error.response = response;
        throw error;
    }
    return response.data.data;
}
// The messages of the server are escaped for HTML: show them as text.
function plain(message) {
    return new DOMParser().parseFromString(String(message || ''), 'text/html').body.textContent || '';
}
function fail(error) {
    const status = error && error.response ? error.response.status : 0;
    const message = plain(error && error.response && error.response.data && error.response.data.message ? error.response.data.message : (error && error.message));
    if (status === 423 || status === 403) {
        // The lock or the login is gone: nothing more can be saved from this page.
        state.value = 'ended';
        notice.value = { type: 'danger', text: message || t.lockLost, action: reload, actionText: t.reload };
    } else {
        notice.value = { type: 'danger', text: message || t.error };
    }
}
function reload() {
    leaving = true;
    window.location.reload();
}

// ---- the layout -----------------------------------------------------------------------------

function nodeAt(path) {
    const [s, r, c, e] = String(path).split('/');
    let node = layout.value && Array.isArray(layout.value.sections) ? layout.value.sections[s] : null;
    if (!node || r === undefined) return node || null;
    node = Array.isArray(node.rows) ? node.rows[r] : null;
    if (!node || c === undefined) return node || null;
    node = Array.isArray(node.cols) ? node.cols[c] : null;
    if (!node || e === undefined) return node || null;
    return Array.isArray(node.elements) ? node.elements[e] || null : null;
}
function kindOf(path) {
    return KINDS[String(path).split('/').length - 1] || 'element';
}
function formType(path, node) {
    const kind = kindOf(path);
    return kind === 'element' ? node.type : kind;
}
function titleOf(node) {
    const param = Array.isArray(node.params) ? node.params.find(item => item.name === 'title') : null;
    const title = param && typeof param.value === 'string' ? param.value : '';
    return title.indexOf('<') === -1 ? title : plain(title);
}
function labelOf(path, node) {
    const form = config.constant.form_template[formType(path, node)];
    if (form && form.info && typeof form.info.title === 'string' && form.info.title !== '') {
        return form.info.title;
    }
    const type = String(formType(path, node) || '').replace(/_/g, ' ');
    return type.charAt(0).toUpperCase() + type.slice(1);
}
const tree = computed(() => {
    const items = [];
    const add = (path, node, depth) => {
        items.push({ path, kind: kindOf(path), depth, label: labelOf(path, node), title: titleOf(node), onPage: onPage.value[path] === true });
    };
    ((layout.value && layout.value.sections) || []).forEach((section, s) => {
        add(String(s), section, 0);
        (section.rows || []).forEach((row, r) => {
            add(s + '/' + r, row, 1);
            (row.cols || []).forEach((col, c) => {
                add(s + '/' + r + '/' + c, col, 2);
                (col.elements || []).forEach((element, e) => add(s + '/' + r + '/' + c + '/' + e, element, 3));
            });
        });
    });
    return items;
});
const selectedNode = computed(() => selected.value !== '' ? nodeAt(selected.value) : null);
const selectedForm = computed(() => {
    const node = selectedNode.value;
    return node ? config.constant.form_template[formType(selected.value, node)] || null : null;
});
// Whether the template has a light and a dark colour mode: colour fields then take two colours.
const colorMode = parseInt(config.colorMode, 10) === 1 ? 1 : 0;
const layoutType = computed(() => target.value && target.value.type !== 'style' ? target.value.type : '');

// ---- the frame ------------------------------------------------------------------------------

function tell(message) {
    if (frame.value && frame.value.contentWindow) {
        message.source = 'astroid-builder';
        frame.value.contentWindow.postMessage(message, window.location.origin);
    }
}
// Whether a part of the page belongs to the layout that is being edited.
function own(element) {
    if (!target.value) {
        return false;
    }
    if (target.value.type === 'layouts' || target.value.type === 'article_layouts') {
        return element.layoutType === target.value.type && element.layout === target.value.name;
    }
    return element.layout === '';
}
function onMessage(event) {
    const data = event.data;
    if (event.origin !== window.location.origin || !frame.value || event.source !== frame.value.contentWindow || !data || data.source !== 'astroid-canvas') {
        return;
    }
    if (data.type === 'ready') {
        const paths = {};
        (data.elements || []).filter(own).forEach(element => { paths[element.path] = true; });
        onPage.value = paths;
        tell({ type: 'interact', enabled: interact.value });
        if (selected.value !== '') {
            tell({ type: 'select', path: selected.value, layout: selectionLayout().layout, layoutType: selectionLayout().layoutType });
        }
    } else if (data.type === 'select' && data.element) {
        if (!own(data.element)) {
            notice.value = { type: 'info', text: (data.element.layout !== '' ? t.foreign : t.foreignPage).replace('%s', data.element.layout) };
            return;
        }
        if (notice.value && notice.value.type === 'info') {
            notice.value = null;
        }
        select(data.element.path, false);
    } else if (data.type === 'error') {
        notice.value = { type: 'warning', text: t.previewError };
    }
}
function selectionLayout() {
    const named = target.value && (target.value.type === 'layouts' || target.value.type === 'article_layouts');
    return { layout: named ? target.value.name : '', layoutType: named ? target.value.type : '' };
}
function select(path, inFrame) {
    if (!nodeAt(path)) {
        return;
    }
    // The list and the settings share one scrolling column: the settings start at their top,
    // and the list is found again where it was left.
    if (side.value) {
        if (selected.value === '') {
            treeScroll = side.value.scrollTop;
        }
        nextTick(() => { if (side.value) side.value.scrollTop = 0; });
    }
    selected.value = path;
    panelKey.value++;
    if (inFrame) {
        tell({ type: 'select', path, layout: selectionLayout().layout, layoutType: selectionLayout().layoutType });
    }
}
function deselect() {
    selected.value = '';
    nextTick(() => { if (side.value) side.value.scrollTop = treeScroll; });
}
function toggleInteract() {
    interact.value = !interact.value;
    tell({ type: 'interact', enabled: interact.value });
}

// ---- the session ----------------------------------------------------------------------------

async function open(first) {
    const data = await post('open');
    layout.value = data.layout;
    target.value = data.target;
    previewUrl = data.preview;
    dirty.value = data.resumed === true;
    if (first || frameUrl.value === '') {
        frameUrl.value = previewUrl;
    }
    if (first && data.conflict) {
        notice.value = { type: 'warning', text: t.conflict };
    } else if (first && data.resumed) {
        notice.value = { type: 'info', text: t.resumed, action: discard, actionText: t.discard };
    }
    // The address of the preview is valid for a limited time: take a new one before it ends.
    clearTimeout(renewTimer);
    renewTimer = setTimeout(renew, Math.max(60, (data.lifetime || 7200) - 600) * 1000);
    state.value = 'ready';
}
async function renew() {
    try {
        await flush();
        await open(false);
        frameUrl.value = previewUrl;
    } catch (error) {
        fail(error);
    }
}
function applyParams(path, params) {
    const node = nodeAt(path);
    if (!node || state.value !== 'ready') {
        return;
    }
    node.params = params;
    scheduleDraft();
}
function scheduleDraft() {
    dirty.value = true;
    sync.value = 'draft';
    clearTimeout(draftTimer);
    draftTimer = setTimeout(sendDraft, 300);
}
async function sendDraft() {
    clearTimeout(draftTimer);
    draftTimer = null;
    if (sending) {
        again = true;
        return;
    }
    sending = true;
    try {
        await post('draft', { layout: JSON.stringify(layout.value) });
        tell({ type: 'refresh' });
        if (sync.value === 'draft' && !again && draftTimer === null) {
            sync.value = '';
        }
    } catch (error) {
        fail(error);
    } finally {
        sending = false;
        if (again) {
            again = false;
            sendDraft();
        }
    }
}
// Wait until every change is on the server.
async function flush() {
    if (draftTimer !== null) {
        await sendDraft();
    }
    while (sending || again) {
        await new Promise(resolve => setTimeout(resolve, 50));
    }
}
async function save() {
    if (busy.value || state.value !== 'ready') {
        return;
    }
    busy.value = true;
    sync.value = 'saving';
    try {
        // Let the panel hand over a change that is still waiting.
        await new Promise(resolve => setTimeout(resolve, 300));
        await flush();
        try {
            await post('save');
        } catch (error) {
            if (!error.response || error.response.status !== 409) {
                throw error;
            }
            if (!await askConfirm(plain(error.response.data.message), { confirmText: t.saveAnyway, danger: true })) {
                sync.value = '';
                return;
            }
            await post('save', { force: 1 });
        }
        // Saving checks the layout in. Check it out again so the editor can carry on.
        await open(false);
        dirty.value = false;
        sync.value = 'saved';
        notice.value = null;
    } catch (error) {
        sync.value = '';
        fail(error);
    } finally {
        busy.value = false;
    }
}
async function discard() {
    if (!await askConfirm(t.discardConfirm, { confirmText: t.discard, danger: true })) {
        return;
    }
    busy.value = true;
    try {
        await flush();
        await post('close');
        selected.value = '';
        await open(false);
        tell({ type: 'refresh' });
        notice.value = null;
    } catch (error) {
        fail(error);
    } finally {
        busy.value = false;
    }
}
async function close() {
    if (state.value === 'ready') {
        if (dirty.value && !await askConfirm(t.closeConfirm, { confirmText: t.closeDiscard, danger: true })) {
            return;
        }
        busy.value = true;
        try {
            await flush();
            await post('close');
        } catch (error) {
            // Leaving anyway: an administrator can check the layout in.
        }
    }
    leaving = true;
    window.location.href = config.return;
}
// The tab is closed or left some other way: give the lock back and keep the draft.
function onPageHide() {
    if (leaving || state.value !== 'ready' || !navigator.sendBeacon) {
        return;
    }
    navigator.sendBeacon(config.endpoint, fields('close', { keep: 1 }));
}
function onBeforeUnload(event) {
    if (!leaving && state.value === 'ready' && (dirty.value || draftTimer !== null || sending)) {
        event.preventDefault();
        event.returnValue = '';
    }
}

const statusText = computed(() => {
    if (state.value === 'loading') return t.loading;
    if (sync.value === 'saving') return t.saving;
    if (sync.value === 'draft') return t.updating;
    if (sync.value === 'saved' && !dirty.value) return t.saved;
    return dirty.value ? t.unsaved : '';
});

onMounted(async () => {
    window.addEventListener('message', onMessage);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    // The page has no keep-alive of Joomla: keep the session while the builder is open.
    if (config.keepalive && config.keepalive.url && config.keepalive.interval > 0) {
        aliveTimer = setInterval(() => {
            fetch(config.keepalive.url, { credentials: 'same-origin', cache: 'no-store' }).catch(() => {});
        }, config.keepalive.interval);
    }
    try {
        await open(true);
    } catch (error) {
        fail(error);
        state.value = 'ended';
    }
});
onBeforeUnmount(() => {
    window.removeEventListener('message', onMessage);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('beforeunload', onBeforeUnload);
    clearTimeout(renewTimer);
    clearTimeout(draftTimer);
    clearInterval(aliveTimer);
});
</script>
<template>
    <div class="as-builder" :class="{ 'as-builder-interact': interact }">
        <header class="as-builder-bar">
            <button type="button" class="btn btn-sm btn-as btn-as-light" :disabled="busy" @click="close">&larr; {{ t.close }}</button>
            <h1 class="as-builder-title text-truncate">{{ config.title }}</h1>
            <span class="as-builder-status" role="status" aria-live="polite">{{ statusText }}</span>
            <div class="as-builder-actions">
                <button type="button" class="btn btn-sm btn-as" :class="interact ? 'btn-as-primary' : 'btn-as-light'" :aria-pressed="interact ? 'true' : 'false'" :title="t.interactHint" :disabled="state !== 'ready'" @click="toggleInteract">{{ t.interact }}</button>
                <button type="button" class="btn btn-sm btn-as btn-as-primary" :disabled="busy || state !== 'ready' || !dirty" @click="save">{{ t.save }}</button>
            </div>
        </header>
        <div v-if="notice" class="as-builder-notice alert m-0 rounded-0" :class="`alert-` + notice.type" role="alert">
            <span>{{ notice.text }}</span>
            <button v-if="notice.action" type="button" class="btn btn-sm btn-as btn-as-light ms-3" @click="notice.action">{{ notice.actionText }}</button>
            <button v-if="state === 'ready'" type="button" class="btn-close ms-auto" :aria-label="t.dismiss" @click="notice = null"></button>
        </div>
        <div class="as-builder-body">
            <aside ref="side" class="as-builder-side">
                <template v-if="state === 'ready'">
                    <BuilderPanel v-if="selectedNode && selectedForm" :key="panelKey" :path="selected" :element="selectedNode" :form="selectedForm" :label="labelOf(selected, selectedNode)" :colorMode="colorMode" :layoutType="layoutType" :text="t" @update:params="applyParams" @close="deselect" />
                    <template v-else>
                        <p v-if="selectedNode" class="alert alert-warning m-3">{{ t.noSettings }}</p>
                        <BuilderTree :items="tree" :selected="selected" :text="t" @select="(path) => select(path, true)" />
                    </template>
                </template>
                <p v-else-if="state === 'loading'" class="p-3 m-0">{{ t.loading }}</p>
            </aside>
            <main class="as-builder-canvas">
                <iframe v-if="frameUrl !== '' && state !== 'ended'" ref="frame" :src="frameUrl" :title="t.preview"></iframe>
            </main>
        </div>
    </div>
</template>
