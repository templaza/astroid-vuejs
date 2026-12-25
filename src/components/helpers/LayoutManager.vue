<script setup>
import axios from "axios";
import { askConfirm, showAlert } from "../../services/dialog.js";
import {ref, reactive, computed, inject, onUpdated, watch, onBeforeMount, onMounted, onBeforeUnmount} from "vue";
import Layout from "./Layout.vue";
import { useT } from "../../services/language.js";
import { notify, notifyError, notifyWarning } from "../../services/notify.js";
import { setupLayoutLock, checkoutLayout, checkinLayout } from "../../services/layoutLock.js";
const t = useT();
const emit = defineEmits(['update:modelValue', 'update:Preset', 'update:layoutSaved', 'update:subLayouts', 'update:hasUnsaved']);
const props = defineProps({
    modelValue: { type: String, default: '' },
    field: { type: Object, default: null },
    // main_layouts: modelValue holds the default layout (its name, or its JSON while it is not saved yet).
    // layouts, article_layouts: modelValue is only a refresh signal ('update').
    type: { type: String, default: 'layouts' },
    colorMode: { type: Number, default: 0 },
    presetUpdated: { type: Boolean, default: false }
});
const constant  =   inject('constant', {});
const language  =   inject('language', []);
const utilities =   inject('utilities');
const api       =   inject('api');
const isMain    =   props.type === 'main_layouts';
setupLayoutLock(constant);
// Somebody else is editing the layout of this template style: it can be read but not saved
const lockNote  =   ref('');
// Give the lock of a layout back, unless it still has edits that were not saved
function releaseLayout(name) {
    if (name === '' || (typeof layouts.value[name] !== 'undefined' && layouts.value[name].status === 'updated')) {
        return;
    }
    checkinLayout(props.type, name);
}
const items     =   ref([]);
const layout    =   ref('{"sections":[]}');
const layouts   =   ref({});
const default_layout = ref('{"sections":[]}');
const selected_layout = ref('');
const formInfo = reactive({
    title: '',
    desc: '',
    thumbnail: '',
    name: '',
    layout: 'custom',
    default: false
});
const toast_msg = reactive({
    header: '',
    body:'',
    icon: '',
    color:'darkviolet'
});
const save_disabled = ref(false);
const thumbnailFiles = ref(null);
const thumbnailInput = ref(null);
const importFiles = ref(null);
const importInput = ref(null);
const checklist = ref([]);
const ajaxloading = ref(false);
const reloadLayout = ref(false);
const editItem = ref(false);
const selectedLayouts = ref([]);
const _formTitle = ref(null);
// Header checkbox: checked when every layout is selected, indeterminate when only some are
const checkAll = computed(() => items.value.length > 0 && checklist.value.length === items.value.length);
const checkSome = computed(() => checklist.value.length > 0 && !checkAll.value);

// The default main layout is kept as JSON in the field value until it is saved as a named layout
const isInlineLayout = computed(() => isMain && utilities.isJsonString(props.modelValue));
const canLoadDefault = computed(() => isMain ? formInfo.name !== props.modelValue : (props.type === 'article_layouts' && formInfo.name !== 'default'));

onBeforeMount(() => {
    if (isMain) {
        if (props.modelValue !== '') {
            if (isInlineLayout.value && layout.value !== props.modelValue) {
                layout.value = props.modelValue;
                default_layout.value = props.modelValue;
                resetFormInfo(true);
                editItem.value = true;
            }
        } else {
            layout.value = props.field.input.value;
            default_layout.value = props.field.input.value;
            resetFormInfo(true);
        }
    }
    callAjax();
    if (isMain && (props.modelValue === '' || isInlineLayout.value)) {
        // The layout is kept inside the template style: check that one out
        checkoutLayout('style', constant.template_id).then((lock) => {
            lockNote.value = lock.ok ? '' : lock.message;
        });
    }
})

onUpdated(()=>{
    if (!isMain) {
        if (props.modelValue === 'update') {
            callAjax();
        }
        return;
    }
    if (props.presetUpdated === true) {
        emit('update:Preset', false);
        if (props.modelValue !== '' && !isInlineLayout.value && items.value.some(item => item.name === props.modelValue)) {
            editLayout(props.modelValue);
        } else {
            reloadLayout.value = true;
            layout.value = isInlineLayout.value ? props.modelValue : props.field.input.value;
            default_layout.value = layout.value;
            selected_layout.value = '';
            resetFormInfo(true);
        }
    }
})

watch(layout, (newText) => {
    if (isInlineLayout.value && newText !== props.modelValue) {
        emit('update:modelValue', newText);
    }
    if (selected_layout.value !== '' && newText !== layouts.value[selected_layout.value].data) {
        const entry = layouts.value[selected_layout.value];
        entry.data = newText;
        if (!userTouched) {
            // The builder completes missing values when it opens a layout: that is not an edit
            if (entry.status !== 'updated') {
                entry.clean = newText;
            }
            return;
        }
        if (typeof entry.clean !== 'undefined' && newText === entry.clean) {
            // Back to the content as it was opened or saved (for example after undo)
            if (entry.status === 'updated') {
                entry.status = entry.cleanStatus || 'loaded';
                if (isMain && !Object.keys(layouts.value).some(name => layouts.value[name].status === 'updated')) {
                    emit('update:layoutSaved', true);
                }
            }
            return;
        }
        if (entry.status !== 'updated') {
            entry.cleanStatus = entry.status;
        }
        entry.status = 'updated';
        if (isMain) {
            emit('update:layoutSaved', false);
        }
    }
})

