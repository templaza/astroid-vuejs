<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
import axios from 'axios';
import { createApi } from './services/api';
import { Utilities } from './services/utilities';
import { translate } from './services/language.js';
import { askConfirm, setDialogLabels } from './services/dialog.js';
import { setNotifyLabels } from './services/notify.js';
import * as ops from './services/builderLayout.js';
import BuilderAi from './components/builder/BuilderAi.vue';
import BuilderAiAction from './components/builder/BuilderAiAction.vue';
import BuilderElements from './components/builder/BuilderElements.vue';
import BuilderPanel from './components/builder/BuilderPanel.vue';
import BuilderTree from './components/builder/BuilderTree.vue';
import LayoutGrid from './components/helpers/LayoutGrid.vue';
import SelectElement from './components/helpers/SelectElement.vue';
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
 * and language (the same as the Layout Builder gets), and ai when the AI may be used here
 * ({languages, language, open}: open starts the builder with the AI dialog).
 */
const props = defineProps(['config']);
const config = props.config;
// The texts come from the language file of com_astroid. The English ones stand in for texts a
// framework that is older than this app does not have yet.
const t = Object.assign({
    undo: 'Undo',
    moveUp: 'Move up',
    elements: 'Elements',
    elementsSearch: 'Search elements…',
    elementsNone: 'No element matches your search.',
    elementsSublayouts: 'Sub layouts',
    inlineHint: 'Double-click the text in the page to type it there.',
    paddingTop: 'Padding top',
    paddingBottom: 'Padding bottom',
    addHere: 'A click adds the element to: %s',
    addNew: 'A click adds the element to a new section at the end of the page.',
    collapseAll: 'Collapse all',
    expandAll: 'Expand all',
    toggleSection: 'Show or hide what is in this section',
    previewPage: 'Page: %s',
    previewAlone: 'Shown on its own: this page does not use the layout',
    previewNoArticle: 'No published article uses this layout yet, so there is nothing to show',
    previewFirst: 'Back to the first page',
    moveDown: 'Move down',
    redo: 'Redo',
    addSection: 'Add Section',
    addRow: 'Add a row to this section',
    addElement: 'Add Element',
    editColumns: 'Edit Columns',
    duplicate: 'Duplicate',
    remove: 'Remove',
    toggle: 'Show or hide the element',
    drag: 'Drag to move',
    emptyColumn: 'Empty column',
    newSection: 'Astroid Section',
    sublayoutEdit: 'Edit sub layout',
    sublayoutHelp: 'This block is a sub layout. Its content is edited on its own, and a change shows in every layout that includes it. Unsaved changes to this layout are kept as a draft while you edit the sub layout.',
    sublayoutTitle: 'Sub layout: %s',
    tabsBack: 'Earlier tabs',
    tabsOn: 'More tabs',
    resizeSide: 'Drag to resize the sidebar. Double-click to reset the width.',
    aiButton: 'Create with AI',
    aiBeta: 'Beta',
    aiTitle: 'Create a page with AI',
    aiPrompt: 'Describe the page you want',
    aiPromptHint: 'For example: a landing page for a yoga studio, with the classes, the teachers, the prices and a contact form.',
    aiIdeas: 'Start from:',
    aiIdeaCompany: 'Company',
    aiIdeaCompanyText: 'An "About us" page for a company: who we are, what we do, our values, the team and how to reach us.',
    aiIdeaProduct: 'Product',
    aiIdeaProductText: 'A landing page for a product: what it does, its main features, what customers say, the prices, frequent questions and a call to action.',
    aiIdeaPortfolio: 'Portfolio',
    aiIdeaPortfolioText: 'A portfolio page: a short introduction, a gallery of recent work, the services offered, what clients say and a way to get in touch.',
    aiIdeaContact: 'Contact',
    aiIdeaContactText: 'A contact page: address, phone and opening hours, a contact form and frequent questions.',
    aiLanguage: 'Language of the page',
    aiPrivacy: 'Your description and the list of the widgets of this site are sent to the AI provider that is set in the options of Astroid.',
    aiCancel: 'Cancel',
    aiOutline: 'Suggest an outline',
    aiOutlining: 'Thinking about the page…',
    aiOutlineHelp: 'This is the page section by section. Change the texts, reorder, remove or add sections, then generate the page.',
    aiSectionName: 'Section',
    aiSectionBrief: 'What the section says',
    aiAddSection: 'Add a section',
    aiBack: 'Back',
    aiGenerate: 'Generate page',
    aiGenerating: 'Building section {n} of {total}: {name}',
    aiStop: 'Stop',
    aiDone: '{n} sections were added to the page. Undo takes them out again.',
    aiStopped: 'Stopped. {n} sections were added to the page.',
    aiFailed: 'The section "{name}" could not be built: {error}',
    aiRetry: 'Try again',
    aiSectionButton: 'Generate with AI',
    aiSectionTitle: 'Generate a section with AI',
    aiSectionPrompt: 'Describe the section',
    aiSectionPromptHint: 'For example: three reasons to choose us, each with an icon, a heading and two sentences.',
    aiSectionGenerate: 'Generate section',
    aiSectionNew: 'New section',
    aiSectionDone: 'The section was added to the page. Undo takes it out again.',
    aiIdeaLibrary: 'More ideas from the library…',
    aiActionHelp: 'The AI changes the texts of this widget: %s. Its design and settings stay as they are.',
    aiActionOption: 'What to do',
    aiActionLanguage: 'Language',
    aiActionNote: 'Anything else the AI should know (optional)',
    aiActionNoteHint: 'For example: mention the free trial.',
    aiActionPrivacy: 'The texts of this widget are sent to the AI provider that is set in the options of Astroid.',
    aiActionRun: 'Apply',
    aiActionWorking: 'Writing…',
    aiActionDone: 'The texts were changed. Undo brings the old ones back.',
    aiActionSame: 'The AI left the texts as they are.'
}, config.text || {});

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

// The width of the sidebar is the user's to set: drag the edge, or use the arrow keys on it. The
// browser remembers it. Without a width of the user's, the style sheet gives the width.
const SIDE_KEY = 'astroid.builder.side';
const SIDE_MIN = 240;
const sideWidth = ref(0);
let sideDrag = null;
function sideMax() {
    return Math.max(SIDE_MIN, Math.min(720, Math.round(window.innerWidth * 0.5)));
}
function sideFit(width) {
    return Math.max(SIDE_MIN, Math.min(sideMax(), Math.round(width)));
}
function sideNow() {
    return side.value ? Math.round(side.value.getBoundingClientRect().width) : SIDE_MIN;
}
function sideKeep() {
    try {
        if (sideWidth.value > 0) {
            window.localStorage.setItem(SIDE_KEY, String(sideWidth.value));
        } else {
            window.localStorage.removeItem(SIDE_KEY);
        }
    } catch (error) {
        // A browser that keeps nothing still resizes for this visit.
    }
}
function sideRestore() {
    try {
        const kept = parseInt(window.localStorage.getItem(SIDE_KEY) || '', 10);
        if (kept > 0) {
            sideWidth.value = sideFit(kept);
        }
    } catch (error) {
        // No kept width: the style sheet gives the width.
    }
}
function sideEndsRight() {
    return window.getComputedStyle(document.documentElement).direction === 'rtl';
}
function onSideDown(event) {
    if (event.button !== 0) {
        return;
    }
    event.preventDefault();
    sideDrag = { x: event.clientX, width: sideNow(), sign: sideEndsRight() ? -1 : 1 };
    // The pointer stays with the handle, also over the preview frame.
    event.currentTarget.setPointerCapture(event.pointerId);
    document.documentElement.classList.add('as-builder-resizing');
}
function onSideMove(event) {
    if (sideDrag) {
        sideWidth.value = sideFit(sideDrag.width + (event.clientX - sideDrag.x) * sideDrag.sign);
    }
}
function onSideUp() {
    if (!sideDrag) {
        return;
    }
    sideDrag = null;
    document.documentElement.classList.remove('as-builder-resizing');
    sideKeep();
}
function onSideKey(event) {
    const forward = sideEndsRight() ? 'ArrowLeft' : 'ArrowRight';
    const back = sideEndsRight() ? 'ArrowRight' : 'ArrowLeft';
    let width = 0;
    if (event.key === forward) {
        width = sideNow() + 16;
    } else if (event.key === back) {
        width = sideNow() - 16;
    } else if (event.key === 'Home') {
        width = SIDE_MIN;
    } else if (event.key === 'End') {
        width = sideMax();
    } else {
        return;
    }
    event.preventDefault();
    sideWidth.value = sideFit(width);
    sideKeep();
}
function sideReset() {
    sideWidth.value = 0;
    sideKeep();
}
function onSideRoom() {
    if (sideWidth.value > 0) {
        sideWidth.value = sideFit(sideWidth.value);
    }
}
const sideStyle = computed(() => (sideWidth.value > 0 ? { flexBasis: sideWidth.value + 'px' } : null));
const frameUrl = ref('');
const state = ref('loading');      // loading | ready | ended
const sync = ref('');              // '' | draft | saved
const saving = ref(false);         // a save is running: the Save button shows it
const dirty = ref(false);
const busy = ref(false);
const interact = ref(false);
const notice = ref(null);          // { type, text, action?, actionText? }
const selected = ref('');          // the path of the selected part
const panelKey = ref(0);
const onPage = ref({});            // the paths the page shows
const panel = ref(null);
const asking = ref(null);          // an open chooser: { what: 'grid'|'element', then }
const history = ref([]);           // the layout after every change, as text
const historyAt = ref(-1);

