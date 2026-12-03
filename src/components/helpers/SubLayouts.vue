<script setup>
import axios from "axios";
import {ref, reactive, onMounted, inject, onUpdated, watch} from "vue";
import Layout from "./Layout.vue";
import * as util from "node:util";
const emit = defineEmits(['update:modelValue']);
const props = defineProps({
    modelValue: { type: String, default: '' },
    field: { type: Object, default: null },
    type: { type: String, default: 'layouts' },
    colorMode: { type: Number, default: 0 },
});
const constant  =   inject('constant', {});
const language  =   inject('language', []);
const api       =   inject('api');
const utilities =   inject('utilities');
const items     =   ref([]);
const editItem  =   ref(false);
const layout    =   ref('{"sections":[]}')
const layouts   =   ref({});
const selected_layout = ref('');
const formInfo = reactive({
    title: '',
    desc: '',
    thumbnail: '',
    name: '',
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

onMounted(() => {
    callAjax();
})

onUpdated(()=>{
    if (props.modelValue === 'update') {
        callAjax();
    }
})

watch(layout, (newText) => {
    if (selected_layout.value !== '' && newText !== layouts.value[selected_layout.value].data) {
        layouts.value[selected_layout.value].data = newText;
        layouts.value[selected_layout.value].status = 'updated';
    }
})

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
function handleLayoutResponse(responseData, filename)
{
    if (responseData.status === 'success') {
        reloadLayout.value = true;
        layout.value = responseData.data.data;
        formInfo.title = responseData.data.title;
        formInfo.desc = responseData.data.desc;
        formInfo.thumbnail = responseData.data.thumbnail;
        formInfo.name = filename;
        selected_layout.value = filename;
        layouts.value[filename] = {
            title: responseData.data.title,
            desc: responseData.data.desc,
            thumbnail: responseData.data.thumbnail,
            data: responseData.data.data,
            status: 'first_load'
        };
        ajaxloading.value = false;
        editItem.value = true;
    }
}
async function editLayout(filename = '') {
    if (filename !== '' && editItem.value && selected_layout.value === '' && !confirm('You have not saved your current layout. Do you want to switch to ' + filename + '?')) {
        return true;
    }
    resetThumbnailInput();
    if (filename !== '') {
        if (typeof layouts.value[filename] !== 'undefined' && utilities.isJsonString(layouts.value[filename].data)) {
            layout.value = layouts.value[filename].data;
            formInfo.title = layouts.value[filename].title;
            formInfo.desc = layouts.value[filename].desc;
            formInfo.thumbnail = layouts.value[filename].thumbnail;
            formInfo.name = filename;
            selected_layout.value = filename;
            reloadLayout.value = true;
            editItem.value = true;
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
            let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=getlayout&ts="+Date.now();
            if (process.env.NODE_ENV === 'development') {
                url = "editlayout_ajax.txt?ts="+Date.now();
            }
            const formData = new FormData(); // pass data as a form
            formData.append(constant.astroid_admin_token, 1);
            formData.append('name', filename);
            formData.append('template', constant.tpl_template_name);
            formData.append('type', props.type);
            axios.post(url, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }).then((response) => {
                handleLayoutResponse(response.data, filename);
            }).catch((err) => {
                console.error(err);
            });
        }
    } else {
        reloadLayout.value = true;
        resetValues();
        selected_layout.value = '';
        editItem.value = true;
    }
}

const reloadLayout = ref(false);
function loadDefault() {
    let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=getlayout&ts="+Date.now();
    if (process.env.NODE_ENV === 'development') {
        url = "editlayout_ajax.txt?ts="+Date.now();
    }
    const formData = new FormData(); // pass data as a form
    formData.append(constant.astroid_admin_token, 1);
    formData.append('template', constant.tpl_template_name);
    formData.append('type', props.type);
    axios.post(url, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    }).then((response) => {
        if (response.data.status === 'success') {
            reloadLayout.value = true;
            layout.value = response.data.data.data;
        }
    }).catch((err) => {
        console.error(err);
    });
}