// Only changes made after the user touched the page since a layout was opened count as edits
let userTouched = false;
function markUserTouched() {
    userTouched = true;
}
onMounted(() => {
    document.addEventListener('pointerdown', markUserTouched, true);
    document.addEventListener('keydown', markUserTouched, true);
});
onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', markUserTouched, true);
    document.removeEventListener('keydown', markUserTouched, true);
});

// Tell the manager when a layout has edits that were not saved to its file yet
const hasUnsaved = computed(() => Object.keys(layouts.value).some(name => layouts.value[name] && layouts.value[name].status === 'updated'));
watch(hasUnsaved, (state) => {
    emit('update:hasUnsaved', state);
});

// Edit request coming from a sublayout element in the Layout Builder
const sublayoutEdit = inject('sublayoutEdit', null);
if (sublayoutEdit !== null) {
    watch(sublayoutEdit, (request) => {
        if (props.type !== 'layouts' || !request.name) {
            return;
        }
        if (editItem.value) {
            if (formInfo.name === request.name) {
                return;
            }
        }
        editLayout(request.name);
    });
}

// Open a layout which is already cached in layouts
function openLayout(filename) {
    reloadLayout.value = true;
    layout.value = layouts.value[filename].data;
    formInfo.title = layouts.value[filename].title;
    formInfo.desc = layouts.value[filename].desc;
    formInfo.thumbnail = layouts.value[filename].thumbnail;
    formInfo.name = filename;
    if (isMain) {
        if (constant.cms_name === 'moodle') {
            formInfo.layout = layouts.value[filename].layout ?? 'custom';
        }
        formInfo.default = filename === props.modelValue;
        if (formInfo.default) {
            default_layout.value = layouts.value[filename].data;
        }
    }
    if (layouts.value[filename].status !== 'updated') {
        layouts.value[filename].clean = layouts.value[filename].data;
    }
    userTouched = false;
    selected_layout.value = filename;
    editItem.value = true;
}
function handleLayoutResponse(responseData, filename)
{
    if (responseData.status === 'success') {
        layouts.value[filename] = {
            title: responseData.data.title,
            desc: responseData.data.desc,
            thumbnail: responseData.data.thumbnail,
            data: responseData.data.data,
            status: 'first_load'
        };
        if (constant.cms_name === 'moodle') {
            layouts.value[filename].layout = responseData.data.layout;
        }
        openLayout(filename);
        ajaxloading.value = false;
    }
}
// Request a layout, the default layout of this type is returned if filename is empty
function requestLayout(filename = '') {
    let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=getlayout&ts="+Date.now();
    if (process.env.NODE_ENV === 'development') {
        url = "editlayout_ajax.txt?ts="+Date.now();
    }
    const formData = new FormData(); // pass data as a form
    formData.append(constant.astroid_admin_token, 1);
    if (filename !== '') {
        formData.append('name', filename);
    }
    formData.append('template', constant.tpl_template_name);
    formData.append('type', props.type);
    return axios.post(url, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });
}
async function editLayout(filename = '') {
    if (filename !== '') {
        if (isInlineLayout.value) {
            showAlert(t('ASTROID_MANAGER_SAVE_DEFAULT_FIRST', 'Save your current layout as Default before switching to another layout.'));
            return true;
        }
        if (selected_layout.value === '' && (isMain || editItem.value) && !(await askConfirm(t('ASTROID_MANAGER_SWITCH_LAYOUT_CONFIRM', 'Your current layout has not been saved. Switch to "%s" anyway?', filename), { confirmText: t('ASTROID_MANAGER_SWITCH_LAYOUT', 'Switch layout') }))) {
            return true;
        }
        // Nobody else can edit the layout while it is open here
        const lock = await checkoutLayout(props.type, filename);
        if (!lock.ok) {
            showAlert(lock.message);
            return true;
        }
        if (filename !== selected_layout.value) {
            releaseLayout(selected_layout.value);
            resetThumbnailInput();
        }
        if (typeof layouts.value[filename] !== 'undefined' && utilities.isJsonString(layouts.value[filename].data)) {
            openLayout(filename);
            return true;
        }
        ajaxloading.value = true;
        if (constant.cms_name === 'moodle') {
            const response = await api.moodleRequest('local_moon_layout',  {
                theme: constant.template_name,
                task: 'get_layout',
                filearea: props.type,
                itemid: 0,
                name: filename
            });

            response.data[0].data.data = JSON.parse(response.data[0].data.data);
            handleLayoutResponse(response.data[0].data, filename);
        } else {
            requestLayout(filename).then((response) => {
                handleLayoutResponse(response.data, filename);
            }).catch((err) => {
                console.error(err);
                notifyError(err);
            });
        }
    } else {
        releaseLayout(selected_layout.value);
        reloadLayout.value = true;
        resetValues();
        selected_layout.value = '';
        editItem.value = true;
    }
}

async function loadDefault() {
    if (isMain) {
        if (!(await askConfirm(t('ASTROID_MANAGER_RESET_LAYOUT_CONFIRM', 'This will reset your current layout to the default settings.'), { confirmText: t('ASTROID_MANAGER_RESET_LAYOUT', 'Reset layout'), danger: true }))) {
            return true;
        }
        reloadLayout.value = true;
        layout.value = default_layout.value;
        return true;
    }
    requestLayout().then((response) => {
        if (response.data.status === 'success') {
            reloadLayout.value = true;
            layout.value = response.data.data.data;
        }
    }).catch((err) => {
        console.error(err);
        notifyError(err);
    });
}

