<script setup>
import { computed, onBeforeMount, onBeforeUnmount, onMounted, onUpdated, reactive, ref, watch, inject } from 'vue';
import { showAlert } from "../../services/dialog.js";
import { MultiListSelect } from "vue-search-select"
import axios from "axios";
import LayoutBuilder from "./LayoutBuilder.vue";
import Modal from "./Modal.vue";
import SelectElement from "./SelectElement.vue";
import LayoutGrid from "./LayoutGrid.vue";
import { useT } from "../../services/language.js";
const t = useT();
const emit = defineEmits(['update:modelValue', 'update:subLayouts', 'update:Preset']);
const props = defineProps({
    modelValue: { type: String, default: '' },
    field: { type: Object, default: null },
    colorMode: { default: 0 },
    source: { type: String, default: 'root' },
    presetUpdated: { type: Boolean, default: false },
    layoutType: { type: String, default: '' }
});
const constant  =   inject('constant', {});
const language  =   inject('language', []);
const api    =   inject('api');

onBeforeMount(()=>{
    layout.value    =   props.field.input.value;
    form_template.value = constant.form_template;
    Object.keys(constant.form_template).forEach(key => {
        if (!constant.form_template[key].info.multiple) {
            system.value[constant.form_template[key].info.type] = true;
        }
    })
    if (typeof layout.value.devices === 'undefined') {
        layout.value.devices = [ 
            { "code": "lg", "icon": "fa-solid fa-computer", "title": "Large Device" }, 
            { "code": "md", "icon": "fa-solid fa-laptop", "title": "Medium Device" }, 
            { "code": "sm", "icon": "fa-solid fa-tablet-screen-button", "title": "On Tablet" }, 
            { "code": "xs", "icon": "fa-solid fa-mobile-screen", "title": "On Mobile" } 
        ];
    }
    activeDevice.value = layout.value.devices[0].code;

    if (props.source === 'article_layouts') {
        let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=getArticleFormTemplate&id="+constant.template_id+"&ts="+Date.now();
        if (process.env.NODE_ENV === 'development') {
            url = "articleformtemplate_ajax.txt?ts="+Date.now();
        }
        axios.get(url)
        .then(function (response) {
            if (response.data.status === 'success') {
                form_template.value = response.data.data;
            }
        })
        .catch(function (error) {
            // handle error
            console.log(error);
        });
    }
})
onUpdated(()=>{
    if (props.presetUpdated === true) {
        emit('update:Preset', false);
        system.value    =   {};
        Object.keys(constant.form_template).forEach(key => {
            if (!constant.form_template[key].info.multiple) {
                system.value[constant.form_template[key].info.type] = true;
            }
        })
        const tmp = JSON.parse(props.modelValue);
        layout.value.sections = tmp.sections;
        if (typeof tmp.devices !== 'undefined') {
            layout.value.devices = tmp.devices;
            activeDevice.value = tmp.devices[0].code;
        } else {
            layout.value.devices = [
                { "code": "lg", "icon": "fa-solid fa-computer", "title": "Large Device" },
                { "code": "md", "icon": "fa-solid fa-laptop", "title": "Medium Device" },
                { "code": "sm", "icon": "fa-solid fa-tablet-screen-button", "title": "On Tablet" },
                { "code": "xs", "icon": "fa-solid fa-mobile-screen", "title": "On Mobile" }
            ];
            activeDevice.value = layout.value.devices[0].code;
        }
        // Another layout was loaded: its history starts here
        resetHistory();
    }
})
const layout = ref([]);
const system = ref({});
const activeDevice = ref('lg');
const responsive = [
    {
        code: 'xxl',
        icon: 'fa-solid fa-tv',
        title: 'Extra Extra Large'
    },
    {
        code: 'xl',
        icon: 'fa-solid fa-desktop',
        title: 'Extra Large'
    },
    {
        code: 'lg',
        icon: 'fa-solid fa-computer',
        title: 'Large Device'
    },
    {
        code: 'md',
        icon: 'fa-solid fa-laptop',
        title: 'Medium Device'
    },
    {
        code: 'sm',
        icon: 'fa-solid fa-tablet-screen-button',
        title: 'On Tablet'
    },
    {
        code: 'xs',
        icon: 'fa-solid fa-mobile-screen',
        title: 'On Mobile'
    },
]

