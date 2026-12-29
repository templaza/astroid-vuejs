<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import axios from "axios";
import { useT } from "../../services/language.js";
const t = useT();

// A link: an address that is typed, or a page of the site picked from a list. The value is the
// address as text (index.php?… for a page), the same as the value of a text field.
const emit = defineEmits(['update:modelValue']);
const props = defineProps(['modelValue', 'field']);

const sources = Array.isArray(props.field.input.sources) ? props.field.input.sources : [];
const open = ref(false);
const active = ref(sources.length ? sources[0].name : '');
const search = ref('');
const items = ref([]);
const more = ref(false);
const loading = ref(false);
const failed = ref(false);
// The page the saved address opens: { title, label }
const info = ref(null);

let known = typeof props.modelValue === 'string' ? props.modelValue : '';
let request = 0;
let describing = 0;
let timer = null;

function ajax(params) {
    if (process.env.NODE_ENV === 'development') {
        return axios.get((params.action === 'title' ? 'link_title_ajax.txt' : 'links_ajax.txt') + '?ts=' + Date.now());
    }
    return axios.get(props.field.input.ajax, { params: { ...params, ts: Date.now() } });
}

function load(append = false) {
    const current = ++request;
    loading.value = true;
    failed.value = false;
    if (!append) {
        items.value = [];
        more.value = false;
    }
    ajax({ action: 'items', source: active.value, search: search.value.trim(), offset: append ? items.value.length : 0 })
        .then(response => {
            if (current !== request) {
                return;
            }
            const data = response.data && response.data.status === 'success' ? response.data.data : null;
            if (!data || !Array.isArray(data.items)) {
                failed.value = true;
                return;
            }
            items.value = append ? items.value.concat(data.items) : data.items;
            more.value = data.more === true;
        })
        .catch(() => {
            if (current === request) {
                failed.value = true;
            }
        })
        .finally(() => {
            if (current === request) {
                loading.value = false;
            }
        });
}

// Asks which page an address of the site opens, to show its title under the field.
function describe() {
    const current = ++describing;
    info.value = null;
    if (!sources.length || !/^index\.php\?/.test(known)) {
        return;
    }
    ajax({ action: 'title', link: known })
        .then(response => {
            const data = response.data && response.data.status === 'success' ? response.data.data : null;
            if (current === describing && data && typeof data.title === 'string' && data.title !== '') {
                info.value = { title: data.title, label: typeof data.label === 'string' ? data.label : '' };
            }
        })
        .catch(() => {});
}

function toggle() {
    open.value = !open.value;
    if (open.value) {
        search.value = '';
        load();
    }
}

function selectSource(name) {
    if (active.value !== name) {
        active.value = name;
        load();
    }
}

function onSearch() {
    clearTimeout(timer);
    timer = setTimeout(() => load(), 300);
}

function typed(value) {
    known = value;
    describing++;
    info.value = null;
    emit('update:modelValue', value);
}

function pick(item) {
    if (typeof item.link !== 'string' || item.link === '') {
        return;
    }
    const source = sources.find(one => one.name === active.value);
    known = item.link;
    describing++;
    // An address typed into a menu item (another site, an anchor) is not a page to name.
    info.value = /^index\.php\?/.test(item.link) ? { title: item.title, label: source ? source.label : '' } : null;
    emit('update:modelValue', item.link);
    open.value = false;
}

function showGroup(index) {
    const group = items.value[index].group;
    return typeof group === 'string' && group !== '' && (index === 0 || items.value[index - 1].group !== group);
}

// A value that comes from elsewhere: a preset, another item of a list.
watch(() => props.modelValue, value => {
    value = typeof value === 'string' ? value : '';
    if (value !== known) {
        known = value;
        describe();
    }
});