function resetThumbnailInput() {
    thumbnailFiles.value = null;
    if (thumbnailInput.value) {
        thumbnailInput.value.value = '';
    }
}

function resetImportInput() {
    importFiles.value = null;
    if (importInput.value) {
        importInput.value.value = '';
    }
}

function handleSaveResponse(responseData, action) {
    const toastBootstrap = { show: () => notify({ ...toast_msg, html: isMain }) };
    if (responseData.status === 'success') {
        toast_msg.icon = 'fa-solid fa-rocket';
        toast_msg.header = isMain ? t('ASTROID_MANAGER_LAYOUT_IS_SAVED', 'Layout %s is saved.', formInfo.title) : t('ASTROID_MANAGER_SUB_LAYOUT_IS_SAVED', 'Sub-layout %s is saved.', formInfo.title);
        toast_msg.body = isMain ? t('ASTROID_MANAGER_LAYOUT_SAVED_HINT', 'You can use it to display your website.') : t('ASTROID_MANAGER_SUBLAYOUT_SAVED_HINT', 'You can use it in your layout builder.');
        toast_msg.color = 'green';
        save_disabled.value = false;
        layouts.value[responseData.data.name] = {
            title: responseData.data.title,
            desc: responseData.data.desc,
            thumbnail: responseData.data.thumbnail,
            layout: formInfo.layout,
            data: layout.value,
            clean: layout.value,
            status: 'saved'
        };
        selected_layout.value = responseData.data.name;
        if (isMain) {
            formInfo.name = responseData.data.name;
            if (responseData.data.thumbnail !== '') {
                formInfo.thumbnail = responseData.data.thumbnail;
            }
            emit('update:layoutSaved', true);
            if (formInfo.default) {
                emit('update:modelValue', responseData.data.name);
                default_layout.value = layout.value;
            }
            Object.keys(layouts.value).forEach(key => {
                if (key !== responseData.data.name && layouts.value[key].status === 'updated') {
                    emit('update:layoutSaved', false);
                }
            });
            callAjax();
        } else if (action !== 'apply') {
            // Saved and closed: others can edit it again
            checkinLayout(props.type, formInfo.name);
            checkinLayout(props.type, responseData.data.name);
            editItem.value = false;
            resetValues();
            callAjax();
        }
        if (action !== 'apply') {
            document.getElementById(props.field.input.id+`_saveLayout_close`).click();
        }
    } else {
        toast_msg.icon = 'fa-regular fa-face-sad-tear';
        toast_msg.header = isMain ? t('ASTROID_MANAGER_LAYOUT_IS_NOT_SAVED', 'Layout %s is not saved.', formInfo.title) : t('ASTROID_MANAGER_SUB_LAYOUT_IS_NOT_SAVED', 'Sub-layout %s is not saved.', formInfo.title);
        toast_msg.body = responseData.message;
        toast_msg.color = 'red';
    }
    toastBootstrap.show();
    notifyWarning(responseData.data);
}

// The server rejects a layout without sections, so say it before asking for a title
function layoutIsEmpty() {
    try {
        const data = typeof layout.value === 'string' ? JSON.parse(layout.value) : layout.value;
        return !data || !Array.isArray(data.sections) || data.sections.length === 0;
    } catch (e) {
        return true;
    }
}
async function saveLayout(action = 'save') {
    if (constant.cms_name !== 'moodle' && layoutIsEmpty()) {
        await showAlert(t('ASTROID_MANAGER_LAYOUT_EMPTY', 'This layout has no sections yet. Add a section before saving.'));
        return true;
    }
    if (formInfo.title === '') {
        if (action === 'save_dialog') {
            await showAlert(t('ASTROID_MANAGER_LAYOUT_TITLE_REQUIRED', 'Enter a title for the layout.'));
            _formTitle.value.focus();
        } else {
            document.getElementById(props.field.input.id+`_saveLayout_opendialog`).click();
        }
        return true;
    }
    if (!isMain && formInfo.default) {
        if (!(await askConfirm(language.TPL_ASTROID_OVERRIDE_DEFAULT_LAYOUT_WARNING))) {
            return true;
        }
    }
    save_disabled.value = true;
    if (constant.cms_name === 'moodle') {
        let args = {
            theme: constant.template_name,
            task: 'save_layout',
            filearea: props.type,
            itemid: 0,
            data: layout.value,
            title: formInfo.title,
            desc: formInfo.desc,
            thumbnail_old: formInfo.thumbnail,
            name: '',
        };
        if (isMain) {
            args.layout = formInfo.layout;
        }
        if (formInfo.name !== ``) {
            args.name = formInfo.name;
        }
        try {
            const response = await api.moodleRequest('local_moon_save_layout',  args);
            if (typeof response.data[0].data.data === 'string') {
                response.data[0].data.data = JSON.parse(response.data[0].data.data);
            }
            handleSaveResponse(response.data[0].data, action);
        } finally {
            save_disabled.value = false;
        }
    } else {
        const formData = new FormData(); // pass data as a form
        let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=savelayout&ts="+Date.now();
        formData.append(constant.astroid_admin_token, 1);
        formData.append('title', formInfo.title);
        formData.append('desc', formInfo.desc);
        formData.append('data', layout.value);
        formData.append('thumbnail_old', formInfo.thumbnail);
        if (!isMain) {
            formData.append('default', formInfo.default);
        }
        if (thumbnailFiles.value !== null && thumbnailFiles.value.length) {
            formData.append('thumbnail', thumbnailFiles.value[0]);
        }
        if (formInfo.name !== ``) {
            formData.append('name', formInfo.name);
        }
        formData.append('template', constant.tpl_template_name);
        formData.append('type', props.type);

        axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }).then((response) => {
            handleSaveResponse(response.data, action);
        }).catch((err) => {
            console.error(err);
            notifyError(err);
        }).finally(() => {
            save_disabled.value = false;
        });
    }
}