function onSelectDevice(items, lastSelectItem) {
    if (items.length) {
        layout.value.devices = items
        activeDevice.value = layout.value.devices[0].code;
    } else {
        showAlert(t('ASTROID_MANAGER_DEVICE_REQUIRED', 'At least one device must stay enabled.'));
    }
}

function updateSystem(addonType, value = false) {
    if (typeof system.value[addonType] !== 'undefined') {
        system.value[addonType] = value;
    }
}

const _showModal = ref(false);
const _showElement = ref(false);
const _showGrid = ref(false);
const layout_text = computed(() => {
  return JSON.stringify(layout.value);
})
watch(layout_text, (newText) => {
    if (newText !== props.modelValue) {
        emit('update:modelValue', newText);
    }
    scheduleHistory();
})

// Undo / redo: snapshots of the layout, one per change (quick successive changes are merged)
const HISTORY_LIMIT = 50;
const history = ref([]);
const historyIndex = ref(-1);
const _toolbar = ref(null);
let historyTimer = null;
let userTouched = false;
const canUndo = computed(() => historyIndex.value > 0);
const canRedo = computed(() => historyIndex.value > -1 && historyIndex.value < history.value.length - 1);
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
const undoHint = t('ASTROID_MANAGER_UNDO_SHORTCUT', 'Undo (%s)', isMac ? '\u2318Z' : 'Ctrl+Z');
const redoHint = t('ASTROID_MANAGER_REDO_SHORTCUT', 'Redo (%s)', isMac ? '\u21e7\u2318Z' : 'Ctrl+Y');

function resetHistory() {
    clearTimeout(historyTimer);
    historyTimer = null;
    userTouched = false;
    history.value = [layout_text.value];
    historyIndex.value = 0;
}
function recordHistory() {
    clearTimeout(historyTimer);
    historyTimer = null;
    const text = layout_text.value;
    if (history.value[historyIndex.value] === text) {
        return;
    }
    if (!userTouched) {
        // The builder tidies a layout right after loading it: that is the starting point, not an edit
        history.value = [text];
        historyIndex.value = 0;
        return;
    }
    const list = history.value.slice(0, historyIndex.value + 1);
    list.push(text);
    while (list.length > HISTORY_LIMIT) {
        list.shift();
    }
    history.value = list;
    historyIndex.value = list.length - 1;
}
function scheduleHistory() {
    clearTimeout(historyTimer);
    if (!userTouched) {
        recordHistory();
        return;
    }
    historyTimer = setTimeout(recordHistory, 300);
}
function restoreHistory(index) {
    const data = JSON.parse(history.value[index]);
    historyIndex.value = index;
    system.value = {};
    Object.keys(constant.form_template).forEach(key => {
        if (!constant.form_template[key].info.multiple) {
            system.value[constant.form_template[key].info.type] = true;
        }
    });
    layout.value.sections = data.sections;
    if (typeof data.devices !== 'undefined') {
        layout.value.devices = data.devices;
        if (!data.devices.some(device => device.code === activeDevice.value)) {
            activeDevice.value = data.devices[0].code;
        }
    }
}
function undo() {
    if (historyTimer !== null) {
        recordHistory();
    }
    if (canUndo.value) {
        restoreHistory(historyIndex.value - 1);
    }
}
function redo() {
    if (historyTimer !== null) {
        recordHistory();
    }
    if (canRedo.value) {
        restoreHistory(historyIndex.value + 1);
    }
}
function markTouched() {
    userTouched = true;
}
function onHistoryKey(event) {
    markTouched();
    if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return;
    }
    const key = event.key.toLowerCase();
    const wantsUndo = key === 'z' && !event.shiftKey;
    const wantsRedo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
    if (!wantsUndo && !wantsRedo) {
        return;
    }
    // Only the builder on screen reacts, and never while typing or while a popup is open
    if (!_toolbar.value || _toolbar.value.offsetParent === null) {
        return;
    }
    const target = event.target;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) {
        return;
    }
    if (_showModal.value || _showElement.value || _showGrid.value || _showSublayoutModal.value || document.querySelector('.astroid-modal, .modal.show, .as-dialog')) {
        return;
    }
    event.preventDefault();
    if (wantsUndo) {
        undo();
    } else {
        redo();
    }
}
onMounted(() => {
    resetHistory();
    document.addEventListener('pointerdown', markTouched, true);
    document.addEventListener('keydown', onHistoryKey);
});
onBeforeUnmount(() => {
    clearTimeout(historyTimer);
    document.removeEventListener('pointerdown', markTouched, true);
    document.removeEventListener('keydown', onHistoryKey);
});
const element = ref({});
const form_template = ref({});
function editElement(el) {
    element.value = el;
    _showModal.value = true;
}
function saveElement(param) {
    const updateParams = (el) => {
        if (element.value.type === el.type && element.value.id === el.id) {
            el.params = param;
            element.value = {};
            return true;
        }
        return false;
    };

    layout.value.sections.forEach(section => {
        if (updateParams(section)) return;
        section.rows.forEach(row => {
            if (updateParams(row)) return;
            row.cols.forEach(column => {
                if (updateParams(column)) return;
                column.elements.forEach(el => {
                    if (updateParams(el)) return;
                });
            });
        });
    });
}