let previewUrl = '';
let renewTimer = null;
let treeScroll = 0;
// What the side shows while no part is selected: the elements to add, or the structure.
const sideTab = ref('elements');
// The part that was selected last: a new element goes next to it.
const lastTarget = ref('');
// The sections whose content is folded away in the structure list.
const folded = ref(new WeakSet());
const foldCount = ref(0);
function isFolded(node) {
    return foldCount.value >= 0 && folded.value.has(node);
}
function fold(node, on) {
    if (on) {
        folded.value.add(node);
    } else {
        folded.value.delete(node);
    }
    foldCount.value++;
}
function foldAll(on) {
    ((layout.value && layout.value.sections) || []).forEach(section => {
        if (on) {
            folded.value.add(section);
        } else {
            folded.value.delete(section);
        }
    });
    foldCount.value++;
}
const allFolded = computed(() => {
    const sections = (layout.value && layout.value.sections) || [];
    return foldCount.value >= 0 && sections.length > 0 && sections.every(section => folded.value.has(section));
});
function unfoldAt(path) {
    const section = path !== '' ? nodeAt(String(path).split('/')[0]) : null;
    if (section && folded.value.has(section)) {
        fold(section, false);
    }
}
let reveal = '';
let historyTimer = null;
let baseline = null;               // the saved layout as text, or null when the draft was resumed
let returned = false;              // the builder was opened again on the way back from a sub layout
let aliveTimer = null;
let draftTimer = null;
let sending = false;
let again = false;
let leaving = false;
// An id of this opened builder. The server notes which page holds the lock of the layout, so that
// the close this page sends while it is left cannot give back the lock of the page that follows
// it: after a reload that request can arrive later than the open of the new page.
const session = (() => {
    const bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        window.crypto.getRandomValues(bytes);
    } else {
        bytes.forEach((byte, index) => { bytes[index] = Math.floor(Math.random() * 256); });
    }
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
})();

// ---- server ---------------------------------------------------------------------------------