function resetFormInfo(isDefault = false) {
    formInfo.title = '';
    formInfo.desc = '';
    formInfo.thumbnail = '';
    formInfo.name = '';
    formInfo.layout = 'custom';
    formInfo.default = isDefault;
    resetThumbnailInput();
    resetImportInput();
}

function resetValues() {
    selected_layout.value = '';
    layout.value = default_layout.value;
    resetFormInfo();
}
function handleDeleteLayoutResponse(responseData) {
    const toastBootstrap = { show: () => notify({ ...toast_msg, html: isMain }) };
    if (responseData.status === 'success') {
        toast_msg.icon = 'fa-solid fa-rocket';
        toast_msg.header = t('ASTROID_MANAGER_LAYOUTS_DELETED', 'Layouts deleted.');
        toast_msg.body = responseData.message;
        toast_msg.color = 'green';
        checklist.value = [];
        callAjax();
    } else {
        toast_msg.icon = 'fa-regular fa-face-sad-tear';
        toast_msg.header = t('ASTROID_MANAGER_ERROR', 'Error!');
        toast_msg.body = responseData.message;
        toast_msg.color = 'red';
    }
    toastBootstrap.show();
}
async function deleteLayout(item = null) {
    // Deleting from a row must not change which rows are ticked
    const targets = item !== null ? [item.name] : [...checklist.value];
    if (!targets.length) {
        return;
    }
    let question = language.JGLOBAL_CONFIRM_DELETE;
    if (targets.length === 1) {
        const target = items.value.find(layoutItem => layoutItem.name === targets[0]);
        if (target && target.title) {
            question = t('ASTROID_MANAGER_DELETE_LAYOUT_NAMED', 'Delete the layout “%s”?', target.title);
        }
    } else {
        question = t('ASTROID_MANAGER_DELETE_LAYOUTS_COUNT', 'Delete the %s selected layouts?', targets.length);
    }
    if (await askConfirm(question, { title: language.TPL_ASTROID_DELETE_LAYOUT, confirmText: t('ASTROID_MANAGER_DELETE', 'Delete'), danger: true })) {
        if (constant.cms_name === 'moodle') {
            const response = await api.moodleRequest('local_moon_delete_layout', {
                theme: constant.template_name,
                task: 'delete_layouts',
                filearea: props.type,
                itemid: 0,
                layouts: targets
            });
            if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false && response.data[0].data.status === 'success') {
                handleDeleteLayoutResponse(response.data[0].data);
            }
        } else {
            let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=deletelayouts&ts="+Date.now();
            const formData = new FormData(); // pass data as a form
            formData.append(constant.astroid_admin_token, 1);
            targets.forEach(element => {
                formData.append('layouts[]', element);
            });
            formData.append('template', constant.tpl_template_name);
            formData.append('type', props.type);
            axios.post(url, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }).then((response) => {
                handleDeleteLayoutResponse(response.data);
            }).catch((err) => {
                console.error(err);
                notifyError(err);
            });
        }
    }
}

function handleGetLayoutsResponse(responseData) {
    items.value = responseData.data;
    if (!isMain) {
        // Clear the refresh signal
        emit('update:modelValue', '');
        return;
    }
    if (responseData.data.length > 0) {
        if (props.modelValue === '') {
            emit('update:modelValue', responseData.data[0].name);
        } else {
            if (!isInlineLayout.value && selected_layout.value === '') {
                const found = responseData.data.find(item => item.name === props.modelValue);
                setTimeout(
                    () => {
                        if (!found) {
                            emit('update:modelValue', responseData.data[0].name);
                            selected_layout.value = responseData.data[0].name;
                        } else {
                            selected_layout.value = props.modelValue;
                        }
                    }, 500
                )
            }
        }
        if (constant.cms_name === 'moodle') {
            responseData.data.forEach(item => {
                if (typeof item.layout !== 'undefined' && item.layout !== 'custom') {
                    selectedLayouts.value.push(item.layout);
                }
            });
        }
    }
}
async function callAjax() {
    if (constant.cms_name === 'moodle') {
        const response = await api.moodleRequest('local_moon_action', {
            theme: constant.template_name,
            task: 'get_layouts',
            filearea: props.type,
            itemid: 0
        });
        if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false && response.data[0].data.status === 'success') {
            response.data[0].data.data = JSON.parse(response.data[0].data.data);
            handleGetLayoutsResponse(response.data[0].data);
        }
    } else {
        let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=getlayouts&type="+props.type+"&template="+constant.tpl_template_name+"&ts="+Date.now();
        if (process.env.NODE_ENV === 'development') {
            url = "layout_ajax.txt?ts="+Date.now();
        }
        axios.get(url)
            .then(function (response) {
                if (response.data.status === 'success') {
                    handleGetLayoutsResponse(response.data);
                }
            })
            .catch(function (error) {
                // handle error
                console.log(error);
                notifyError(error);
            });
    }
}
function markAsDefault(name = '') {
    if (name !== '') {
        emit('update:modelValue', name);
    } else if (formInfo.name !== props.modelValue) {
        emit('update:modelValue', formInfo.name);
        formInfo.default = true;
    }
}