const select_element_type = ref('');
function selectElement(el, type = '') {
    select_element_type.value = type;
    element.value = el;
    _showElement.value = true;
}

function hanleLayoutResponse (responseData) {
    if (responseData.status === 'success') {
        let sublayout_data = JSON.parse(responseData.data.data);
        const sec = Date.now() * 1000 + Math.random() * 1000;
        layout.value.sections.every((section, index) => {
            if (element.value.id === section.id) {
                sublayout_data.sections.forEach((section, sub_idx) => {
                    layout.value.sections.splice(index+sub_idx+1, 0, {
                        id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                        type: section.type,
                        rows: section.rows,
                        params: section.params,
                        state: 1
                    });
                });
                // continue
                element.value = {};
                return false;
            }
            return true;
        });
    }
}
async function addElement(addon) {
    if (select_element_type.value === 'loadSublayout') {
        let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=getlayout&ts="+Date.now();
        if (constant.cms_name === 'moodle') {
            const response = await api.moodleRequest('local_moon_layout', {
                theme: constant.template_name,
                task: 'get_layout',
                filearea: 'layouts',
                itemid: 0,
                name: addon.name
            });
            response.data[0].data.data = JSON.parse(response.data[0].data.data);
            hanleLayoutResponse(response.data[0].data);
        } else {
            if (process.env.NODE_ENV === 'development') {
                url = "editlayout_ajax.txt?ts="+Date.now();
            }
            const formData = new FormData(); // pass data as a form
            formData.append(constant.astroid_admin_token, 1);
            formData.append('name', addon.name);
            formData.append('template', constant.tpl_template_name);
            formData.append('type', 'layouts');
            axios.post(url, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }).then((response) => {
                hanleLayoutResponse(response.data);
            }).catch((err) => {
                console.error(err);
            });
        }
    } else {
        let id = Date.now() * 1000 + Math.random() * 1000;
        id = id.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000);
        let params = [
            {name: 'title', value: addon.title}
        ];
        if (addon.type === `sublayout`) {
            params.push({name: 'source', value: addon.name});
            params.push({name: 'desc', value: addon.desc});
            params.push({name: 'thumbnail', value: addon.thumbnail});
        }
        const new_element = {
            id: id,
            type: addon.type,
            state: 1,
            params: params
        }
        layout.value.sections.every(section => {
            section.rows.every(row => {
                row.cols.every(column => {
                    if (element.value.id === column.id) {
                        column.elements.push(new_element);
                        if (typeof system.value[addon.type] !== 'undefined') {
                            system.value[addon.type] = false;
                        }
                        element.value = {};
                        return false;
                    }
                    return true;
                });
                return true;
            });
            return true;
        });
        if (addon.type !== `sublayout`) {
            editElement(new_element);
        }
    }
}
function closeElement() {
    _showModal.value = false;
}