function fields(task, extra) {
    const data = new URLSearchParams();
    data.append('option', 'com_astroid');
    // A task of the builder, or the full name of one of another controller (ai.outline).
    data.append('task', task.indexOf('.') === -1 ? 'builder.' + task : task);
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
    return path === '' || !layout.value ? null : ops.nodeAt(layout.value, path);
}
const kindOf = ops.kindOf;
// Every part gets the lists the structure works on, so that something can be dropped into them.
function normalize(data) {
    const lists = ['sections', 'rows', 'cols', 'elements'];
    const walk = (node, depth) => {
        if (!Array.isArray(node[lists[depth]])) {
            node[lists[depth]] = [];
        }
        if (depth < 3) {
            node[lists[depth]].forEach(child => walk(child, depth + 1));
        }
    };
    walk(data, 0);
    return data;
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
// ---- the page that is shown -----------------------------------------------------------------

// In interact mode a link of the page leads to another page of the site. The builder then goes on
// with that page: the same layout, as that page shows it.
const page = ref({ url: '', title: '', path: '', first: true, alone: false });
function withoutToken(address) {
    try {
        const url = new URL(address, window.location.href);
        url.searchParams.delete('astroid_builder');
        url.searchParams.delete('astroid_builder_alone');
        url.hash = '';
        // The home page has two addresses: the folder and index.php in it.
        url.pathname = url.pathname.replace(/\/index\.php$/, '/');
        return url.href;
    } catch (error) {
        return '';
    }
}
function samePage(one, other) {
    return withoutToken(one) === withoutToken(other);
}
function tokenOf(address) {
    try {
        return new URL(address, window.location.href).searchParams.get('astroid_builder') || '';
    } catch (error) {
        return '';
    }
}
// What the address says about the page, for when the title does not tell pages apart.
function pathOf(address) {
    try {
        const url = new URL(withoutToken(address));
        url.searchParams.delete('templateStyle');
        return decodeURIComponent(url.pathname + url.search);
    } catch (error) {
        return '';
    }
}
// A sub layout that the page does not use has nothing to show there. The site can show it on its
// own instead: the same page address with one more parameter.
function isAlone(address) {
    try {
        return new URL(address, window.location.href).searchParams.get('astroid_builder_alone') === '1';
    } catch (error) {
        return false;
    }
}
function aloneUrl(address) {
    try {
        const url = new URL(address, window.location.href);
        url.searchParams.set('astroid_builder', tokenOf(previewUrl));
        url.searchParams.set('astroid_builder_alone', '1');
        url.hash = '';
        return url.href;
    } catch (error) {
        return '';
    }
}
// An article layout is seen on an article only. When the site has none that uses it, the builder
// starts on the home page, which shows nothing of the layout: say why.
const noArticle = computed(() => !!target.value && target.value.type === 'article_layouts' && page.value.url !== ''
    && Object.keys(onPage.value).length === 0 && !/[?&]view=article(&|$)/.test(previewUrl));
function firstPage() {
    // A frame that shows something else than a page of the builder does not listen: load anew.
    if (frameUrl.value !== previewUrl) {
        frameUrl.value = previewUrl;
    } else if (frame.value) {
        frame.value.src = previewUrl;
    }
}
function onMessage(event) {
    const data = event.data;
    if (event.origin !== window.location.origin || !frame.value || event.source !== frame.value.contentWindow || !data || data.source !== 'astroid-canvas') {
        return;
    }
    if (data.type === 'ready') {
        if (typeof data.url === 'string') {
            page.value = { url: data.url, title: typeof data.title === 'string' ? data.title : '', path: pathOf(data.url), first: samePage(data.url, previewUrl), alone: isAlone(data.url) };
        }
        const paths = {};
        (data.elements || []).filter(own).forEach(element => { paths[element.path] = true; });
        onPage.value = paths;
        if (target.value && target.value.type !== 'article_layouts' && Object.keys(paths).length === 0 && typeof data.url === 'string' && !isAlone(data.url)
            && layout.value && Array.isArray(layout.value.sections) && layout.value.sections.length > 0) {
            const next = aloneUrl(data.url);
            if (next !== '' && next !== frameUrl.value) {
                frameUrl.value = next;
                return;
            }
        }
        tell({ type: 'interact', enabled: interact.value });
        if (selected.value !== '') {
            tellSelection(true);
        }
    } else if (data.type === 'select' && data.element) {
        // A click inside a sub layout that the layout includes selects the element that includes it.
        const host = data.element.host;
        if (!own(data.element) && host && host.type === 'sublayout' && own(host) && nodeAt(host.path)) {
            if (notice.value && notice.value.type === 'info') {
                notice.value = null;
            }
            select(host.path, false);
            return;
        }
        if (!own(data.element)) {
            notice.value = { type: 'info', text: (data.element.layout !== '' && data.element.layoutType !== 'page' ? t.foreign : t.foreignPage).replace('%s', data.element.layout) };
            return;
        }
        if (notice.value && notice.value.type === 'info') {
            notice.value = null;
        }
        select(data.element.path, false);
    } else if (data.type === 'updated' && Array.isArray(data.elements)) {
        // The page was brought up to date: what it shows may have changed, and so may the place
        // of the selected part.
        const paths = {};
        data.elements.filter(own).forEach(element => { paths[element.path] = true; });
        onPage.value = paths;
        tellSelection(false);
        if (reveal !== '' && paths[reveal]) {
            tell({ type: 'show', path: reveal, layout: selectionLayout().layout, layoutType: selectionLayout().layoutType });
        }
        reveal = '';
    } else if (data.type === 'leaving' && typeof data.url === 'string') {
        // Until the next page reports, the way back stays open.
        page.value = { url: data.url, title: '', path: pathOf(data.url), first: samePage(data.url, previewUrl), alone: false };
        onPage.value = {};
    } else if (data.type === 'hover') {
        // The buttons of the part the pointer is on show without a click. A part of another
        // layout has none here.
        if (data.element && own(data.element) && state.value === 'ready' && !interact.value) {
            tell({ type: 'hovertools', path: data.element.path, layout: data.element.layout, layoutType: data.element.layoutType, tools: toolsOf(String(data.element.path)) });
        }
    } else if (data.type === 'insert' && data.element) {
        // The + on the line between two sections of the page.
        if (own(data.element)) {
            insertSection(String(data.element.path), data.place === 'after' ? 'after' : 'before');
        }
    } else if (data.type === 'action' && data.element) {
        if (own(data.element) && (data.name === 'add' || data.hover === true || data.element.path === selected.value)) {
            pageAction(data.name, data.element.path);
        }
    } else if (data.type === 'move' && data.element && data.to) {
        if (!own(data.element) || !own(data.to)) {
            notice.value = { type: 'info', text: (data.element.layout !== '' && data.element.layoutType !== 'page' ? t.foreign : t.foreignPage).replace('%s', data.element.layout) };
            return;
        }
        pageMove(data.element.path, String(data.to.path), data.place);
    } else if (data.type === 'dropped' && data.to) {
        if (own(data.to)) {
            dropElement(String(data.to.path), data.place);
        } else {
            dropping = null;
        }
    } else if (data.type === 'colsize' && data.element) {
        dragColumns(data);
    } else if (data.type === 'spacing' && data.element) {
        dragPadding(data);
    } else if (data.type === 'cantype') {
        canType.value = data.element && own(data.element) && data.can === true ? String(data.element.path) : '';
    } else if (data.type === 'edittext' && data.element) {
        editText(data.element);
    } else if (data.type === 'inline' && data.element) {
        inlineText(data);
    } else if (data.type === 'shortcut') {
        if (data.name === 'undo') {
            undo();
        } else if (data.name === 'redo') {
            redo();
        }
    } else if (data.type === 'error') {
        notice.value = { type: 'warning', text: t.previewError };
    }
}
// ---- padding dragged in the page ------------------------------------------------------------

// The selected part gets a handle at its upper and its lower edge in the page. Dragging one
// changes the Padding setting of the part, for the screen size that is shown.
const SPACING_BREAKS = [['mobile', 575.98], ['landscape_mobile', 767.98], ['tablet', 991.98], ['desktop', 1199.98], ['large_desktop', 1399.98], ['larger_desktop', 1600]];
function fieldTypes(path, node) {
    const form = config.constant.form_template[formType(path, node)];
    const types = {};
    (form && Array.isArray(form.content) ? form.content : []).forEach(fieldset => {
        Object.values(fieldset && fieldset.childs ? fieldset.childs : {}).forEach(group => {
            (group && Array.isArray(group.fields) ? group.fields : []).forEach(field => {
                if (field && field.input) {
                    types[field.name] = field.input.type;
                }
            });
        });
    });
    return types;
}
function hasPadding(path, node) {
    return node.type !== 'sublayout' && fieldTypes(path, node).padding === 'astroidspacing';
}
function spacingSet(box, side) {
    if (!box || typeof box !== 'object') {
        return false;
    }
    const value = box.lock ? box.top : box[side];
    return value !== null && typeof value !== 'undefined' && value !== '' && (box.unit === 'Custom' || !isNaN(Number(value)));
}
function dragPadding(data) {
    const path = String(data.element.path);
    const node = nodeAt(path);
    const side = data.side === 'bottom' ? 'bottom' : 'top';
    const value = Math.max(0, Math.round(Number(data.value)));
    if (!own(data.element) || state.value !== 'ready' || busy.value || !node || isNaN(value) || !hasPadding(path, node)) {
        tell({ type: 'refresh' });
        return;
    }
    settle();
    const params = Array.isArray(node.params) ? node.params.slice() : [];
    const at = params.findIndex(item => item.name === 'padding');
    let all = {};
    try {
        const kept = at > -1 && typeof params[at].value === 'string' && params[at].value !== '' ? JSON.parse(params[at].value) : (at > -1 ? params[at].value : null);
        all = kept && typeof kept === 'object' && !Array.isArray(kept) ? JSON.parse(JSON.stringify(kept)) : {};
    } catch (error) {
        all = {};
    }
    // The value goes where the page takes it from at this width: the narrowest screen size that
    // has one, or else all screens (the size that is shown, when a smaller screen is previewed).
    const width = Number(data.width) > 0 ? Number(data.width) : 99999;
    const fitting = SPACING_BREAKS.filter(item => item[1] >= width).map(item => item[0]);
    const device = fitting.find(name => spacingSet(all[name], side)) || (widestShown.value || fitting.length === 0 ? 'global' : fitting[0]);
    const box = Object.assign({ top: null, right: null, bottom: null, left: null, lock: false, unit: 'px' }, all[device] && typeof all[device] === 'object' ? all[device] : {});
    const now = data.now && typeof data.now === 'object' ? data.now : {};
    const px = name => Math.max(0, Math.round(Number(now[name]) || 0));
    if (box.lock) {
        // One value for all sides: the other sides keep it.
        const one = box.unit === 'px' && spacingSet(box, 'top') ? box.top : px(side === 'top' ? 'bottom' : 'top');
        ['top', 'right', 'bottom', 'left'].forEach(name => { box[name] = box.unit === 'px' ? one : px(name); });
        box.lock = false;
        box.unit = 'px';
    } else if (box.unit !== 'px') {
        // Another unit: the sides that are set keep their size, in px.
        ['top', 'right', 'bottom', 'left'].forEach(name => { box[name] = spacingSet(box, name) ? px(name) : null; });
        box.unit = 'px';
    }
    box[side] = value;
    all[device] = box;
    const text = JSON.stringify(all);
    if (at > -1) {
        params[at] = { name: 'padding', value: text };
    } else {
        params.push({ name: 'padding', value: text });
    }
    applyParams(path, params);
    record();
    if (selected.value === path) {
        panelKey.value++;
    }
}

// ---- columns made wider and narrower in the page --------------------------------------------

// The border between two columns was dragged: the one gets wider by so many twelfths, the next
// one as much narrower, for the screen size that is shown.
function dragColumns(data) {
    const path = String(data.element.path);
    const delta = Math.round(Number(data.delta));
    const row = own(data.element) && kindOf(path) === 'column' ? nodeAt(ops.parentOf(path)) : null;
    const index = ops.indexOf(path);
    if (state.value !== 'ready' || busy.value || !row || !Array.isArray(row.cols) || !delta || !row.cols[index] || !row.cols[index + 1]) {
        tell({ type: 'refresh' });
        return;
    }
    settle();
    const code = device.value.code;
    const sizes = ops.gridOf(row, code);
    const by = Math.max(1 - sizes[index], Math.min(sizes[index + 1] - 1, delta));
    if (by === 0) {
        tell({ type: 'refresh' });
        return;
    }
    [index, index + 1].forEach(at => {
        const column = row.cols[at];
        if (typeof column.size !== 'object' || column.size === null) {
            const old = parseInt(column.size, 10) || 12;
            column.size = { xxl: old, xl: old, lg: old, md: 12, sm: 12, xs: 12 };
        }
    });
    row.cols[index].size[code] = sizes[index] + by;
    row.cols[index + 1].size[code] = sizes[index + 1] - by;
    restructured(selected.value);
}

// ---- text typed in the page -----------------------------------------------------------------

// A double click on an element of the page: the text it shows can be typed there. The page gets
// the text fields of the element and looks for the part that shows one of them as it is stored.
const TEXT_FIELDS = { astroideditor: 0, astroidtextarea: 1, astroidtext: 2 };
let inline = null; // { path, before: { name: value } }
function textFields(path, node) {
    const form = config.constant.form_template[formType(path, node)];
    if (!form || !Array.isArray(form.content) || node.type === 'sublayout' || !Array.isArray(node.params)) {
        return [];
    }
    const types = {};
    form.content.forEach(fieldset => {
        Object.values(fieldset && fieldset.childs ? fieldset.childs : {}).forEach(group => {
            (group && Array.isArray(group.fields) ? group.fields : []).forEach(field => {
                if (field && field.input && typeof TEXT_FIELDS[field.input.type] !== 'undefined') {
                    types[field.name] = field.input.type;
                }
            });
        });
    });
    // The longer texts first, the title last: it is the name of the element and often not shown.
    const rank = item => (item.name === 'title' ? 3 : TEXT_FIELDS[types[item.name]]);
    return node.params
        .filter(item => typeof types[item.name] !== 'undefined' && typeof item.value === 'string' && item.value.trim() !== '')
        .map(item => ({ name: item.name, value: item.value, rich: types[item.name] === 'astroideditor' }))
        .sort((one, other) => rank(one) - rank(other));
}
// The settings of an element with a text say that it can be typed in the page.
// The page tells whether it shows a text of the selected element that can be typed there.
const canType = ref('');
const inlineHint = computed(() => (selected.value !== '' && canType.value === selected.value ? t.inlineHint : ''));
function editText(element) {
    if (!own(element) || state.value !== 'ready' || busy.value || interact.value) {
        return;
    }
    const path = String(element.path);
    const node = nodeAt(path);
    if (!node || kindOf(path) !== 'element') {
        return;
    }
    settle();
    if (selected.value !== path) {
        select(path, false);
    }
    const fields = textFields(path, node);
    if (fields.length === 0) {
        return;
    }
    const before = {};
    fields.forEach(field => { before[field.name] = field.value; });
    inline = { path, before };
    tell({ type: 'inline', path, layout: selectionLayout().layout, layoutType: selectionLayout().layoutType, fields });
}
function inlineText(data) {
    const path = String(data.element.path);
    const name = String(data.name);
    const node = nodeAt(path);
    if (own(data.element) && inline && inline.path === path && typeof inline.before[name] === 'string' && node && Array.isArray(node.params) && state.value === 'ready') {
        const value = data.cancel === true ? inline.before[name] : String(data.value);
        const at = node.params.findIndex(item => item.name === name);
        if (at > -1 && node.params[at].value !== value) {
            applyParams(path, node.params.map((item, index) => (index === at ? { name: item.name, value } : item)));
            if (panel.value && selected.value === path) {
                panel.value.setParam(name, value);
            }
        }
    }
    if (data.done === true) {
        // The page was not refreshed while it was typed in: now it shows what the server makes of it.
        const shown = inline && inline.path === path && selected.value === path;
        inline = null;
        record();
        if (shown) {
            panelKey.value++;
        }
        flush().then(() => tell({ type: 'refresh' }));
    }
}
function selectionLayout() {
    const named = target.value && (target.value.type === 'layouts' || target.value.type === 'article_layouts');
    return { layout: named ? target.value.name : '', layoutType: named ? target.value.type : '' };
}
// The buttons the page shows on the selected part.
function toolsOf(path) {
    const node = path !== '' ? nodeAt(path) : null;
    if (!node) {
        return [];
    }
    const kind = kindOf(path);
    const parent = nodeAt(ops.parentOf(path)) || layout.value;
    const list = parent[{ section: 'sections', row: 'rows', column: 'cols', element: 'elements' }[kind]] || [];
    const index = ops.indexOf(path);
    // In the page a part moves past the neighbours the page shows.
    const base = ops.parentOf(path);
    const shown = position => !!onPage.value[join(base, position)];
    const tools = [
        { name: 'up', label: t.moveUp, disabled: !list.some((item, position) => position < index && shown(position)) },
        { name: 'down', label: t.moveDown, disabled: !list.some((item, position) => position > index && shown(position)) }
    ];
    tools.push({ name: 'add', label: kind === 'section' ? t.addSection : (kind === 'row' ? t.addRow : t.addElement) });
    if (kind !== 'column') {
        tools.unshift({ name: 'drag', label: t.drag });
        if (canDuplicate(path, node)) {
            tools.push({ name: 'duplicate', label: t.duplicate });
        }
        tools.push({ name: 'remove', label: t.remove });
    }
    return tools;
}
function tellSelection(scroll) {
    const node = selectedNode.value;
    const fields = node && kindOf(selected.value) === 'element' ? textFields(selected.value, node) : [];
    tell({ type: 'select', path: selected.value, layout: selectionLayout().layout, layoutType: selectionLayout().layoutType, scroll: scroll === true, tools: toolsOf(selected.value), insertLabel: t.addSection, fields, padding: !!node && hasPadding(selected.value, node), paddingNames: { top: t.paddingTop, bottom: t.paddingBottom }, columns: state.value === 'ready' });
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
    lastTarget.value = path;
    unfoldAt(path);
    panelKey.value++;
    tellSelection(inFrame);
}
// Bring a line of the list into view, with all that is inside it when that fits.
function showLine(path) {
    const line = side.value ? side.value.querySelector('.as-builder-tree-row[data-path="' + path + '"]') : null;
    if (!line) {
        return;
    }
    const whole = line.closest('li') || line;
    (whole.offsetHeight <= side.value.clientHeight ? whole : line).scrollIntoView({ block: 'nearest' });
}
function deselect() {
    const left = selected.value;
    selected.value = '';
    tellSelection(false);
    nextTick(() => {
        if (side.value) {
            side.value.scrollTop = treeScroll;
            showLine(left);
        }
    });
}
function toggleInteract() {
    interact.value = !interact.value;
    tell({ type: 'interact', enabled: interact.value });
}

// ---- the session ----------------------------------------------------------------------------

// first: the builder starts. false: the layout was saved or the draft discarded, so what the
// server has now is the saved layout. 'renew': only a new address for the preview.
async function open(first) {
    const data = await post('open', { session });
    target.value = data.target;
    previewUrl = data.preview;
    if (first !== 'renew') {
        layout.value = normalize(data.layout);
        baseline = first === true && data.resumed === true ? null : snapshot();
        dirty.value = baseline === null;
        const kept = first === true ? takeStash(data.target) : null;
        if (first !== true) {
            dropStash();
        }
        if (kept !== null) {
            // Back from a sub layout: the history of before goes on.
            history.value = kept.history;
            historyAt.value = kept.at;
            baseline = kept.baseline;
            dirty.value = baseline === null || snapshot() !== baseline;
            returned = true;
        } else if (first === true || history.value.length === 0) {
            resetHistory();
        } else {
            // The same layout as the server keeps it: the history goes on from here.
            history.value[historyAt.value] = snapshot();
        }
    }
    if (first === true || frameUrl.value === '') {
        frameUrl.value = previewUrl;
    }
    if (first === true && data.conflict) {
        notice.value = { type: 'warning', text: t.conflict };
    } else if (first === true && data.resumed && !returned) {
        // Somebody else left the draft, for example when the layout was checked in for them: say who.
        const by = typeof data.author === 'string' && data.author !== '' && t.resumedBy
            ? t.resumedBy.replace('{name}', () => data.author).replace('{time}', () => data.modified || '')
            : t.resumed;
        notice.value = { type: 'info', text: by, action: discard, actionText: t.discard };
    }
    // The address of the preview is valid for a limited time: take a new one before it ends.
    clearTimeout(renewTimer);
    renewTimer = setTimeout(renew, Math.max(60, (data.lifetime || 7200) - 600) * 1000);
    state.value = 'ready';
}
async function renew() {
    try {
        await flush();
        await open('renew');
        // Stay on the page that is shown, with the new address.
        let next = previewUrl;
        if (!page.value.first && page.value.url !== '') {
            try {
                const url = new URL(page.value.url, window.location.href);
                url.searchParams.set('astroid_builder', tokenOf(previewUrl));
                next = url.href;
            } catch (error) {
                next = previewUrl;
            }
        }
        frameUrl.value = next;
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
    // Typing gives many small changes: they become one step of the history.
    clearTimeout(historyTimer);
    historyTimer = setTimeout(record, 600);
    scheduleDraft();
}

// ---- undo and redo --------------------------------------------------------------------------

const HISTORY_LIMIT = 50;
function snapshot() {
    return JSON.stringify(layout.value);
}
function resetHistory() {
    clearTimeout(historyTimer);
    historyTimer = null;
    history.value = [snapshot()];
    historyAt.value = 0;
}
function record() {
    clearTimeout(historyTimer);
    historyTimer = null;
    const text = snapshot();
    if (history.value[historyAt.value] === text) {
        return;
    }
    const list = history.value.slice(0, historyAt.value + 1);
    list.push(text);
    while (list.length > HISTORY_LIMIT) {
        list.shift();
    }
    history.value = list;
    historyAt.value = list.length - 1;
}
// The history while a sub layout of this layout is edited: that is another page, and on the way back
// the builder starts again. It is taken up only when the draft is still the layout it ended with.
const STASH_KEY = 'astroid.builder.history';
function stash() {
    try {
        window.sessionStorage.setItem(STASH_KEY, JSON.stringify({ target: target.value, history: history.value, at: historyAt.value, baseline }));
    } catch (error) {
        // No room or no storage: the layout is kept as the draft, only the history starts again.
    }
}
function takeStash(of) {
    try {
        const text = window.sessionStorage.getItem(STASH_KEY);
        const kept = text ? JSON.parse(text) : null;
        if (!kept || !kept.target || !of || kept.target.type !== of.type || kept.target.template !== of.template || kept.target.name !== of.name) {
            return null;
        }
        if (!Array.isArray(kept.history) || !Number.isInteger(kept.at) || typeof kept.history[kept.at] !== 'string' || kept.history[kept.at] !== snapshot()) {
            return null;
        }
        if (kept.history.some(item => typeof item !== 'string') || (kept.baseline !== null && typeof kept.baseline !== 'string')) {
            return null;
        }
        return kept;
    } catch (error) {
        return null;
    }
}
// After a save, a discard or a close the kept history tells nothing any more.
// That of another layout stays: it is of the layout this sub layout was opened from.
function dropStash() {
    try {
        const kept = JSON.parse(window.sessionStorage.getItem(STASH_KEY) || 'null');
        const own = target.value;
        if (!kept || !kept.target || !own || (kept.target.type === own.type && kept.target.template === own.template && kept.target.name === own.name)) {
            window.sessionStorage.removeItem(STASH_KEY);
        }
    } catch (error) {
        // No storage, nothing kept.
    }
}
// Bring in what the settings still hold back, and close the step that is being typed.
function settle() {
    if (panel.value) {
        panel.value.flush();
    }
    record();
}
const canUndo = computed(() => historyAt.value > 0);
const canRedo = computed(() => historyAt.value > -1 && historyAt.value < history.value.length - 1);
function restore(index) {
    const before = selectedNode.value ? selectedNode.value.id : null;
    historyAt.value = index;
    layout.value = JSON.parse(history.value[index]);
    if (notice.value && notice.value.type === 'info') {
        notice.value = null;
    }
    // Stay on the selected part when it is still at its place, else go back to the list.
    const node = selected.value !== '' ? nodeAt(selected.value) : null;
    if (selected.value !== '' && (!node || node.id !== before)) {
        selected.value = '';
    }
    panelKey.value++;
    scheduleDraft();
}
function undo() {
    if (state.value !== 'ready' || busy.value) {
        return;
    }
    settle();
    if (canUndo.value) {
        restore(historyAt.value - 1);
    }
}
function redo() {
    if (state.value !== 'ready' || busy.value) {
        return;
    }
    settle();
    if (canRedo.value) {
        restore(historyAt.value + 1);
    }
}
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
const undoHint = (t.undo || 'Undo') + ' (' + (isMac ? '\u2318Z' : 'Ctrl+Z') + ')';
const redoHint = (t.redo || 'Redo') + ' (' + (isMac ? '\u21e7\u2318Z' : 'Ctrl+Y') + ')';
function onKey(event) {
    if (event.key === 'Escape' && grab) {
        endGrab(false);
        return;
    }
    if (event.key === 'Escape' && aiOpen.value) {
        // The dialog closes itself and keeps what was typed.
        return;
    }
    if (event.key === 'Escape' && asking.value) {
        event.preventDefault();
        answer(null);
        return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
    }
    const key = String(event.key).toLowerCase();
    const wantsUndo = key === 'z' && !event.shiftKey;
    const wantsRedo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
    if (!wantsUndo && !wantsRedo) {
        return;
    }
    // A field that is being typed in has its own undo, and so has an open dialog.
    const target = event.target;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) {
        return;
    }
    if (asking.value || aiOpen.value || document.querySelector('.modal.show, .modal.d-block, .as-dialog')) {
        return;
    }
    event.preventDefault();
    if (wantsUndo) {
        undo();
    } else {
        redo();
    }
}

// ---- the structure --------------------------------------------------------------------------

// After a change of the structure: one step of the history, the part to go on with, the preview.
function restructured(path, show) {
    record();
    if (notice.value && notice.value.type === 'info') {
        notice.value = null;
    }
    if (side.value && selected.value === '') {
        treeScroll = side.value.scrollTop;
    }
    selected.value = path && nodeAt(path) ? path : '';
    // The parts have new places: what was selected last is known again only when it is selected.
    lastTarget.value = selected.value !== '' ? selected.value : (show && nodeAt(show) ? show : '');
    unfoldAt(show || selected.value);
    panelKey.value++;
    scheduleDraft();
    // A new part may be outside the view: bring it in, in the list now and in the page once the
    // page has it.
    reveal = show || selected.value;
    if (show && selected.value === '') {
        nextTick(() => showLine(show));
    }
    if (selected.value !== '') {
        nextTick(() => { if (side.value) side.value.scrollTop = 0; });
    }
}
// The screens the layout was made for, as the Layout Builder lists them. The page is shown at the
// width of one of them, and a grid is chosen for that screen, as in the Layout Builder.
const SCREEN_WIDTHS = { xxl: 1400, xl: 1200, lg: 992, md: 768, sm: 576, xs: 390 };
const DEFAULT_DEVICE = { code: 'lg', icon: 'fa-solid fa-computer', title: 'Large Device' };
const DEVICES = computed(() => {
    const list = layout.value && Array.isArray(layout.value.devices) ? layout.value.devices.filter(item => item && SCREEN_WIDTHS[item.code]) : [];
    return list.length ? list : [DEFAULT_DEVICE];
});
const deviceCode = ref('');
const device = computed(() => DEVICES.value.find(item => item.code === deviceCode.value) || DEVICES.value[0]);
const widestShown = computed(() => DEVICES.value.every(item => SCREEN_WIDTHS[item.code] <= SCREEN_WIDTHS[device.value.code]));
const canvas = ref(null);
const room = ref(0);
let roomWatch = null;
watch(canvas, element => {
    if (roomWatch) {
        roomWatch.disconnect();
        roomWatch = null;
    }
    if (element && typeof ResizeObserver !== 'undefined') {
        roomWatch = new ResizeObserver(() => { room.value = element.clientWidth; });
        roomWatch.observe(element);
        room.value = element.clientWidth;
    }
});
// The widest screen of the layout fills the room. A screen wider than the room is shown smaller,
// so that the page is laid out as on that screen.
const frameStyle = computed(() => {
    const width = SCREEN_WIDTHS[device.value.code];
    if (room.value <= 0 || (widestShown.value && room.value >= width)) {
        return null;
    }
    if (width <= room.value) {
        return { width: width + 'px' };
    }
    const scale = room.value / width;
    return { width: width + 'px', maxWidth: 'none', height: (100 / scale) + '%', transform: 'scale(' + scale + ')', transformOrigin: '0 0', margin: '0' };
});
const singleUse = computed(() => ops.singleUse(layout.value, config.constant.form_template));
function canDuplicate(path, node) {
    // An element that may be used once only cannot be copied.
    return kindOf(path) !== 'element' || typeof singleUse.value[node.type] === 'undefined';
}
// What the element list offers besides elements: sub layouts in a layout of the page only.
const elementSource = computed(() => {
    if (!target.value) {
        return '';
    }
    return target.value.type === 'layouts' || target.value.type === 'article_layouts' ? target.value.type : 'root';
});
function act(name, path) {
    if (state.value !== 'ready' || busy.value) {
        return;
    }
    if (name === 'select') {
        select(path, true);
        return;
    }
    settle();
    const node = nodeAt(path);
    if (name === 'moved') {
        // The list was reordered by dragging and holds the new order already.
        restructured('');
    } else if (name === 'addSection') {
        askSection(path === '' ? undefined : ops.indexOf(path) + 1);
    } else if (name === 'addRow' && node) {
        asking.value = { what: 'grid', then: grid => { const added = ops.insertAt(layout.value, path, undefined, ops.newRow(grid)); restructured('', added); } };
    } else if (name === 'grid' && node) {
        asking.value = { what: 'grid', then: grid => { if (ops.setGrid(node, grid, device.value.code, !widestShown.value)) restructured(''); } };
    } else if (name === 'addElement' && node) {
        // A new element opens its settings, as it does in the Layout Builder (a sub layout has none).
        asking.value = { what: 'element', then: addon => { const added = ops.insertAt(layout.value, path, undefined, ops.newElement(addon)); restructured(added, added); } };
    } else if (name === 'duplicate' && node && canDuplicate(path, node)) {
        restructured('', ops.duplicateAt(layout.value, path));
    } else if (name === 'remove' && node) {
        ops.removeAt(layout.value, path);
        restructured('');
    } else if (name === 'toggle' && node) {
        ops.toggleState(node);
        restructured('');
    }
}
// A new section before or after a section of the layout, once its columns are chosen.
function insertSection(path, place) {
    if (state.value !== 'ready' || busy.value || !nodeAt(path) || kindOf(path) !== 'section' || ops.parentOf(path) !== '') {
        return;
    }
    settle();
    const at = ops.indexOf(path) + (place === 'after' ? 1 : 0);
    askSection(at);
}
// The chooser of a new section: its columns, or a sub layout that takes the place of the section.
// A sub layout gets a section with one column of its own.
const sectionSublayouts = ref([]);
let sublayoutsAsked = false;
function askSection(at) {
    if (!sublayoutsAsked && elementSource.value === 'root' && config.constant && config.constant.site_url) {
        sublayoutsAsked = true;
        axios.get(config.constant.site_url + 'administrator/index.php?option=com_ajax&astroid=getlayouts&template=' + encodeURIComponent(config.constant.tpl_template_name) + '&ts=' + Date.now())
            .then(response => {
                if (response.data && response.data.status === 'success' && Array.isArray(response.data.data)) {
                    sectionSublayouts.value = response.data.data.map(item => Object.assign({}, item, { type: 'sublayout' }));
                }
            })
            .catch(() => {
                // the columns are offered without the sub layouts
            });
    }
    asking.value = {
        what: 'grid',
        section: true,
        then: choice => {
            if (Array.isArray(choice)) {
                const added = ops.insertAt(layout.value, '', at, ops.newSection(choice, t.newSection));
                restructured('', added);
            } else if (choice && choice.type === 'ai') {
                // The AI writes the section: its dialog asks what the section is about.
                aiSectionAt.value = typeof at === 'number' ? at : layout.value.sections.length;
                showAi();
            } else if (choice && choice.type === 'sublayout') {
                const section = ops.insertAt(layout.value, '', at, ops.newSection([12], choice.title || t.newSection));
                const added = ops.insertAt(layout.value, section + '/0/0', undefined, ops.newElement(choice));
                restructured(added, added);
            }
        },
    };
}
function join(parent, index) {
    return parent === '' ? String(index) : parent + '/' + index;
}
// A button on the selected part in the page. The part stays selected where that makes sense.
function pageAction(name, path) {
    if (state.value !== 'ready' || busy.value || !nodeAt(path)) {
        return;
    }
    if (name === 'add') {
        // Next to the part: a section under a section, a row under a row, an element under an
        // element or at the end of a column.
        const kind = kindOf(path);
        const parent = ops.parentOf(path);
        const next = ops.indexOf(path) + 1;
        if (kind === 'section') {
            act('addSection', path);
        } else if (kind === 'column') {
            act('addElement', path);
        } else {
            settle();
            asking.value = kind === 'row'
                ? { what: 'grid', then: grid => { const added = ops.insertAt(layout.value, parent, next, ops.newRow(grid)); restructured('', added); } }
                : { what: 'element', then: addon => { const added = ops.insertAt(layout.value, parent, next, ops.newElement(addon)); restructured(added, added); } };
        }
        return;
    }
    settle();
    if (name === 'up' || name === 'down') {
        // Pass the neighbours this page does not show, so that a press moves the part in the page.
        const step = name === 'up' ? -1 : 1;
        const parent = ops.parentOf(path);
        const at = ops.indexOf(path);
        let by = step;
        while (nodeAt(join(parent, at + by)) && !onPage.value[join(parent, at + by)]) {
            by += step;
        }
        const moved = nodeAt(join(parent, at + by)) ? ops.shift(layout.value, path, by) : null;
        if (moved !== null) {
            restructured(moved, moved);
        }
    } else if (name === 'duplicate' && canDuplicate(path, nodeAt(path)) && kindOf(path) !== 'column') {
        const copy = ops.duplicateAt(layout.value, path);
        restructured(copy, copy);
    } else if (name === 'remove' && kindOf(path) !== 'column') {
        ops.removeAt(layout.value, path);
        restructured('');
    }
}
// A part was dragged in the page and dropped before or after another part of its kind, or inside
// an empty column or section.
function pageMove(path, to, place) {
    if (state.value !== 'ready' || busy.value || !nodeAt(path) || !nodeAt(to) || kindOf(path) === 'column') {
        return;
    }
    const inside = place === 'inside';
    if (!inside && place !== 'before' && place !== 'after') {
        return;
    }
    const parent = inside ? to : ops.parentOf(to);
    const index = inside ? undefined : ops.indexOf(to) + (place === 'after' ? 1 : 0);
    if (inside ? ops.KINDS.indexOf(kindOf(to)) !== ops.KINDS.indexOf(kindOf(path)) - 1 : kindOf(to) !== kindOf(path)) {
        return;
    }
    // Dropped where it is already.
    if (!inside && parent === ops.parentOf(path) && (index === ops.indexOf(path) || index === ops.indexOf(path) + 1)) {
        return;
    }
    settle();
    const moved = ops.moveTo(layout.value, path, parent, index);
    if (moved !== null) {
        restructured(moved, moved);
    }
}
// ---- adding an element from the list of elements ---------------------------------------------

// The column a new element goes to, and its place there: next to the part selected last.
function addPlace() {
    const path = lastTarget.value;
    const node = path !== '' ? nodeAt(path) : null;
    if (!node) {
        return null;
    }
    const kind = kindOf(path);
    if (kind === 'element') {
        return { parent: ops.parentOf(path), index: ops.indexOf(path) + 1 };
    }
    if (kind === 'column') {
        return { parent: path, index: undefined };
    }
    const column = kind === 'row' ? path + '/0' : path + '/0/0';
    return nodeAt(column) ? { parent: column, index: undefined } : null;
}
const addWhere = computed(() => {
    const place = panelKey.value >= 0 ? addPlace() : null;
    if (!place) {
        return t.addNew;
    }
    const names = [];
    const parts = place.parent.split('/');
    const section = nodeAt(parts[0]);
    if (section) {
        names.push(titleOf(section) || labelOf(parts[0], section));
    }
    names.push(labelOf(place.parent, nodeAt(place.parent)) + ' ' + (parseInt(parts[2], 10) + 1));
    return t.addHere.replace('%s', names.join(' / '));
});
function pickElement(addon) {
    if (state.value !== 'ready' || busy.value || !addon || grabbed) {
        return;
    }
    settle();
    let place = addPlace();
    if (!place) {
        // Nothing to add to: the element gets a section of its own.
        const section = ops.insertAt(layout.value, '', undefined, ops.newSection([12], t.newSection));
        place = { parent: section + '/0/0', index: undefined };
    }
    const added = ops.insertAt(layout.value, place.parent, place.index, ops.newElement(addon));
    restructured(added, added);
}
// An element of the list can also be dragged into the page. The pointer stays with this window
// while its button is held, so the page is told where it is and marks the place of the drop.
let grab = null;         // { addon, x, y, active }
let grabbed = false;     // a drag just ended: the click that follows adds nothing
const ghost = ref(null); // { title, x, y }: what follows the pointer
function grabElement(addon, event) {
    if (state.value !== 'ready' || busy.value || interact.value || event.button !== 0 || event.isPrimary === false) {
        return;
    }
    grab = { addon, x: event.clientX, y: event.clientY, active: false };
    window.addEventListener('pointermove', onGrabMove, true);
    window.addEventListener('pointerup', onGrabEnd, true);
    window.addEventListener('pointercancel', onGrabCancel, true);
}
// Where the pointer is in the page of the frame, or null beside it.
function inFrame(event) {
    const rect = frame.value ? frame.value.getBoundingClientRect() : null;
    if (!rect || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom || rect.width === 0) {
        return null;
    }
    const scale = rect.width / (frame.value.offsetWidth || rect.width);
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
}
function onGrabMove(event) {
    if (!grab) {
        return;
    }
    if (!grab.active && Math.abs(event.clientX - grab.x) + Math.abs(event.clientY - grab.y) > 6) {
        grab.active = true;
        document.documentElement.classList.add('as-builder-grabbing');
    }
    if (!grab.active) {
        return;
    }
    event.preventDefault();
    ghost.value = { title: grab.addon.title, x: event.clientX, y: event.clientY };
    const at = inFrame(event);
    tell({ type: 'dragover', x: at ? at.x : -1, y: at ? at.y : -1, layout: selectionLayout().layout, layoutType: selectionLayout().layoutType });
}
function endGrab(drop) {
    window.removeEventListener('pointermove', onGrabMove, true);
    window.removeEventListener('pointerup', onGrabEnd, true);
    window.removeEventListener('pointercancel', onGrabCancel, true);
    const done = grab;
    grab = null;
    ghost.value = null;
    document.documentElement.classList.remove('as-builder-grabbing');
    if (!done || !done.active) {
        return;
    }
    // The page answers a drop with the place; the element is added then.
    dropping = drop ? done.addon : null;
    tell({ type: 'dragend', drop: drop });
    grabbed = true;
    setTimeout(() => { grabbed = false; }, 0);
}
function onGrabEnd(event) {
    endGrab(grab !== null && grab.active && inFrame(event) !== null);
}
function onGrabCancel() {
    endGrab(false);
}
let dropping = null;
function dropElement(to, place) {
    const addon = dropping;
    dropping = null;
    if (!addon || state.value !== 'ready' || busy.value || !nodeAt(to)) {
        return;
    }
    const inside = place === 'inside';
    if (inside ? kindOf(to) !== 'column' : (kindOf(to) !== 'element' || (place !== 'before' && place !== 'after'))) {
        return;
    }
    settle();
    const added = ops.insertAt(layout.value, inside ? to : ops.parentOf(to), inside ? undefined : ops.indexOf(to) + (place === 'after' ? 1 : 0), ops.newElement(addon));
    restructured(added, added);
}
// The + of the bar: show the elements, whatever the side shows now.
function showElements() {
    if (selected.value !== '') {
        deselect();
    }
    sideTab.value = 'elements';
    nextTick(() => {
        if (side.value) {
            side.value.scrollTop = 0;
            const box = side.value.querySelector('.as-builder-elements-search input');
            if (box) {
                box.focus();
            }
        }
    });
}
function answer(value) {
    const then = asking.value ? asking.value.then : null;
    asking.value = null;
    if (then && value) {
        then(value);
    }
}
// ---- a page made with AI --------------------------------------------------------------------

// The AI writes the page section by section (task=ai.* of com_astroid). Each section goes into the
// layout as soon as it is there, so the page grows in the preview; the whole page is one step of
// the history. Nothing can be changed by hand meanwhile.
const ai = config.ai && typeof config.ai === 'object' ? config.ai : null;
const aiOpen = ref(false);
const aiKept = ref(null);          // what the dialog held when it was closed
const aiRun = ref(null);           // { n, total, name } while sections are built
const aiSectionAt = ref(null);     // where the one section the dialog asks for goes, or null for a page
let aiStop = false;
const canAi = computed(() => !!ai && !!target.value && target.value.type !== 'article_layouts');
function aiMessage(error) {
    return plain(error && error.response && error.response.data && error.response.data.message ? error.response.data.message : (error && error.message)) || t.error;
}
async function aiAsk(task, extra) {
    try {
        return await post('ai.' + task, extra);
    } catch (error) {
        if (error && error.response && error.response.status === 423) {
            // The layout is not checked out any more: nothing of this page can be saved.
            fail(error);
        }
        throw new Error(aiMessage(error));
    }
}
function showAi() {
    if (canAi.value && state.value === 'ready' && !busy.value) {
        settle();
        aiOpen.value = true;
    }
}
function closeAi(kept) {
    if (aiSectionAt.value === null) {
        aiKept.value = kept || null;
    }
    aiSectionAt.value = null;
    aiOpen.value = false;
}
// The sections of the page go above the area of the component (the content of the menu item),
// or to the end of a layout that has none.
function aiPlace() {
    const sections = (layout.value && layout.value.sections) || [];
    const at = sections.findIndex(section => (section.rows || []).some(row => (row.cols || []).some(column => (column.elements || []).some(element => element.type === 'component'))));
    return at === -1 ? sections.length : at;
}
async function aiGenerate(plan, from, at, done) {
    const single = !!plan && plan.single === true;
    if (single && !Array.isArray(plan.outline)) {
        // One section, where the + was pressed: there is no outline, the description is the brief.
        plan = Object.assign({}, plan, { outline: [{ name: t.aiSectionNew, brief: '' }] });
        at = typeof at === 'number' ? at : (aiSectionAt.value === null ? undefined : aiSectionAt.value);
    }
    if (state.value !== 'ready' || busy.value || !plan || !Array.isArray(plan.outline) || plan.outline.length === 0) {
        return;
    }
    aiOpen.value = false;
    aiSectionAt.value = null;
    if (!single) {
        aiKept.value = null;
    }
    settle();
    if (selected.value !== '') {
        deselect();
    }
    sideTab.value = 'structure';
    busy.value = true;
    aiStop = false;
    notice.value = null;
    let index = typeof from === 'number' ? from : 0;
    let place = typeof at === 'number' ? Math.min(at, layout.value.sections.length) : aiPlace();
    let added = typeof done === 'number' ? done : 0;
    let failure = null;
    const outline = JSON.stringify(plan.outline);
    try {
        for (; index < plan.outline.length && !aiStop; index++) {
            aiRun.value = { n: index + 1, total: plan.outline.length, name: plan.outline[index].name };
            let data = null;
            // A request that fails is sent once more before the editor is asked.
            for (let attempt = 0; attempt < 2 && data === null && !aiStop && state.value === 'ready'; attempt++) {
                try {
                    data = await aiAsk('section', single ? { prompt: plan.prompt, language: plan.language } : { prompt: plan.prompt, language: plan.language, outline, index });
                    failure = null;
                } catch (error) {
                    failure = error;
                }
            }
            if (state.value !== 'ready') {
                return;
            }
            if (data === null || !data.section || !Array.isArray(data.section.rows)) {
                break;
            }
            if (aiStop) {
                // The answer came after Stop: it is not wanted any more.
                break;
            }
            const path = ops.insertAt(layout.value, '', place, normalize({ sections: [data.section] }).sections[0]);
            place++;
            added++;
            reveal = path;
            scheduleDraft();
        }
    } finally {
        aiRun.value = null;
        busy.value = false;
        if (state.value === 'ready') {
            record();
            panelKey.value++;
        }
    }
    if (failure && !aiStop && index < plan.outline.length) {
        const resume = () => { notice.value = null; aiGenerate(plan, index, place, added); };
        notice.value = { type: 'danger', text: t.aiFailed.replace('{name}', () => plan.outline[index].name).replace('{error}', () => failure.message), action: resume, actionText: t.aiRetry };
    } else if (added > 0) {
        notice.value = { type: 'success', text: single ? t.aiSectionDone : (aiStop ? t.aiStopped : t.aiDone).replace('{n}', added) };
    }
}
function stopAi() {
    aiStop = true;
}
// What the plugins of the site let the AI do with the texts of one widget (config.ai.actions).
// The server answers with the texts to change: each is put into the element, a list item by its
// position, and all of them are one step of the history.
const aiActions = computed(() => (canAi.value && Array.isArray(ai.actions) && selected.value !== '' && kindOf(selected.value) === 'element' ? ai.actions.filter(action => action && action.name && action.label) : []));
const aiAction = ref(null);        // { action, path, id, widget } while its dialog is open
function showAiAction(action) {
    const node = selectedNode.value;
    if (!node || !canAi.value || state.value !== 'ready' || busy.value) {
        return;
    }
    settle();
    aiAction.value = { action, path: selected.value, id: node.id, widget: labelOf(selected.value, node) };
}
function aiPatch(node, patch) {
    let changed = 0;
    const params = Array.isArray(node.params) ? node.params : [];
    const texts = patch && patch.params && typeof patch.params === 'object' ? patch.params : {};
    const lists = patch && patch.lists && typeof patch.lists === 'object' ? patch.lists : {};
    params.forEach(param => {
        if (typeof texts[param.name] === 'string' && typeof param.value === 'string' && param.value !== texts[param.name]) {
            param.value = texts[param.name];
            changed++;
        }
        if (!Array.isArray(lists[param.name])) {
            return;
        }
        // The items of a list are kept as JSON in most widgets.
        const packed = typeof param.value === 'string';
        let items = null;
        try {
            items = packed ? JSON.parse(param.value) : JSON.parse(JSON.stringify(param.value));
        } catch (error) {
            items = null;
        }
        if (!Array.isArray(items)) {
            return;
        }
        let touched = false;
        lists[param.name].forEach((own, index) => {
            const item = items[index];
            if (!own || typeof own !== 'object' || !item || !Array.isArray(item.params)) {
                return;
            }
            item.params.forEach(field => {
                if (typeof own[field.name] === 'string' && typeof field.value === 'string' && field.value !== own[field.name]) {
                    field.value = own[field.name];
                    touched = true;
                    changed++;
                }
            });
        });
        if (touched) {
            param.value = packed ? JSON.stringify(items) : items;
        }
    });
    return changed;
}
async function aiRunAction(fields) {
    const open = aiAction.value;
    const node = open ? nodeAt(open.path) : null;
    if (!open || !node || node.id !== open.id) {
        throw new Error(t.error);
    }
    const element = {
        type: node.type,
        params: (Array.isArray(node.params) ? node.params : []).map(param => ({ name: param.name, value: param.value !== null && typeof param.value === 'object' ? JSON.stringify(param.value) : param.value }))
    };
    const data = await aiAsk('run', Object.assign({}, fields, { element: JSON.stringify(element) }));
    const now = nodeAt(open.path);
    if (aiAction.value !== open || !now || now.id !== open.id || state.value !== 'ready') {
        return;
    }
    if (aiPatch(now, data && data.patch) > 0) {
        record();
        panelKey.value++;
        scheduleDraft();
        notice.value = { type: 'success', text: t.aiActionDone };
    } else {
        notice.value = { type: 'info', text: t.aiActionSame };
    }
}

provide('builderTree', {
    text: t,
    selected,
    onPage,
    keys: { map: new WeakMap(), last: 0 },
    labelOf,
    titleOf,
    canDuplicate,
    isFolded,
    fold,
    act
});

function scheduleDraft() {
    dirty.value = baseline === null || snapshot() !== baseline;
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
        await post('draft', { layout: JSON.stringify(layout.value), session });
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
    saving.value = true;
    try {
        // Let the settings hand over a change that is still waiting.
        settle();
        await flush();
        let answer = null;
        try {
            answer = await post('save');
        } catch (error) {
            if (!error.response || error.response.status !== 409) {
                throw error;
            }
            // Nothing is being saved while the question is open.
            saving.value = false;
            if (!await askConfirm(plain(error.response.data.message), { confirmText: t.saveAnyway, danger: true })) {
                sync.value = '';
                return;
            }
            saving.value = true;
            answer = await post('save', { force: 1 });
        }
        // Saving checks the layout in. Check it out again so the editor can carry on.
        await open(false);
        dirty.value = false;
        sync.value = 'saved';
        notice.value = answer && answer.warning ? { type: 'warning', text: answer.warning } : null;
    } catch (error) {
        sync.value = '';
        fail(error);
    } finally {
        saving.value = false;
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
        history.value = [];
        await open(false);
        tell({ type: 'refresh' });
        notice.value = null;
    } catch (error) {
        fail(error);
    } finally {
        busy.value = false;
    }
}
// A sub layout is edited on its own: leave this layout, keeping unsaved work as its draft, and open
// the sub layout. Closing that leads back here.
const sublayoutOf = node => {
    const param = node && node.type === 'sublayout' && Array.isArray(node.params) ? node.params.find(item => item && item.name === 'source') : null;
    return param && typeof param.value === 'string' ? param.value : '';
};
const sublayoutTitle = node => {
    const param = node && Array.isArray(node.params) ? node.params.find(item => item && item.name === 'title') : null;
    return param && typeof param.value === 'string' && param.value !== '' ? param.value : sublayoutOf(node);
};
async function editSublayout() {
    const name = sublayoutOf(selectedNode.value);
    if (name === '' || typeof config.sublayout !== 'string' || busy.value) {
        return;
    }
    if (state.value === 'ready') {
        // This layout stays checked out, with unsaved work as its draft: nobody else can change it
        // meanwhile, and it is there again on the way back.
        busy.value = true;
        try {
            settle();
            await flush();
            stash();
        } catch (error) {
            // Leaving anyway: the draft is as it was sent last.
        }
    }
    leaving = true;
    window.location.href = config.sublayout.replace('__NAME__', encodeURIComponent(name));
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
    dropStash();
    leaving = true;
    window.location.href = config.return;
}
// The tab is closed or left some other way: give the lock back and keep the draft. With the
// session the server does that only while this page still holds the lock (see session above).
function onPageHide() {
    if (leaving || state.value !== 'ready' || !navigator.sendBeacon) {
        return;
    }
    navigator.sendBeacon(config.endpoint, fields('close', { keep: 1, session }));
}
function onBeforeUnload(event) {
    if (!leaving && state.value === 'ready' && (dirty.value || draftTimer !== null || sending)) {
        event.preventDefault();
        event.returnValue = '';
    }
}

const statusText = computed(() => {
    if (state.value === 'loading') return t.loading;
    if (saving.value) return t.saving;
    if (sync.value === 'draft') return t.updating;
    if (sync.value === 'saved' && !dirty.value) return t.saved;
    return dirty.value ? t.unsaved : '';
});

onMounted(async () => {
    sideRestore();
    window.addEventListener('resize', onSideRoom);
    window.addEventListener('message', onMessage);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('keydown', onKey);
    // The page has no keep-alive of Joomla: keep the session while the builder is open.
    if (config.keepalive && config.keepalive.url && config.keepalive.interval > 0) {
        aliveTimer = setInterval(() => {
            fetch(config.keepalive.url, { credentials: 'same-origin', cache: 'no-store' }).catch(() => {});
        }, config.keepalive.interval);
    }
    try {
        await open(true);
        if (ai && ai.open === true) {
            showAi();
        }
    } catch (error) {
        fail(error);
        state.value = 'ended';
    }
});
onBeforeUnmount(() => {
    window.removeEventListener('resize', onSideRoom);
    document.documentElement.classList.remove('as-builder-resizing');
    window.removeEventListener('message', onMessage);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('beforeunload', onBeforeUnload);
    document.removeEventListener('keydown', onKey);
    if (roomWatch) {
        roomWatch.disconnect();
    }
    clearTimeout(historyTimer);
    clearTimeout(renewTimer);
    clearTimeout(draftTimer);
    clearInterval(aliveTimer);
});
</script>
<template>
    <div class="as-builder" :class="{ 'as-builder-interact': interact }">
        <header class="as-builder-bar">
            <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="close" :disabled="busy" @click="close">&larr; {{ t.close }}</button>
            <button type="button" class="btn btn-sm btn-as btn-as-primary as-builder-plus" data-action="elements" :title="t.addElement" :aria-label="t.addElement" :disabled="state !== 'ready'" @click="showElements"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
            <button v-if="canAi" type="button" class="btn btn-sm btn-as btn-as-light as-builder-ai-button" data-action="ai" :title="t.aiTitle" :disabled="state !== 'ready' || busy" @click="showAi"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i><span class="ms-1">{{ t.aiButton }}</span><span class="badge text-bg-warning ms-1">{{ t.aiBeta }}</span></button>
            <h1 class="as-builder-title text-truncate">{{ config.title }}</h1>
            <span v-if="noArticle && page.first" class="as-builder-page" data-note="no-article">
                <span class="text-truncate" :title="t.previewNoArticle">{{ t.previewNoArticle }}</span>
            </span>
            <span v-else-if="!page.first || page.alone" class="as-builder-page" :data-alone="page.alone ? '1' : null">
                <span v-if="page.alone" class="text-truncate" :title="t.previewAlone">{{ t.previewAlone }}</span>
                <span v-else class="text-truncate" :title="page.title + ' ' + page.path">{{ t.previewPage.replace('%s', page.title !== '' ? page.title : page.path) }}</span>
                <button v-if="!page.first" type="button" class="btn btn-sm btn-as btn-as-light" data-action="first-page" :title="t.previewFirst" :aria-label="t.previewFirst" @click="firstPage"><i class="fa-solid fa-house" aria-hidden="true"></i></button>
            </span>
            <span class="as-builder-status" role="status" aria-live="polite">{{ statusText }}</span>
            <div class="as-builder-actions">
                <div v-if="DEVICES.length > 1" class="btn-group as-builder-devices" role="group">
                    <button v-for="item in DEVICES" :key="item.code" type="button" class="btn btn-sm btn-as" :class="device.code === item.code ? 'btn-as-primary' : 'btn-as-light'" :data-device="item.code" :title="item.title" :aria-label="item.title" :aria-pressed="device.code === item.code ? 'true' : 'false'" @click="deviceCode = item.code"><i :class="item.icon" aria-hidden="true"></i></button>
                </div>
                <div class="btn-group as-builder-history" role="group">
                    <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="undo" :title="undoHint" :aria-label="undoHint" :disabled="!canUndo || busy || state !== 'ready'" @click="undo"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
                    <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="redo" :title="redoHint" :aria-label="redoHint" :disabled="!canRedo || busy || state !== 'ready'" @click="redo"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i></button>
                </div>
                <button type="button" class="btn btn-sm btn-as" :class="interact ? 'btn-as-primary' : 'btn-as-light'" :aria-pressed="interact ? 'true' : 'false'" :title="t.interactHint" data-action="interact" :disabled="state !== 'ready'" @click="toggleInteract">{{ t.interact }}</button>
                <button type="button" class="btn btn-sm btn-as btn-as-primary" data-action="save" :class="{ 'as-builder-saving': saving }" :aria-busy="saving ? 'true' : null" :aria-disabled="saving ? 'true' : null" :disabled="!saving && (busy || state !== 'ready' || !dirty)" @click="save"><span class="as-builder-save-label">{{ t.save }}</span><span v-if="saving" class="spinner-border spinner-border-sm" aria-hidden="true"></span></button>
            </div>
        </header>
        <div v-if="notice" class="as-builder-notice alert m-0 rounded-0" :class="`alert-` + notice.type" role="alert">
            <span>{{ notice.text }}</span>
            <button v-if="notice.action" type="button" class="btn btn-sm btn-as btn-as-light ms-3" @click="notice.action">{{ notice.actionText }}</button>
            <button v-if="state === 'ready'" type="button" class="btn-close ms-auto" :aria-label="t.dismiss" @click="notice = null"></button>
        </div>
        <div v-if="aiRun" class="as-builder-notice as-builder-ai-run alert alert-info m-0 rounded-0" role="status" aria-live="polite" data-part="ai-run">
            <span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
            <span>{{ t.aiGenerating.replace('{n}', aiRun.n).replace('{total}', aiRun.total).replace('{name}', () => aiRun.name) }}</span>
            <button type="button" class="btn btn-sm btn-as btn-as-light ms-3" data-action="ai-stop" @click="stopAi">{{ t.aiStop }}</button>
        </div>
        <div class="as-builder-body">
            <aside ref="side" class="as-builder-side" :style="sideStyle">
                <template v-if="state === 'ready'">
                    <BuilderPanel v-if="selectedNode && selectedForm && sublayoutOf(selectedNode) === ''" ref="panel" :key="panelKey" :path="selected" :element="selectedNode" :form="selectedForm" :label="labelOf(selected, selectedNode)" :colorMode="colorMode" :hint="inlineHint" :layoutType="layoutType" :actions="aiActions" :text="t" @update:params="applyParams" @action="showAiAction" @close="deselect" />
                    <template v-else>
                        <div v-if="selectedNode && sublayoutOf(selectedNode) !== ''" class="as-builder-sublayout" data-part="sublayout">
                            <button type="button" class="as-builder-back" @click="deselect">&larr; {{ t.structure }}</button>
                            <h2>{{ t.sublayoutTitle.replace('%s', sublayoutTitle(selectedNode)) }}</h2>
                            <p>{{ t.sublayoutHelp }}</p>
                            <button type="button" class="btn btn-as btn-as-primary w-100" data-action="edit-sublayout" :disabled="busy" @click="editSublayout">{{ t.sublayoutEdit }}</button>
                        </div>
                        <p v-else-if="selectedNode" class="alert alert-warning m-3">{{ t.noSettings }}</p>
                        <div class="as-builder-tabs" role="tablist">
                            <button type="button" role="tab" data-tab="elements" :class="{ active: sideTab === 'elements' }" :aria-selected="sideTab === 'elements' ? 'true' : 'false'" @click="sideTab = 'elements'">{{ t.elements }}</button>
                            <button type="button" role="tab" data-tab="structure" :class="{ active: sideTab === 'structure' }" :aria-selected="sideTab === 'structure' ? 'true' : 'false'" @click="sideTab = 'structure'">{{ t.structure }}</button>
                        </div>
                        <BuilderElements v-if="sideTab === 'elements'" :form="config.constant.form_template" :system="singleUse" :source="elementSource" :text="t" :where="addWhere" @pick="pickElement" @grab="grabElement" />
                        <BuilderTree v-else :layout="layout" :all-folded="allFolded" @fold-all="foldAll" />
                    </template>
                </template>
                <p v-else-if="state === 'loading'" class="p-3 m-0">{{ t.loading }}</p>
            </aside>
            <div class="as-builder-resize" role="separator" aria-orientation="vertical" tabindex="0" :title="t.resizeSide" :aria-label="t.resizeSide" :aria-valuemin="SIDE_MIN" :aria-valuenow="sideWidth > 0 ? sideWidth : undefined" @pointerdown="onSideDown" @pointermove="onSideMove" @pointerup="onSideUp" @pointercancel="onSideUp" @lostpointercapture="onSideUp" @dblclick="sideReset" @keydown="onSideKey"></div>
            <LayoutGrid v-if="asking && asking.what === 'grid'" :sublayouts="asking.section && elementSource === 'root' ? sectionSublayouts : []" :sublayoutsTitle="t.elementsSublayouts" :aiLabel="asking.section && canAi ? t.aiSectionButton : ''" :aiBadge="t.aiBeta" @update:close-element="answer(null)" @update:saveElement="answer" />
            <SelectElement v-if="asking && asking.what === 'element'" :form="config.constant.form_template" type="" :system="singleUse" :source="elementSource" @update:close-element="answer(null)" @update:selectElement="answer" />
            <BuilderAi v-if="aiOpen && ai" :ai="ai" :ask="aiAsk" :text="t" :start="aiKept" :single="aiSectionAt !== null" :key="aiSectionAt === null ? 'page' : 'section'" @close="closeAi" @generate="aiGenerate" />
            <BuilderAiAction v-if="aiAction && ai" :key="aiAction.action.name + aiAction.id" :action="aiAction.action" :ai="ai" :run="aiRunAction" :text="t" :widget="aiAction.widget" @close="aiAction = null" />
            <div v-if="ghost" class="as-builder-ghost" :style="{ left: ghost.x + 'px', top: ghost.y + 'px' }">{{ ghost.title }}</div>
            <main ref="canvas" class="as-builder-canvas">
                <iframe v-if="frameUrl !== '' && state !== 'ended'" ref="frame" :src="frameUrl" :title="t.preview" :style="frameStyle"></iframe>
            </main>
        </div>
    </div>
</template>