function resetThumbnailInput() {
    thumbnailFiles.value = null;
    if (thumbnailInput.value) {
        thumbnailInput.value.value = '';
    }
}
function handleSaveResponse(responseData, action) {
    const toastAstroidMsg = document.getElementById(props.field.input.id+`_saveLayoutToast`);
    const toastBootstrap = Toast.getOrCreateInstance(toastAstroidMsg);
    if (responseData.status === 'success') {
        toast_msg.icon = 'fa-solid fa-rocket';
        toast_msg.header = 'Sub-Layout '+formInfo.title+' is saved.';
        toast_msg.body = 'You can use it to contribute to your layout builder.';
        toast_msg.color = 'green';
        save_disabled.value = false;
        layouts.value[responseData.data.name] = {
            title: responseData.data.title,
            desc: responseData.data.desc,
            thumbnail: responseData.data.thumbnail,
            data: layout.value,
            status: 'saved'
        };
        selected_layout.value = responseData.data.name;
        if (action !== 'apply') {
            editItem.value = false;
            resetValues();
            callAjax();
            document.getElementById(props.field.input.id+`_saveLayout_close`).click();
        }
    } else {
        toast_msg.icon = 'fa-regular fa-face-sad-tear';
        toast_msg.header = 'Sub-layout '+formInfo.title+' is not saved.';
        toast_msg.body = responseData.message;
        toast_msg.color = 'red';
    }
    toastBootstrap.show();
}
async function saveLayout(action = 'save') {
    if (formInfo.title === '') {
        if (action === 'save_dialog') {
            alert('You have to input the Title')
            _formTitle.value.focus();
        } else {
            document.getElementById(props.field.input.id+`_saveLayout_opendialog`).click();
        }
        return true;
    }
    if (formInfo.default) {
        if (!confirm(language.TPL_ASTROID_OVERRIDE_DEFAULT_LAYOUT_WARNING)) {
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
            title: formInfo.title,
            desc: formInfo.desc,
            data: layout.value,
            thumbnail_old: formInfo.thumbnail,
            name: '',
        };
        if (formInfo.name !== ``) {
            args.name = formInfo.name;
        }
        try {
            const response = await api.moodleRequest('local_moon_save_layout', args);
            handleSaveResponse(response.data[0].data, action);
        } finally {
            save_disabled.value = false;
        }
    } else {
        let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=savelayout&ts="+Date.now();
        const formData = new FormData(); // pass data as a form
        formData.append(constant.astroid_admin_token, 1);
        formData.append('title', formInfo.title);
        formData.append('desc', formInfo.desc);
        formData.append('data', layout.value);
        formData.append('thumbnail_old', formInfo.thumbnail);
        formData.append('default', formInfo.default);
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
        }).finally(() => {
            save_disabled.value = false;
        });
    }
}

function resetValues() {
    selected_layout.value = '';
    layout.value = '{"sections":[]}';
    formInfo.title = '';
    formInfo.desc = '';
    formInfo.name = '';
    formInfo.thumbnail = '';
    formInfo.default = false;
    resetThumbnailInput();
    importFiles.value = null;
    if (importInput.value) {
        importInput.value.value = '';
    }
}

function cancelLayout() {
    editItem.value = false;
    resetValues();
    callAjax();
}
function handleDeleteLayoutResponse(responseData) {
    ajaxloading.value = false;
    const toastAstroidMsg = document.getElementById(props.field.input.id+`_saveLayoutToast`);
    const toastBootstrap = Toast.getOrCreateInstance(toastAstroidMsg);
    if (responseData.status === 'success') {
        toast_msg.icon = 'fa-solid fa-rocket';
        toast_msg.header = 'Layouts deleted.';
        toast_msg.body = responseData.message;
        toast_msg.color = 'green';
        callAjax();
    } else {
        toast_msg.icon = 'fa-regular fa-face-sad-tear';
        toast_msg.header = 'Error!';
        toast_msg.body = responseData.message;
        toast_msg.color = 'red';
    }
    toastBootstrap.show();
}
async function deleteLayout(item = null) {
    if (item !== null) {
        checklist.value = [item.name];
    }
    if (confirm(language.JGLOBAL_CONFIRM_DELETE) && checklist.value.length) {
        if (constant.cms_name === 'moodle') {
            const response = await api.moodleRequest('local_moon_delete_layout', {
                theme: constant.template_name,
                task: 'delete_layouts',
                filearea: props.type,
                itemid: 0,
                layouts: checklist.value
            });
            if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false && response.data[0].data.status === 'success') {
                handleDeleteLayoutResponse(response.data[0].data);
            }
        } else {
            let url = constant.site_url+"administrator/index.php?option=com_ajax&astroid=deletelayouts&ts="+Date.now();
            const formData = new FormData(); // pass data as a form
            formData.append(constant.astroid_admin_token, 1);
            checklist.value.forEach(element => {
                formData.append('layouts[]', element);
            });
            formData.append('template', constant.tpl_template_name);
            formData.append('type', props.type);
            axios.post(url, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }).then((response) => {
                if (response.data.status === 'success') {
                    handleDeleteLayoutResponse(response.data);
                }
            }).catch((err) => {
                console.error(err);
            });
        }
    }
}