function importLayout() {
    if (importFiles.value === null || importFiles.value.length === 0) {
        showAlert(t('ASTROID_MANAGER_IMPORT_FILE_REQUIRED', 'Select a JSON file to import.'));
        return true;
    }
    const file = importFiles.value[0];
    if (file.type !== 'application/json') {
        showAlert(t('ASTROID_MANAGER_IMPORT_FILE_INVALID', 'Select a valid JSON file to import.'));
        return true;
    }
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const data = JSON.parse(event.target.result);
            reloadLayout.value = true;
            layout.value = JSON.stringify(data.data);
            if (!isMain) {
                formInfo.title = data.title || '';
                formInfo.desc = data.desc || '';
                formInfo.thumbnail = data.thumbnail || '';
                resetThumbnailInput();
            }
            resetImportInput();
            document.getElementById(props.field.input.id+`_importLayout_close`).click();
        } catch (e) {
            showAlert(t('ASTROID_MANAGER_IMPORT_FORMAT_INVALID', 'Invalid JSON file format.'));
        }
    };
    reader.readAsText(file);
}
function cancelLayout() {
    releaseLayout(formInfo.name);
    editItem.value = false;
    resetValues();
    callAjax();
}
function exportLayout() {
    const dataStr = JSON.stringify({
        title: formInfo.title,
        desc: formInfo.desc,
        thumbnail: '',
        data: JSON.parse(layout.value)
    }, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (formInfo.name || 'layout') + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
}

function typeChange() {
    if (formInfo.layout !== 'custom') {
        formInfo.title = constant.layouts[formInfo.layout];
    }
}

function checkAllList() {
    checklist.value = checkAll.value ? [] : items.value.map(element => element.name);
}
function hideBrokenImage(event) {
    event.target.classList.add('d-none');
}
// The address of the front-end builder for a sub layout or an article layout; empty when the
// framework offers none
function builderLink(name) {
    if ((props.type !== 'layouts' && props.type !== 'article_layouts') || !constant.builder_url) {
        return '';
    }
    return constant.builder_url + '&type=' + props.type + '&template=' + encodeURIComponent(constant.tpl_template_name) + '&name=' + encodeURIComponent(name);
}
function isSystemLayout(name) {
    return constant.cms_name === `joomla` || Object.prototype.hasOwnProperty.call(constant.layouts ?? {}, name);
}
</script>
<template>
    <div>
        <div class="astroid-layout" v-if="editItem === false">
            <div v-if="items.length === 0">
                <div class="alert alert-info" role="alert">{{ language.TPL_ASTROID_NO_LAYOUT_INFO }}</div>
            </div>
            <table v-else class="table table-hover align-middle as-layout-list">
                <thead>
                <tr>
                    <th scope="col" width="1%"><input class="form-check-input" type="checkbox" :checked="checkAll" :indeterminate="checkSome" :aria-label="t('ASTROID_MANAGER_SELECT_ALL', 'Select all')" @change="checkAllList"></th>
                    <th scope="col">{{ language.JGLOBAL_TITLE }}</th>
                    <th scope="col" v-if="isMain && constant.cms_name === `moodle`">{{ language.type }}</th>
                    <th scope="col">{{ language.JGLOBAL_DESCRIPTION }}</th>
                    <th scope="col" v-if="isMain">{{ language.JDEFAULT }}</th>
                    <th scope="col" v-else width="180">{{ language.TPL_ASTROID_THUMBNAIL }}</th>
                </tr>
                </thead>
                <tbody>
                <tr v-for="(item, index) in items" :key="item.name" class="astroid-element" :class="{'table-active': checklist.includes(item.name)}">
                    <td><input class="form-check-input" type="checkbox" :value="item.name" v-model="checklist" :aria-label="t('ASTROID_MANAGER_SELECT_ITEM', 'Select %s', item.title)"></td>
                    <td>
                        <div class="d-flex">
                            <a href="#" :title="t('ASTROID_MANAGER_EDIT_LAYOUT', 'Edit layout')" class="link-body-emphasis link-offset-2 link-underline-opacity-0 link-underline-opacity-75-hover" @click.prevent="editLayout(item.name)">{{ item.title }}<span v-if="typeof layouts[item.name] !== 'undefined' && layouts[item.name].status === `updated`" class="badge text-bg-warning ms-2">{{ language.ASTROID_DRAFT }}</span></a>
                            <div class="element-toolbar d-flex align-items-center">
                                <ul class="nav">
                                    <li class="nav-item">
                                        <a class="nav-link py-0 ps-3 pe-1" href="#" :title="t('ASTROID_MANAGER_EDIT_LAYOUT', 'Edit layout')" :aria-label="t('ASTROID_MANAGER_EDIT_LAYOUT', 'Edit layout')" @click.prevent="editLayout(item.name)"><i class="fas fa-edit" aria-hidden="true"></i></a>
                                    </li>
                                    <li v-if="builderLink(item.name) !== ''" class="nav-item">
                                        <a class="nav-link py-0 px-1" data-action="front-end-builder" :href="builderLink(item.name)" :title="t('ASTROID_TEMPLATE_BUILDER', 'Front-end Builder')" :aria-label="t('ASTROID_TEMPLATE_BUILDER', 'Front-end Builder')"><i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i></a>
                                    </li>
                                    <li v-if="isMain && constant.cms_name === `moodle` && item.layout === `custom`" class="nav-item">
                                        <a class="nav-link py-0 px-1" :href="constant.root_url + `local/moon/page.php?id=` + item.name" :title="t('ASTROID_MANAGER_PAGE_URL', 'Page url')" target="_blank"><i class="fas fa-link"></i></a>
                                    </li>
                                    <li class="nav-item">
                                        <a class="nav-link py-0 pe-0 ps-1" href="#" @click.prevent="deleteLayout(item)" :title="language.TPL_ASTROID_DELETE_LAYOUT" :aria-label="language.TPL_ASTROID_DELETE_LAYOUT"><i class="fas fa-trash-alt" aria-hidden="true"></i></a>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </td>
                    <td v-if="isMain && constant.cms_name === `moodle`">{{ item.layout }}</td>
                    <td>{{ item.desc }}</td>
                    <td v-if="isMain"><a v-if="isSystemLayout(item.name)" :class="{'link-secondary':item.name !== props.modelValue, 'link-warning':item.name === props.modelValue}" href="#" @click.prevent="markAsDefault(item.name)"><i class="fa-solid fa-star"></i></a></td>
                    <td v-else><img v-if="item.thumbnail !== ``" class="img-fluid as-layout-thumbnail" :src="item.thumbnail" :alt="item.title" loading="lazy" @error="hideBrokenImage"></td>
                </tr>
                </tbody>
            </table>
            <div class="as-sublayout-bottom-toolbox sticky-bottom bg-body-tertiary px-4 py-3 border border-bottom-0 rounded-top-3 mt-5">
                <span v-if="checklist.length" class="text-body-secondary small me-auto" aria-live="polite">{{ t('ASTROID_MANAGER_SELECTED_COUNT', '%s selected', checklist.length) }}</span>
                <button type="button" @click.prevent="editLayout()" class="btn btn-sm btn-as btn-as-primary me-2"><i class="fa-solid fa-plus me-2" aria-hidden="true"></i>{{ language.TPL_ASTROID_NEW_LAYOUT }}</button>
                <button v-if="items.length" type="button" @click.prevent="deleteLayout()" class="btn btn-sm btn-as btn-outline-danger" :disabled="checklist.length === 0"><i class="fa-solid fa-trash-can me-2" aria-hidden="true"></i>{{ language.TPL_ASTROID_DELETE_LAYOUT }}</button>
            </div>
        </div>
        <div v-else class="astroid-layout px-2">
            <h6>{{ t('ASTROID_MANAGER_LAYOUTS', 'Layouts:') }}<a v-if="props.field.help !== ``" class="link-secondary" :href="props.field.help" :title="t('JHELP', 'Help')" target="_blank"><i class="fa-solid fa-circle-question fa-sm ms-1"></i></a></h6>
            <div class="layout-toolbar card card-body">
                <div class="row row-cols-auto g-2">
                    <div v-for="item in items">
                        <div class="btn-group position-relative">
                            <button type="button" class="btn btn-sm btn-as" :class="{'btn-as-outline-primary': item.name === selected_layout, 'btn-as-light': item.name !== selected_layout}" :disabled="save_disabled" @click.prevent="editLayout(item.name)"
                                    v-html="(item.name === props.modelValue ? '<i class=\'fa-solid fa-star me-2 text-warning\'></i>' + item.title : item.title)
                                    + (typeof layouts[item.name] !== `undefined` && layouts[item.name].status !== `loaded` && layouts[item.name].status !== `first_load` ?
                                        (layouts[item.name].status === `updated` ?
                                            `<span class='position-absolute top-0 start-100 translate-middle badge border border-light rounded-circle bg-warning z-1 p-1 blink'><span class='visually-hidden'>` + t('ASTROID_MANAGER_UNSAVED_LAYOUT', 'unsaved layout') + `</span></span>`
                                            : `<span class='position-absolute top-0 start-100 translate-middle badge border border-light rounded-circle bg-success z-1 p-1'><span class='visually-hidden'>` + t('ASTROID_MANAGER_SAVED_LAYOUT', 'saved layout') + `</span></span>`)
                                        : ``)"></button>
                            <button v-if="isMain && item.name !== props.modelValue" type="button" class="btn btn-sm" :class="{'btn-as-outline-primary': item.name === selected_layout, 'btn-as-light': item.name !== selected_layout}" :disabled="save_disabled" :title="t('ASTROID_MANAGER_MARK_AS_DEFAULT', 'Mark as Default')" :aria-label="t('ASTROID_MANAGER_MARK_AS_DEFAULT', 'Mark as Default') + ': ' + item.title" @click.prevent="markAsDefault(item.name)" v-html="`<i class='fa-solid fa-star fa-xs'></i>`"></button>
                            <button v-if="item.name !== props.modelValue" type="button" class="btn btn-sm" :class="{'btn-as-outline-primary': item.name === selected_layout, 'btn-as-light': item.name !== selected_layout}" :disabled="save_disabled" :title="language.TPL_ASTROID_DELETE_LAYOUT" :aria-label="language.TPL_ASTROID_DELETE_LAYOUT + ': ' + item.title" @click.prevent="deleteLayout(item)" v-html="`<i class='fa-solid fa-times'></i>`"></button>
                        </div>
                    </div>
                    <div>
                        <button v-if="isMain && (items.length === 0 || isInlineLayout)" type="button" class="btn btn-sm btn-as btn-as-primary" :disabled="save_disabled" @click.prevent="saveLayout('save')" v-html="`<i class='fa-solid fa-floppy-disk me-2'></i>Save as Default`"></button>
                        <button v-else type="button" class="btn btn-sm btn-as btn-as-primary" :disabled="save_disabled" @click.prevent="editLayout()" v-html="`<i class='fa-solid fa-plus me-2'></i>` + language.TPL_ASTROID_NEW_LAYOUT"></button>
                    </div>
                </div>
            </div>
            <div v-if="isInlineLayout && lockNote !== ''" class="alert alert-warning mt-3" role="alert" data-note="layout-locked"><i class="fa-solid fa-lock me-2" aria-hidden="true"></i>{{ lockNote }}</div>
            <div class="position-relative">
                <Layout v-model="layout" :source="isMain ? `root` : props.type" :presetUpdated="reloadLayout" :colorMode="props.colorMode" :layoutType="isMain ? formInfo.layout : ``" @update:Preset="state => (reloadLayout = state)" @update:subLayouts="emit('update:subLayouts')" :field="{
                id: props.field.id,
                input: {
                    id: props.field.input.id,
                    name: props.field.input.name,
                    value: JSON.parse(layout)
                }
            }" />
                <div v-if="isMain && ajaxloading" class="loading-frame position-absolute top-0 start-0 bottom-0 end-0 bg-body d-flex justify-content-center align-items-center flex-column" style="--bs-bg-opacity: .8;">
                    <i class="fa-solid fa-basketball fa-bounce fa-3x" style="--fa-bounce-land-scale-x: 1.2;--fa-bounce-land-scale-y: .8;--fa-bounce-rebound: 5px;"></i>
                    <div class="fa-beat-fade mt-3" style="--fa-beat-fade-opacity: 0.1; --fa-beat-fade-scale: 1.05;">{{ t('ASTROID_MANAGER_LOADING', 'Loading...') }}</div>
                </div>
            </div>
            <div class="modal fade" :id="props.field.input.id+`_saveLayout`" tabindex="-1" :aria-labelledby="props.field.input.id+`saveLayoutLabel`" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h3 class="modal-title fs-5" :id="props.field.input.id+`_saveLayoutLabel`">{{ language.TPL_ASTROID_LAYOUT_INFO }}</h3>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" :aria-label="t('JCLOSE', 'Close')" :id="props.field.input.id+`_saveLayout_close`"></button>
                        </div>
                        <div class="modal-body">
                            <div>
                                <div v-if="isMain && constant.cms_name === `moodle`" class="mb-3">
                                    <label :for="props.field.input.id+`_saveLayout_type`" class="form-label">{{ language.type }}</label>
                                    <select class="form-select" v-model="formInfo.layout" @change="typeChange()" :id="props.field.input.id+`_saveLayout_type`" :disabled="formInfo.name !== `` && formInfo.layout !== `custom`">
                                        <option v-for="(text, value) in constant.layouts" :value="value" :disabled="selectedLayouts.includes(value) && (selected_layout === `` || (typeof layouts[selected_layout] !== `undefined` && typeof layouts[selected_layout].layout !== `undefined` && layouts[selected_layout].layout !== value))">{{text}}</option>
                                    </select>
                                </div>
                                <div class="mb-3">
                                    <label :for="props.field.input.id+`_saveLayout_title`" class="form-label">{{ language.JGLOBAL_TITLE }}</label>
                                    <input type="text" v-model="formInfo.title" class="form-control" :id="props.field.input.id+`_saveLayout_title`" ref="_formTitle" :placeholder="t('ASTROID_MANAGER_TITLE', 'Title')" required>
                                </div>
                                <div class="mb-3">
                                    <label :for="props.field.input.id+`_saveLayout_desc`" class="form-label">{{ language.JGLOBAL_DESCRIPTION }}</label>
                                    <textarea class="form-control" v-model="formInfo.desc" :id="props.field.input.id+`_saveLayout_desc`" rows="3"></textarea>
                                </div>
                                <div v-if="formInfo.thumbnail !== ``" class="mb-3">
                                    <img class="img-thumbnail" :src="(constant.cms_name === `moodle` ? formInfo.thumbnail : constant.site_url + `media/templates/site/` + constant.tpl_template_name + `/images/` + props.type + `/` + formInfo.thumbnail)" :alt="formInfo.title">
                                </div>
                                <div class="mb-3">
                                    <label :for="props.field.input.id+`_saveLayout_thumbnail`" class="form-label">{{ language.TPL_ASTROID_SELECT_YOUR_THUMBNAIL }}</label>
                                    <input class="form-control" type="file" ref="thumbnailInput" @change="thumbnailFiles = $event.target.files" :id="props.field.input.id+`_saveLayout_thumbnail`">
                                </div>
                                <div class="form-check" v-if="props.type === `article_layouts` && formInfo.name !== `default`">
                                    <input class="form-check-input" type="checkbox" v-model="formInfo.default" value="" :id="props.field.input.id+`_saveLayout_default`">
                                    <label class="form-check-label" :for="props.field.input.id+`_saveLayout_default`">{{ language.TPL_ASTROID_SAVE_AS_DEFAULT }}</label>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button v-if="formInfo.name !== `` && !formInfo.default" type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" data-bs-dismiss="modal" :aria-label="t('JCLOSE', 'Close')" :disabled="save_disabled" v-html="language.JAPPLY"></button>
                            <button v-if="formInfo.name === `` || formInfo.default" type="button" class="btn btn-sm btn-as btn-as-light" data-bs-dismiss="modal" :aria-label="t('JCLOSE', 'Close')" :disabled="save_disabled">{{ language.ASTROID_BACK }}</button>
                            <button v-if="formInfo.name === `` || formInfo.default" type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="saveLayout('save_dialog')" :disabled="save_disabled" v-html="language.JSAVE"></button>
                        </div>
                    </div>
                </div>
            </div>
            <div v-if="!isInlineLayout" class="as-sublayout-bottom-toolbox sticky-bottom bg-body-tertiary px-4 py-3 border border-bottom-0 rounded-top-3 mt-5">
                <template v-if="isMain">
                    <a href="#" @click.prevent="saveLayout(formInfo.name !== `` ? 'apply' : 'new')" class="btn btn-sm btn-as btn-as-primary me-2" :title="t('ASTROID_MANAGER_SAVE_THIS_LAYOUT', 'Save this layout')" :disabled="save_disabled" v-html="`<i class='fa-solid fa-floppy-disk me-2'></i>`+language.JAPPLY"></a>
                    <a v-if="formInfo.name !== `` && formInfo.name !== props.modelValue" href="#" class="btn btn-sm btn-as btn-as-light me-2" @click.prevent="markAsDefault()" :disabled="save_disabled">{{ t('ASTROID_MANAGER_MARK_AS_DEFAULT', 'Mark as Default') }}</a>
                </template>
                <template v-else>
                    <a v-if="formInfo.name !== ``" href="#" @click.prevent="saveLayout('apply')" class="btn btn-sm btn-as btn-as-primary me-2" :disabled="save_disabled">{{ language.JAPPLY }}</a>
                    <a href="#" @click.prevent="saveLayout('save')" class="btn btn-sm btn-as btn-primary me-2" :disabled="save_disabled" v-html="language.JSAVE"></a>
                </template>
                <a v-if="formInfo.name !== ``" href="#" @click.prevent="" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`_saveLayout`" class="btn btn-sm btn-as btn-as-light me-2" :disabled="save_disabled">{{ language.TPL_ASTROID_EDIT_INFO }}</a>
                <a v-if="canLoadDefault" href="#" @click.prevent="loadDefault()" class="btn btn-sm btn-as btn-as-light me-2" :disabled="save_disabled">{{ language.TPL_ASTROID_LOAD_DEFAULT_SETTINGS }}</a>
                <div v-if="!isMain || formInfo.name !== ``" class="btn-group me-2" role="group" :aria-label="t('ASTROID_MANAGER_IMPORT_EXPORT', 'Import / Export')">
                    <button type="button" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`_importLayout`" class="btn btn-sm btn-as btn-as-light" :disabled="save_disabled"><i class="fa-solid fa-file-import me-2"></i>{{ t('ASTROID_MANAGER_IMPORT', 'Import') }}</button>
                    <button v-if="formInfo.name !== ``" type="button" @click.prevent="exportLayout()" class="btn btn-sm btn-as btn-as-light" :disabled="save_disabled"><i class="fa-solid fa-file-export me-2"></i>{{ t('ASTROID_MANAGER_EXPORT', 'Export') }}</button>
                </div>
                <a href="#" @click.prevent="cancelLayout()" class="btn btn-sm btn-as btn-as-light" :disabled="save_disabled">{{ isMain ? language.ASTROID_TEMPLATE_CLOSE : language.JCANCEL }}</a>
            </div>
            <div class="modal fade" :id="props.field.input.id+`_importLayout`" tabindex="-1" :aria-labelledby="props.field.input.id+`importLayoutLabel`" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h3 class="modal-title fs-5" :id="props.field.input.id+`_importLayoutLabel`">{{ t('ASTROID_MANAGER_IMPORT', 'Import') }}</h3>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" :aria-label="t('JCLOSE', 'Close')" :id="props.field.input.id+`_importLayout_close`"></button>
                        </div>
                        <div class="modal-body">
                            <div>
                                <div class="mb-3">
                                    <label :for="props.field.input.id+`_importLayout_file`" class="form-label">{{ t('ASTROID_MANAGER_CLICK_TO_SELECT_JSON_FILE', 'Click to select JSON file') }}</label>
                                    <input class="form-control" type="file" ref="importInput" @change="importFiles = $event.target.files" :id="props.field.input.id+`_importLayout_file`">
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-sm btn-as btn-as-light" data-bs-dismiss="modal" :aria-label="t('JCLOSE', 'Close')" :disabled="save_disabled">{{ language.ASTROID_BACK }}</button>
                            <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="importLayout('save_dialog')" :disabled="save_disabled" v-html="language.JSAVE"></button>
                        </div>
                    </div>
                </div>
            </div>
            <button :id="props.field.input.id+`_saveLayout_opendialog`" class="d-none" type="button" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`_saveLayout`">{{ t('ASTROID_MANAGER_OPEN_DIALOG', 'Open Dialog') }}</button>
        </div>
    </div>
</template>