onMounted(describe);
onBeforeUnmount(() => clearTimeout(timer));
</script>
<template>
    <div class="astroid-link">
        <div class="input-group">
            <input :value="props.modelValue" @input="typed($event.target.value)" type="text" :id="props.field.input.id" :name="props.field.input.name" class="astroid-text form-control" @keydown.enter.prevent="" :aria-label="props.field.label" :placeholder="props.field.input.hint ? props.field.input.hint : (sources.length ? t('ASTROID_MANAGER_LINK_HINT', 'https://… or select a page') : '')">
            <button v-if="sources.length" class="btn btn-outline-secondary astroid-link-toggle" :class="{ active: open }" type="button" :title="t('ASTROID_MANAGER_LINK_SELECT_TITLE', 'Select a page of your site')" :aria-expanded="open ? 'true' : 'false'" @click.prevent="toggle"><i class="fa-solid fa-link me-1" aria-hidden="true"></i>{{ t('ASTROID_MANAGER_SELECT', 'Select') }}</button>
        </div>
        <div v-if="info" class="astroid-link-info form-text text-truncate" :title="info.title"><i class="fa-solid fa-arrow-turn-up fa-rotate-90 me-2" aria-hidden="true"></i><span v-if="info.label">{{ info.label }}: </span><strong>{{ info.title }}</strong></div>
        <div v-if="open" class="card astroid-link-box mt-2">
            <div class="card-header">
                <div class="d-flex align-items-start">
                    <div class="astroid-link-sources flex-grow-1" role="group" :aria-label="t('ASTROID_MANAGER_LINK_SELECT_TITLE', 'Select a page of your site')">
                        <template v-for="source in sources" :key="source.name">
                            <input type="radio" class="btn-check" :id="props.field.input.id + '-source-' + source.name" :checked="active === source.name" autocomplete="off" @change="selectSource(source.name)">
                            <label class="btn btn-sm btn-outline-primary btn-as-outline-primary" :for="props.field.input.id + '-source-' + source.name"><i :class="source.icon" class="me-1" aria-hidden="true"></i>{{ source.label }}</label>
                        </template>
                    </div>
                    <button type="button" class="btn-close ms-2 mt-1" :aria-label="t('ASTROID_MANAGER_CLOSE', 'Close')" @click.prevent="open = false"></button>
                </div>
                <input type="search" class="form-control form-control-sm mt-2" v-model="search" :placeholder="t('ASTROID_MANAGER_LINK_SEARCH', 'Search by title')" :aria-label="t('ASTROID_MANAGER_LINK_SEARCH', 'Search by title')" @input="onSearch" @keydown.enter.prevent="">
            </div>
            <div class="astroid-link-list list-group list-group-flush">
                <template v-for="(item, index) in items" :key="index">
                    <div v-if="showGroup(index)" class="astroid-link-group list-group-item">{{ item.group }}</div>
                    <button type="button" class="list-group-item list-group-item-action d-flex align-items-center" :class="{ 'is-current': item.link !== '' && item.link === props.modelValue }" :aria-current="item.link !== '' && item.link === props.modelValue ? 'true' : null" :disabled="item.link === ''" :style="{ paddingLeft: (1 + item.level * 1.25) + 'rem' }" @click.prevent="pick(item)">
                        <span class="text-truncate flex-grow-1">{{ item.title }}</span>
                        <small v-if="item.note" class="astroid-link-note text-truncate ms-3">{{ item.note }}</small>
                    </button>
                </template>
                <div v-if="loading" class="list-group-item text-body-secondary"><i class="fa-solid fa-spinner fa-spin me-2" aria-hidden="true"></i>{{ t('ASTROID_MANAGER_LOADING', 'Loading...') }}</div>
                <div v-else-if="failed" class="list-group-item text-danger">{{ t('ASTROID_MANAGER_LINK_ERROR', 'The list could not be loaded.') }}</div>
                <div v-else-if="!items.length" class="list-group-item text-body-secondary">{{ t('ASTROID_MANAGER_LINK_EMPTY', 'No page found.') }}</div>
                <button v-if="more && !loading" type="button" class="astroid-link-more list-group-item list-group-item-action text-center" @click.prevent="load(true)">{{ t('ASTROID_MANAGER_LINK_MORE', 'Show more') }}</button>
            </div>
        </div>
    </div>
</template>