function importLayout() {
    if (importFiles.value === null || importFiles.value.length === 0) {
        alert('You have to select a JSON file to import.');
        return true;
    }
    const file = importFiles.value[0];
    if (file.type !== 'application/json') {
        alert('You have to select a valid JSON file to import.');
        return true;
    }
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const data = JSON.parse(event.target.result);
            reloadLayout.value = true;
            layout.value = JSON.stringify(data.data);
            formInfo.title = data.title || '';
            formInfo.desc = data.desc || '';
            formInfo.thumbnail = data.thumbnail || '';
            resetThumbnailInput();
            importFiles.value = null;
            if (importInput.value) {
                importInput.value.value = '';
            }
            document.getElementById(props.field.input.id+`_importLayout_close`).click();
        } catch (e) {
            alert('Invalid JSON file format.');
        }
    };
    reader.readAsText(file);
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
function handleGetLayoutsResponse(responseData) {
    items.value = responseData.data;
    emit('update:modelValue', '');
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
            });
    }
}
const _formTitle = ref(null);
const checkAll = ref(false);
function checkAllList() {
    checklist.value = [];
    if (!checkAll.value) {
        items.value.forEach(element => {
            checklist.value.push(element.name);
        });
    } 
}
</script>
<template>
    <div>
        <div class="astroid-layout" v-if="editItem === false">
            <div v-if="items.length === 0">
                <div class="alert alert-info" role="alert">{{ language.TPL_ASTROID_NO_LAYOUT_INFO }}</div>
            </div>
            <table v-else class="table table-hover">
                <thead>
                    <tr>
                        <th scope="col" width="1%"><input class="form-check-input" type="checkbox" value="" v-model="checkAll" @click="checkAllList"></th>
                        <th scope="col">{{ language.JGLOBAL_TITLE }}</th>
                        <th scope="col">{{ language.JGLOBAL_DESCRIPTION }}</th>
                        <th scope="col" width="180">{{ language.TPL_ASTROID_THUMBNAIL }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="(item, index) in items" class="astroid-element">
                        <td scope="row"><input class="form-check-input" type="checkbox" :value="item.name" v-model="checklist"></td>
                        <td>
                            <div class="d-flex">
                                <a href="#" :title="`Edit: ` + item.title" class="link-body-emphasis link-offset-2 link-underline-opacity-0 link-underline-opacity-75-hover" @click.prevent="editLayout(item.name)" v-html="(typeof layouts[item.name] !== 'undefined' && layouts[item.name].status === `updated` ? item.title + '<span class=\'badge text-bg-warning ms-2\'>'+language.ASTROID_DRAFT+'</span>' : item.title)"></a>
                                <div class="element-toolbar d-flex align-items-center">
                                    <ul class="nav">
                                        <li class="nav-item">
                                            <a class="nav-link py-0 ps-3 pe-1" href="#" title="Edit Element" @click.prevent="editLayout(item.name)"><i class="fas fa-edit"></i></a>
                                        </li>
                                        <li class="nav-item">
                                            <a class="nav-link py-0 pe-0 ps-1" href="#" @click.prevent="deleteLayout(item)" title="Remove Element"><i class="fas fa-trash-alt"></i></a>
                                        </li>
                                    </ul>
                                </div>
                            </div>
                        </td>
                        <td>{{ item.desc }}</td>
                        <td><img v-if="item.thumbnail !== ``" class="img-fluid" :src="item.thumbnail" :alt="item.title"></td>
                    </tr>
                </tbody>
            </table>
            <div class="as-sublayout-bottom-toolbox sticky-bottom bg-body-tertiary px-4 py-3 border border-bottom-0 rounded-top-3 mt-5">
                <a href="#" @click.prevent="editLayout()" class="btn btn-sm btn-as btn-as-primary me-2">{{ language.TPL_ASTROID_NEW_LAYOUT }}</a>
                <a href="#" @click.prevent="deleteLayout()" class="btn btn-sm btn-as btn-outline-danger">{{ language.TPL_ASTROID_DELETE_LAYOUT }}</a>
            </div>
        </div>
        <div v-else class="astroid-layout px-2">
            <h6>Layouts:<a v-if="props.field.help !== ``" class="link-secondary" :href="props.field.help" title="Help" target="_blank"><i class="fa-solid fa-circle-question fa-sm ms-1"></i></a></h6>
            <div class="layout-toolbar card card-body">
                <div class="row row-cols-auto g-2">
                    <div v-for="item in items">
                        <div class="btn-group position-relative">
                            <button type="button" class="btn btn-sm btn-as" :class="{'btn-as-outline-primary': item.name === selected_layout, 'btn-as-light': item.name !== selected_layout}" :disabled="save_disabled" @click.prevent="editLayout(item.name)"
                                    v-html="(item.name === props.modelValue ? '<i class=\'fa-solid fa-star me-2 text-warning\'></i>' + item.title : item.title)
                                    + (typeof layouts[item.name] !== `undefined` && layouts[item.name].status !== `loaded` && layouts[item.name].status !== `first_load` ?
                                        (layouts[item.name].status === `updated` ?
                                            `<span class='position-absolute top-0 start-100 translate-middle badge border border-light rounded-circle bg-warning z-1 p-1 blink'><span class='visually-hidden'>unsaved layout</span></span>`
                                            : `<span class='position-absolute top-0 start-100 translate-middle badge border border-light rounded-circle bg-success z-1 p-1'><span class='visually-hidden'>saved layout</span></span>`)
                                        : ``)"></button>
                            <button v-if="item.name !== props.modelValue" type="button" class="btn btn-sm" :class="{'btn-as-outline-primary': item.name === selected_layout, 'btn-as-light': item.name !== selected_layout}" :disabled="save_disabled" @click.prevent="deleteLayout(item)" v-html="`<i class='fa-solid fa-times'></i>`"></button>
                        </div>
                    </div>
                    <div>
                        <button type="button" class="btn btn-sm btn-as btn-as-primary" :disabled="save_disabled" @click.prevent="editLayout()" v-html="`<i class='fa-solid fa-plus me-2'></i>` + language.TPL_ASTROID_NEW_LAYOUT"></button>
                    </div>
                </div>
            </div>
            <div class="position-relative">
                <Layout v-model="layout" :source="props.type" :presetUpdated="reloadLayout" :colorMode="props.colorMode" @update:Preset="state => (reloadLayout = state)" :field="{
                    id: props.field.id,
                    input: {
                        id: props.field.input.id,
                        name: props.field.input.name,
                        value: JSON.parse(layout)
                    }
                }" />
            </div>
            <div class="modal fade" :id="props.field.input.id+`_saveLayout`" tabindex="-1" :aria-labelledby="props.field.input.id+`saveLayoutLabel`" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h3 class="modal-title fs-5" :id="props.field.input.id+`_saveLayoutLabel`">{{ language.TPL_ASTROID_LAYOUT_INFO }}</h3>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" :id="props.field.input.id+`_saveLayout_close`"></button>
                        </div>
                        <div class="modal-body">
                            <div>
                                <div class="mb-3">
                                    <label :for="props.field.input.id+`_saveLayout_title`" class="form-label">{{ language.JGLOBAL_TITLE }}</label>
                                    <input type="text" v-model="formInfo.title" class="form-control" :id="props.field.input.id+`_saveLayout_title`" ref="_formTitle" placeholder="Title" required>
                                </div>
                                <div class="mb-3">
                                    <label :for="props.field.input.id+`_saveLayout_desc`" class="form-label">{{ language.JGLOBAL_DESCRIPTION }}</label>
                                    <textarea class="form-control" v-model="formInfo.desc" :id="props.field.input.id+`_saveLayout_desc`" rows="3"></textarea>
                                </div>
                                <div v-if="formInfo.thumbnail !== ``" class="mb-3">
                                    <img class="img-thumbnail" :src="constant.site_url + `/media/templates/site/` + constant.tpl_template_name + `/images/layouts/` + formInfo.thumbnail" :alt="formInfo.title">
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
                            <button v-if="formInfo.name !== `` && !formInfo.default" type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" data-bs-dismiss="modal" aria-label="Close" :disabled="save_disabled" v-html="language.JAPPLY"></button>
                            <button v-if="formInfo.name === `` || formInfo.default" type="button" class="btn btn-sm btn-as btn-as-light" data-bs-dismiss="modal" aria-label="Close" :disabled="save_disabled">{{ language.ASTROID_BACK }}</button>
                            <button v-if="formInfo.name === `` || formInfo.default" type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="saveLayout('save_dialog')" :disabled="save_disabled" v-html="language.JSAVE"></button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="as-sublayout-bottom-toolbox sticky-bottom bg-body-tertiary px-4 py-3 border border-bottom-0 rounded-top-3 mt-5">
                <button :id="props.field.input.id+`_saveLayout_opendialog`" class="d-none" type="button" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`_saveLayout`">Open Dialog</button>
                <a v-if="formInfo.name !== ``" href="#" @click.prevent="saveLayout('apply')" class="btn btn-sm btn-as btn-as-primary me-2" :disabled="save_disabled">{{ language.JAPPLY }}</a>
                <a href="#" @click.prevent="saveLayout('save')" class="btn btn-sm btn-as btn-primary me-2" :disabled="save_disabled" v-html="language.JSAVE"></a>
                <a v-if="formInfo.name !== ``" href="#" @click.prevent="" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`_saveLayout`" class="btn btn-sm btn-as btn-as-light me-2" :disabled="save_disabled">{{ language.TPL_ASTROID_EDIT_INFO }}</a>
                <a v-if="props.type === `article_layouts` && formInfo.name !== `default`" href="#" @click.prevent="loadDefault()" class="btn btn-sm btn-as btn-as-light me-2" :disabled="save_disabled">{{ language.TPL_ASTROID_LOAD_DEFAULT_SETTINGS }}</a>
                <div class="btn-group me-2" role="group" aria-label="Import / Export">
                    <button type="button" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`_importLayout`" class="btn btn-sm btn-as btn-as-light" :disabled="save_disabled"><i class="fa-solid fa-file-import me-2"></i>Import</button>
                    <button v-if="formInfo.name !== ``" type="button" @click.prevent="exportLayout()" class="btn btn-sm btn-as btn-as-light" :disabled="save_disabled"><i class="fa-solid fa-file-export me-2"></i>Export</button>
                </div>
                <a href="#" @click.prevent="cancelLayout()" class="btn btn-sm btn-as btn-as-light" :disabled="save_disabled">{{ language.JCANCEL }}</a>
            </div>
            <div class="modal fade" :id="props.field.input.id+`_importLayout`" tabindex="-1" :aria-labelledby="props.field.input.id+`importLayoutLabel`" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h3 class="modal-title fs-5" :id="props.field.input.id+`_importLayoutLabel`">Import</h3>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" :id="props.field.input.id+`_importLayout_close`"></button>
                        </div>
                        <div class="modal-body">
                            <div>
                                <div class="mb-3">
                                    <label :for="props.field.input.id+`_importLayout_file`" class="form-label">Click to select JSON file</label>
                                    <input class="form-control" type="file" ref="importInput" @change="importFiles = $event.target.files" :id="props.field.input.id+`_importLayout_file`">
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-sm btn-as btn-as-light" data-bs-dismiss="modal" aria-label="Close" :disabled="save_disabled">{{ language.ASTROID_BACK }}</button>
                            <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="importLayout('save_dialog')" :disabled="save_disabled" v-html="language.JSAVE"></button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div class="toast-container position-fixed bottom-0 end-0 p-3">
            <div :id="props.field.input.id+`_saveLayoutToast`" class="toast" role="alert" aria-live="assertive" aria-atomic="true">
                <div class="toast-header">
                    <i class="me-2" :class="toast_msg.icon" :style="{color: toast_msg.color}"></i>
                    <strong class="me-auto">{{ toast_msg.header }}</strong>
                    <small>1 second ago</small>
                    <button type="button" class="btn-close" data-bs-dismiss="toast" aria-label="Close"></button>
                </div>
                <div class="toast-body">
                    {{ toast_msg.body }}
                </div>
            </div>
        </div>
    </div>
</template>