function addGrid(grid = []) {
    const sec = Date.now() * 1000 + Math.random() * 1000;
    let tmp_grid = [];
    grid.forEach(col => {
        if (col > 0) {
            tmp_grid.push({
                id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                type: 'column',
                size: {
                    xxl: col,
                    xl: col,
                    lg: col,
                    md: 12,
                    sm: 12,
                    xs: 12
                },
                elements: []
            })
        }
    });
    layout.value.sections.push({
        id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
        type: 'section',
        rows: [
            {
                id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                type: 'row',
                cols: tmp_grid
            }
        ],
        params: [
            {name: 'title', value: 'Astroid Section'}
        ]
    });
    _showGrid.value = false;
}

// Sublayout
const formInfo = reactive({
    title: '',
    desc: '',
    thumbnail: '',
    name: ''
});
const toast_msg = reactive({
    header: '',
    body:'',
    icon: '',
    color:'darkviolet'
});
const files = ref(null);
const save_disabled = ref(false);
const sublayout =   ref('{"sections":[]}');
const _showSublayoutModal = ref(false);
const _subFormTitle = ref(null);
function openSaveLayout(data) {
    _showSublayoutModal.value = true;
    sublayout.value = JSON.stringify(data);
}
function onFileChange(e) {
    files.value = e.target.files || e.dataTransfer.files;
}
function handleSaveResponse(responseData) {
    const toastAstroidMsg = document.getElementById(props.field.input.id+`_saveSectionToast`);
    const toastBootstrap = Toast.getOrCreateInstance(toastAstroidMsg);
    if (responseData.status === 'success') {
        toast_msg.icon = 'fa-solid fa-rocket';
        toast_msg.header = t('ASTROID_MANAGER_SUB_LAYOUT_IS_SAVED', 'Sub-layout %s is saved.', formInfo.title);
        toast_msg.body = t('ASTROID_MANAGER_SUBLAYOUT_SAVED_HINT', 'You can use it in your layout builder.');
        toast_msg.color = 'green';
        save_disabled.value = false;
        formInfo.title = '';
        formInfo.desc = '';
        formInfo.name = '';
        formInfo.thumbnail = '';
        files.value = null;
        document.getElementById(props.field.input.id+`_saveLayout_form`).reset();
        sublayout.value = '{"sections":[]}';
        emit('update:subLayouts');
        _showSublayoutModal.value = false;
    } else {
        toast_msg.icon = 'fa-regular fa-face-sad-tear';
        toast_msg.header = t('ASTROID_MANAGER_SUB_LAYOUT_IS_NOT_SAVED', 'Sub-layout %s is not saved.', formInfo.title);
        toast_msg.body = responseData.message;
        toast_msg.color = 'red';
    }
    toastBootstrap.show();
}
async function saveSublayout() {
    if (!formInfo.title) {
        await showAlert(t('ASTROID_MANAGER_LAYOUT_TITLE_REQUIRED', 'Enter a title for the layout.'));
        _subFormTitle.value.focus();
        return false;
    }
    save_disabled.value = true;
    if (constant.cms_name === 'moodle') {
        let args = {
            theme: constant.template_name,
            task: 'save_layout',
            filearea: 'layouts',
            itemid: 0,
            data: sublayout.value,
            title: formInfo.title,
            desc: formInfo.desc,
            thumbnail_old: formInfo.thumbnail,
            name: '',
        };
        if (formInfo.name !== ``) {
            args.name = formInfo.name;
        }
        const response = await api.moodleRequest('local_moon_save_layout',  args);
        response.data[0].data.data = JSON.parse(response.data[0].data.data);
        handleSaveResponse(response.data[0].data);
    } else {
        let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=savelayout&ts="+Date.now();
        const formData = new FormData(); // pass data as a form
        formData.append(constant.astroid_admin_token, 1);
        formData.append('title', formInfo.title);
        formData.append('desc', formInfo.desc);
        formData.append('data', sublayout.value);
        formData.append('thumbnail_old', formInfo.thumbnail);
        if (files.value !== null && files.value.length) {
            formData.append('thumbnail', files.value[0]);
        }
        if (formInfo.name !== ``) {
            formData.append('name', formInfo.name);
        }
        formData.append('template', constant.tpl_template_name);
        axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }).then((response) => {
            handleSaveResponse(response.data);
        }).catch((err) => {
            console.error(err);
        });
    }
}
</script>
<template>
    <div class="as-layout-toolbar" ref="_toolbar">
    <div class="astroid-btn-group responsive-devices text-center" role="group" :aria-label="t('ASTROID_MANAGER_RESPONSIVE_DEVICES', 'Responsive Devices')">
        <span v-for="(option, idx) in layout.devices" :key="idx">
            <input type="radio" class="btn-check" v-model="activeDevice" :id="props.field.input.id+`responsive-device-`+option.code" :value="option.code" autocomplete="off">
            <label class="btn btn-sm btn-as btn-outline-secondary" data-bs-toggle="tooltip" :data-bs-title="option.title" :for="props.field.input.id+`responsive-device-`+option.code"><i class="fa-xl" :class="option.icon"></i></label>
        </span>
        <span>
            <button class="layout-config btn btn-sm btn-as btn-outline-secondary" @click.prevent="" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`_selectDevices`"><i class="fas fa-cog"></i></button>
        </span>
    </div>
    <div class="as-layout-history" role="group" :aria-label="t('ASTROID_MANAGER_UNDO_AND_REDO', 'Undo and redo')">
        <button type="button" class="btn btn-sm btn-as btn-outline-secondary" :disabled="!canUndo" :title="undoHint" :aria-label="t('ASTROID_MANAGER_UNDO', 'Undo')" @click.prevent="undo"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
        <button type="button" class="btn btn-sm btn-as btn-outline-secondary" :disabled="!canRedo" :title="redoHint" :aria-label="t('ASTROID_MANAGER_REDO', 'Redo')" @click.prevent="redo"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i></button>
    </div>
    </div>
    <div class="modal fade" :id="props.field.input.id+`_selectDevices`" tabindex="-1" aria-labelledby="selectDevicesLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h3 class="modal-title fs-5" id="selectDevicesLabel">{{ t('ASTROID_MANAGER_LAYOUT_CONFIGURATIONS', 'Layout Configurations') }}</h3>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" :aria-label="t('JCLOSE', 'Close')"></button>
                </div>
                <div class="modal-body">
                    <div>
                        <label :for="props.field.id+`-responsive-device-select`" class="form-label">{{ t('ASTROID_MANAGER_SELECT_DEVICES', 'Select your devices') }}</label>
                        <multi-list-select
                            :list="responsive"
                            option-value="code"
                            option-text="title"
                            :id="props.field.id+`-responsive-device-select`"
                            :selected-items="layout.devices"
                            :placeholder="t('ASTROID_MANAGER_SELECT_DEVICE', 'Select a device')"
                            @select="onSelectDevice"
                        >
                        </multi-list-select>
                    </div>
                </div>
            </div>
        </div>
    </div>
    <div v-if="(typeof layout.sections === 'undefined' || layout.sections.length === 0)" class="text-center">
        <button class="btn btn-lg btn-as btn-as-primary mt-4" :class="{'btn-primary' : props.source === 'joomla_module'}" @click.prevent="_showGrid = true"><i class="fa-solid fa-plus me-2"></i>{{ t('ASTROID_MANAGER_ADD_SECTION', 'Add Section') }}</button>
        <Transition name="fade">
            <LayoutGrid v-if="_showGrid" @update:close-element="_showGrid = false" @update:saveElement="addGrid" />
        </Transition>
    </div>
    <LayoutBuilder :list="layout" 
        group="root" :system="system" 
        :form="form_template" 
        :device="activeDevice"
        :source="props.source"
        @edit:Element="editElement"
        @select:Element="selectElement" 
        @update:System="updateSystem" 
        @save:Sublayout="openSaveLayout"
        />
    <Transition name="fade">
        <Modal v-if="_showModal" :element="element" :form="form_template[element.type]" :colorMode="props.colorMode" :layoutType="props.layoutType" @update:saveElement="saveElement" @update:close-element="closeElement" />
    </Transition>
    <Transition name="fade">
        <SelectElement v-if="_showElement" :form="form_template" :type="select_element_type" :system="system" :source="props.source" @update:close-element="_showElement = false" @update:selectElement="addElement" />
    </Transition>
    <form :id="props.field.input.id+`_saveLayout_form`" v-if="props.source === `root` && _showSublayoutModal">
        <div class="astroid-modal modal d-block" :id="props.field.input.id+`_saveLayout`" tabindex="-1" :aria-labelledby="props.field.input.id+`saveLayoutLabel`" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title fs-5" :id="props.field.input.id+`_saveLayoutLabel`">{{ t('ASTROID_MANAGER_LAYOUT_INFORMATION', 'Layout Information') }}</h3>
                        <button type="button" class="btn-close" :aria-label="t('JCLOSE', 'Close')" @click="_showSublayoutModal = false"></button>
                    </div>
                    <div class="modal-body">
                        <div>
                            <div class="mb-3">
                                <label :for="props.field.input.id+`_saveLayout_title`" class="form-label">{{ t('ASTROID_MANAGER_TITLE', 'Title') }}</label>
                                <input type="text" v-model="formInfo.title" class="form-control" :id="props.field.input.id+`_saveLayout_title`" :placeholder="t('ASTROID_MANAGER_TITLE', 'Title')" ref="_subFormTitle" required>
                            </div>
                            <div class="mb-3">
                                <label :for="props.field.input.id+`_saveLayout_desc`" class="form-label">{{ t('ASTROID_MANAGER_DESCRIPTION', 'Description') }}</label>
                                <textarea class="form-control" v-model="formInfo.desc" :id="props.field.input.id+`_saveLayout_desc`" rows="3"></textarea>
                            </div>
                            <div v-if="formInfo.thumbnail !== ``" class="mb-3">
                                <img class="img-thumbnail" :src="constant.site_url + `/media/templates/site/` + constant.tpl_template_name + `/images/layouts/` + formInfo.thumbnail" :alt="formInfo.title">
                            </div>
                            <div class="mb-3">
                                <label :for="props.field.input.id+`_saveLayout_thumbnail`" class="form-label">{{ t('ASTROID_MANAGER_SELECT_YOUR_THUMBNAIL', 'Select your thumbnail') }}</label>
                                <input class="form-control" type="file" @change="onFileChange" :id="props.field.input.id+`_saveLayout_thumbnail`">
                            </div>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-sm btn-as btn-as-light" :aria-label="t('JCLOSE', 'Close')" :disabled="save_disabled" @click="_showSublayoutModal = false">{{ language.ASTROID_BACK }}</button>
                        <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="saveSublayout()" :disabled="save_disabled" v-html="language.JSAVE"></button>
                    </div>
                </div>
            </div>
        </div>
    </form>
    <div class="toast-container position-fixed bottom-0 end-0 p-3">
        <div :id="props.field.input.id+`_saveSectionToast`" class="toast" role="alert" aria-live="assertive" aria-atomic="true">
            <div class="toast-header">
                <i class="me-2" :class="toast_msg.icon" :style="{color: toast_msg.color}"></i>
                <strong class="me-auto">{{ toast_msg.header }}</strong>
                <button type="button" class="btn-close" data-bs-dismiss="toast" :aria-label="t('JCLOSE', 'Close')"></button>
            </div>
            <div class="toast-body">
                {{ toast_msg.body }}
            </div>
        </div>
    </div>
    <input
        :id="props.field.input.id"
        :name="props.source === 'joomla_module' ? 'astroid_module_layout' : props.field.input.name"
        :value="modelValue"
        type="hidden"
    />
</template>