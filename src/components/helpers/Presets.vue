<script setup>
import axios from "axios";
import { askConfirm, showAlert } from "../../services/dialog.js";
import { onBeforeMount, ref, reactive, onMounted, onUnmounted, inject, nextTick } from 'vue';
import { useT } from "../../services/language.js";
const t = useT();

const emit = defineEmits(['update:loadPreset', 'update:getPreset']);
const props = defineProps({
    field: { type: Object, default: null },
    scope: { type: Object, default: null }
});
const constant = inject('constant', {});
const api = inject('api');
const toast_msg = reactive({
    header: '',
    body:'',
    icon: '',
    color:'darkviolet'
});
const list = ref([]);
const key_bg = ['#ffcdd2','#e1bee7','#bbdefb','#b2dfdb','#ffcc80'];
// A preset keeps the same placeholder colour between renders
function presetColor(preset) {
    const text = String(preset.name || preset.title || '');
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
        hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    }
    return key_bg[hash % key_bg.length];
}
function hideBrokenImage(preset) {
    preset.thumbnail = '';
}
onBeforeMount(async () => {
    if (constant.cms_name === `moodle`) {
        const response = await api.moodleRequest('local_moon_preset',  {
            theme: constant.template_name,
            task: 'get_presets'
        });
        if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false) {
            const responseData = response.data[0].data;
            if (responseData.status === 'success') {
                list.value = JSON.parse(responseData.data);
                emit('update:getPreset', JSON.parse(responseData.data));
            }
        }
    }
    else {
        list.value = props.field.input.value;
        emit('update:getPreset', props.field.input.value);
    }
})

const modalType = ref('');
let presetModalHiddenHandler = null;

onMounted(()=>{
    const presetModal = document.getElementById('addPresetModal');
    presetModalHiddenHandler = () => {
        modalType.value = '';
    };
    presetModal?.addEventListener('hidden.bs.modal', presetModalHiddenHandler);
});

onUnmounted(() => {
    const presetModal = document.getElementById('addPresetModal');
    if (presetModal && presetModalHiddenHandler) {
        presetModal.removeEventListener('hidden.bs.modal', presetModalHiddenHandler);
    }
});

function showToast(icon, header, body, color = 'green') {
    const toastAstroidMsg = document.getElementById('loadPreset');
    if (!toastAstroidMsg) return;
    const toastBootstrap = Toast.getOrCreateInstance(toastAstroidMsg);
    toast_msg.icon = icon;
    toast_msg.header = header;
    toast_msg.body = body;
    toast_msg.color = color;
    toastBootstrap.show();
}

function handleLoadPresetResponse(responseData, preset) {
    if (responseData.status === 'success') {
        emit('update:loadPreset', responseData.data);
        showToast(
            'fa-solid fa-rocket',
            t('ASTROID_MANAGER_PRESET_APPLIED', 'Preset %s applied.', preset.title),
            t('ASTROID_MANAGER_PRESET_APPLIED_HINT', 'Click Save to keep your changes.'),
            'green'
        );
    } else {
        showToast(
            'fa-regular fa-face-sad-tear',
            t('ASTROID_MANAGER_PRESET_NOT_APPLIED', 'Preset %s was not applied.', preset.title),
            responseData.message,
            'red'
        );
    }
}

async function loadPreset(preset) {
    if (!(await askConfirm(t('ASTROID_MANAGER_LOAD_PRESET_CONFIRM', 'Your current settings will be replaced by this preset. Continue?'), { title: t('ASTROID_MANAGER_LOAD_PRESET', 'Load preset'), confirmText: t('ASTROID_MANAGER_LOAD_PRESET', 'Load preset') }))) {
        return;
    }

    try {
        if (constant.cms_name === `moodle`) {
            const response = await api.moodleRequest('local_moon_preset',  {
                theme: constant.template_name,
                task: 'load_preset',
                name: preset.name
            });
            if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false) {
                handleLoadPresetResponse(response.data[0].data, preset);
            }
            return;
        }

        let url = 'index.php?t='+Math.random().toString(36).substring(7);
        if (process.env.NODE_ENV === 'development') {
            url = "preset_ajax.txt?ts="+Date.now();
        }

        const formData = new FormData(); // pass data as a form
        formData.append(constant.astroid_admin_token, 1);
        formData.append('name', preset.name);
        formData.append('astroid', 'loadpreset');
        formData.append('option', 'com_ajax');
        formData.append('template', constant.tpl_template_name);

        const response = await axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
        handleLoadPresetResponse(response.data, preset);
    } catch (error) {
        console.error(error);
        showToast(
            'fa-regular fa-face-sad-tear',
            t('ASTROID_MANAGER_PRESET_NOT_APPLIED', 'Preset %s was not applied.', preset.title),
            t('ASTROID_MANAGER_PRESET_LOAD_ERROR', 'An unexpected error occurred while loading the preset.'),
            'red'
        );
    }
}

function handleDeletePresetResponse(responseData, preset) {
    if (responseData.status === 'success') {
        showToast(
            'fa-solid fa-trash',
            t('ASTROID_MANAGER_PRESET_DELETED', 'Preset %s deleted.', preset.title),
            t('ASTROID_MANAGER_PRESET_REMOVED_HINT', 'The preset %s has been removed. This cannot be undone.', preset.title),
            'red'
        );
    } else {
        showToast(
            'fa-regular fa-face-sad-tear',
            t('ASTROID_MANAGER_PRESET_WAS_NOT_DELETED', 'Preset %s was not deleted.', preset.title),
            responseData.message,
            'red'
        );
    }
}

function removeFromList(preset) {
    const position = list.value.indexOf(preset);
    if (position !== -1) {
        list.value.splice(position, 1);
    }
}

async function deletePreset(index) {
    const preset = list.value[index];
    if (!preset) {
        return;
    }
    const question = preset.title
        ? t('ASTROID_MANAGER_DELETE_PRESET_NAMED', 'Delete the preset “%s”?', preset.title)
        : t('ASTROID_MANAGER_DELETE_PRESET_CONFIRM', 'Delete this preset?');
    if (await askConfirm(question, { confirmText: t('ASTROID_MANAGER_DELETE', 'Delete'), danger: true })) {
        try  {
            if (constant.cms_name === 'moodle') {
                const response = await api.moodleRequest('local_moon_preset',  {
                    theme: constant.template_name,
                    task: 'delete_preset',
                    name: preset.name
                });
                if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false) {
                    handleDeletePresetResponse(response.data[0].data, preset);
                    if (response.data[0].data.status === 'success') {
                        removeFromList(preset);
                    }
                }
                return;
            }

            let url = 'index.php?t='+Math.random().toString(36).substring(7);
            if (process.env.NODE_ENV === 'development') {
                url = "preset_ajax.txt?ts="+Date.now();
            }
            const formData = new FormData(); // pass data as a form
            formData.append(constant.astroid_admin_token, 1);
            formData.append('name', preset.name);
            formData.append('astroid', 'removepreset');
            formData.append('option', 'com_ajax');
            formData.append('template', constant.tpl_template_name);
            const response = await axios.post(url, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });
            handleDeletePresetResponse(response.data, preset);
            if (response.data.status === 'success') {
                removeFromList(preset);
            }
        } catch (error) {
            console.error(error);
            showToast(
                'fa-regular fa-face-sad-tear',
                t('ASTROID_MANAGER_PRESET_WAS_NOT_DELETED', 'Preset %s was not deleted.', preset.title),
                t('ASTROID_MANAGER_PRESET_DELETE_ERROR', 'An unexpected error occurred while deleting the preset.'),
                'red'
            );
        }
    }
}

function showModal() {
    const myModal = new Modal('#addPresetModal');
    myModal.show();
}

// Save Preset
const presetTitle = ref(null);
const save_disabled = ref(false);
const formInfo = reactive({
    title: '',
    description: ''
});
function focusTitle() {
    nextTick(() => presetTitle.value?.focus());
}
function initSavePreset() {
    modalType.value = 'save';
    formInfo.title = '';
    formInfo.description = '';
    focusTitle();
}

function handleSavePresetResponse(responseData, preset) {
    if (responseData.status === 'success') {
        showToast(
            'fa-solid fa-floppy-disk',
            t('ASTROID_MANAGER_PRESET_SAVED', 'Preset %s saved.', preset.title),
            t('ASTROID_MANAGER_PRESET_SAVED_HINT', 'The preset %s has been saved.', preset.title),
            'green'
        );
        list.value.push({
            title: preset.title,
            desc: preset.description,
            keyword: preset.title.charAt(0),
            thumbnail: '',
            demo: '',
            name: responseData.data
        })
    } else {
        showToast(
            'fa-regular fa-face-sad-tear',
            t('ASTROID_MANAGER_PRESET_WAS_NOT_SAVED', 'Preset %s was not saved.', preset.title),
            responseData.message,
            'red'
        );
    }
    save_disabled.value = false;
    document.getElementById('closePresetModal').click();
}
async function savePreset() {
    if (!formInfo.title) {
        await showAlert(t('ASTROID_MANAGER_PRESET_TITLE_REQUIRED', 'Enter a title for the preset.'));
        presetTitle.value.focus();
        return false;
    }
    const action_link = constant.astroid_action.replace(/\&amp\;/g, '&');
    save_disabled.value = true;
    // const formData = new FormData(document.getElementById('astroid-form')); // pass data as a form;
    try {
        if (constant.cms_name === `moodle`) {
            const save_method = 'local_moon_save';
            const args = {
                theme: constant.template_name,
                params: JSON.stringify(props.scope),
                astroid_preset_name: formInfo.title,
                astroid_preset_desc: formInfo.description,
                astroid_preset: 1
            };
            const requests = [
                {
                    index: 0,
                    methodname: save_method,
                    args: args
                }
            ];
            const response = await axios.post(action_link, JSON.stringify(requests), {
                params: {
                    sesskey: constant.astroid_admin_token,
                    info: save_method
                }
            });
            handleSavePresetResponse(response.data[0].data, formInfo);
        } else {
            const formData = new FormData(); // pass data as a form;
            formData.append('astroid-preset', 1);
            formData.append('astroid-preset-name', formInfo.title);
            formData.append('astroid-preset-desc', formInfo.description);
            formData.append('params', JSON.stringify(props.scope));
            formData.append(constant.astroid_admin_token, 1);
            const response = await axios.post(action_link, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });
            handleSavePresetResponse(response.data, formInfo);
        }
    } catch (error) {
        console.error(error);
        showToast(
            'fa-regular fa-face-sad-tear',
            t('ASTROID_MANAGER_PRESET_WAS_NOT_SAVED', 'Preset %s was not saved.', formInfo.title),
            t('ASTROID_MANAGER_PRESET_SAVE_ERROR', 'An unexpected error occurred while saving the preset.'),
            'red'
        );
        save_disabled.value = false;
    }
}

// Import preset
const files = ref(null);
function initImportPreset() {
    modalType.value = 'import';
    formInfo.title = '';
    formInfo.description = '';
    files.value = null;
    focusTitle();
}
function onFileChange(e) {
    files.value = e.target.files || e.dataTransfer.files;
}
function handleImportPresetResponse(responseData, preset) {
    if (responseData.status === 'success') {
        showToast(
            'fa-solid fa-upload',
            t('ASTROID_MANAGER_PRESET_UPLOADED', 'Preset %s uploaded.', preset.title),
            t('ASTROID_MANAGER_PRESET_CREATED_HINT', 'Preset %s has been created. Click Load Preset to load your settings.', preset.title),
            'green'
        );
        list.value.push({
            title: formInfo.title,
            desc: formInfo.description,
            keyword: formInfo.title.charAt(0),
            thumbnail: '',
            demo: '',
            name: responseData.data
        })
    } else {
        showToast(
            'fa-regular fa-face-sad-tear',
            t('ASTROID_MANAGER_PRESET_WAS_NOT_UPLOADED', 'Preset %s was not uploaded.', preset.title),
            responseData.message,
            'red'
        );
    }
}
async function uploadPreset() {
    if (files.value === null || !files.value.length) {
        showAlert(t('ASTROID_MANAGER_UPLOAD_FILE_REQUIRED', 'Select a JSON file to upload.'));
        return false;
    }
    if (!formInfo.title) {
        await showAlert(t('ASTROID_MANAGER_PRESET_TITLE_REQUIRED', 'Enter a title for the preset.'));
        presetTitle.value.focus();
        return false;
    }
    const formData = new FormData(); // pass data as a form;
    if (constant.cms_name === 'moodle') {
        const uploadFormData = new FormData();
        uploadFormData.append('file', files.value[0]);

        const uploadUrl = `${constant.base_url}/webservice/upload.php`;
        axios.post(uploadUrl, uploadFormData, {
            params: { token: constant.upload_token }
        }).then (async function (uploadResponse) {
            const response = await api.moodleRequest('local_moon_import_preset',  {
                theme: constant.template_name,
                task: 'import_preset',
                title: formInfo.title,
                desc: formInfo.description,
                filename: uploadResponse.data[0].filename,
                itemid: uploadResponse.data[0].itemid
            });
            if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false) {
                handleImportPresetResponse(response.data[0].data, formInfo);
            }
        }).catch(function (error) {
            // handle error
            console.log(error);
        });

    } else {
        let url = 'index.php?t='+Math.random().toString(36).substring(7);
        formData.append(constant.astroid_admin_token, 1);
        formData.append('astroid', 'importpreset');
        formData.append('option', 'com_ajax');
        formData.append('template', constant.tpl_template_name);
        formData.append('title', formInfo.title);
        formData.append('desc', formInfo.description);
        formData.append('file', files.value[0]);
        const response = await axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
        handleImportPresetResponse(response.data, formInfo);
    }
    document.getElementById('closePresetModal').click();
}

const download = async (url, filename) => {
    const data = await fetch(url);
    const blob = await data.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', objectUrl);
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

async function exportPreset(preset) {
    if (constant.cms_name === `moodle`) {
        const response = await api.moodleRequest('local_moon_preset', {
            theme: constant.template_name,
            task: 'export_preset',
            name: preset.name
        });
        if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false && response.data[0].data.status === 'success') {
            await download(response.data[0].data.data, preset.name + '.json');
        }
    } else {
        let url = 'index.php?t='+Math.random().toString(36).substring(7);
        const toastAstroidMsg = document.getElementById('loadPreset');
        const toastBootstrap = Toast.getOrCreateInstance(toastAstroidMsg);
        const formData = new FormData(); // pass data as a form;
        formData.append(constant.astroid_admin_token, 1);
        formData.append('astroid', 'exportpreset');
        formData.append('option', 'com_ajax');
        formData.append('template', constant.tpl_template_name);
        formData.append('name', preset.name);
        axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        })
            .then((response) => {
                toast_msg.icon = 'fa-solid fa-upload';
                if (response.data.status === 'success') {
                    toast_msg.header = t('ASTROID_MANAGER_PRESET_EXPORTED', 'Preset exported');
                    toast_msg.body = t('ASTROID_MANAGER_PRESET_HAS_BEEN_EXPORTED', 'Preset %s has been exported.', preset.name);
                    toast_msg.color = 'green';
                    download(constant.root_url+'tmp/'+response.data.data, preset.name+'.zip');
                } else {
                    toast_msg.header = t('ASTROID_MANAGER_CANNOT_EXPORT_PRESET', 'The preset could not be exported');
                    toast_msg.body = response.data.message;
                    toast_msg.color = 'red';
                }
                toastBootstrap.show();
                document.getElementById('closePresetModal').click();
            })
            .catch((err) => {
                console.error(err);
            });
    }
}
</script>
<template>
    <div class="row row-cols-lg-3 row-cols-2 g-3 g-lg-4">
        <div v-for="(preset, index) in list" :key="preset.name">
            <div class="preset-item card card-default position-relative h-100">
                <img v-if="preset.thumbnail !== ''" :src="preset.thumbnail" :alt="preset.title" class="card-img-top" loading="lazy" @error="hideBrokenImage(preset)">
                <div v-else class="preset-keyword d-flex justify-content-center align-items-center card-img-top" :style="{'background-color' : presetColor(preset)}" aria-hidden="true">
                    {{ preset.keyword }}
                </div>
                <div class="card-body d-flex flex-column">
                    <h5>{{ preset.title }}</h5>
                    <p v-if="preset.desc !==''">{{ preset.desc }}</p>
                    <div class="mt-auto">
                        <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="loadPreset(preset)">{{ t('ASTROID_MANAGER_LOAD_PRESET_BUTTON', 'Load Preset') }}</button>
                        <a v-if="preset.demo" class="btn btn-sm btn-as btn-as-light ms-2" :href="preset.demo" target="_blank" rel="noopener">{{ t('ASTROID_MANAGER_DEMO', 'Demo') }}</a>
                    </div>
                    <div class="preset-toolbar">
                        <button type="button" class="preset-action preset-action-export" @click.prevent="exportPreset(preset)" :title="t('ASTROID_MANAGER_EXPORT', 'Export')" :aria-label="t('ASTROID_MANAGER_EXPORT', 'Export') + ' ' + preset.title">
                            <i class="fa-solid fa-download" aria-hidden="true"></i>
                        </button>
                        <button type="button" class="preset-action preset-action-delete" @click.prevent="deletePreset(index)" :title="t('ASTROID_MANAGER_DELETE', 'Delete')" :aria-label="t('ASTROID_MANAGER_DELETE', 'Delete') + ' ' + preset.title">
                            <i class="fa-solid fa-trash" aria-hidden="true"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <div>
            <button type="button" class="add-preset card card-default card-body h-100 w-100 d-flex justify-content-center align-items-center" @click.prevent="showModal">
                <i class="fa-solid fa-plus fa-3x" aria-hidden="true"></i>
                <span class="mt-2">{{ t('ASTROID_MANAGER_SAVE_IMPORT', 'Save / Import') }}</span>
            </button>
        </div>
    </div>
    <div class="modal fade" id="addPresetModal" tabindex="-1" aria-labelledby="addPresetModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h1 class="modal-title fs-5" id="addPresetModalLabel">{{ t('ASTROID_MANAGER_SAVE_IMPORT_PRESET', 'Save/Import Preset') }}</h1>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" :aria-label="t('ASTROID_MANAGER_CLOSE', 'Close')" id="closePresetModal"></button>
                </div>
                <div class="modal-body">
                    <div v-if="!modalType" class="row row-cols-2 g-3">
                        <div>
                            <button type="button" class="add-preset-cta card card-default card-body w-100 d-flex justify-content-center align-items-center" @click.prevent="initSavePreset">
                                <i class="fa-solid fa-floppy-disk fa-2x" aria-hidden="true"></i>
                                <span class="mt-2 form-text">{{ t('ASTROID_MANAGER_SAVE_PRESET', 'Save Preset') }}</span>
                            </button>
                        </div>
                        <div>
                            <button type="button" class="add-preset-cta card card-default card-body w-100 d-flex justify-content-center align-items-center" @click.prevent="initImportPreset">
                                <i class="fa-solid fa-upload fa-2x" aria-hidden="true"></i>
                                <span class="mt-2 form-text">{{ t('ASTROID_MANAGER_IMPORT_PRESET', 'Import Preset') }}</span>
                            </button>
                        </div>
                    </div>
                    <div v-else>
                        <div class="mb-3">
                            <label for="preset-title" class="form-label">{{ t('ASTROID_MANAGER_TITLE', 'Title') }}</label>
                            <input type="text" class="form-control" id="preset-title" v-model="formInfo.title" :placeholder="t('ASTROID_MANAGER_YOUR_PRESET_NAME', 'Your preset name')" ref="presetTitle" required @keydown.enter.prevent="modalType === `save` ? savePreset() : uploadPreset()">
                        </div>
                        <div class="mb-3">
                            <label for="preset-description" class="form-label">{{ t('ASTROID_MANAGER_DESCRIPTION', 'Description') }}</label>
                            <textarea class="form-control" id="preset-description" v-model="formInfo.description" :placeholder="t('ASTROID_MANAGER_DESCRIBE_ABOUT_YOUR_PRESET', 'Describe about your preset')"></textarea>
                        </div>
                        <div v-if="modalType === `import`" class="mb-3">
                            <label for="presetFile" class="form-label">{{ t('ASTROID_MANAGER_SELECT_YOUR_PRESET_FILE', 'Select your preset file') }}</label>
                            <input class="form-control" type="file" @change="onFileChange" id="presetFile">
                        </div>
                    </div>
                </div>
                <div class="modal-footer" v-if="modalType === `save`">
                    <button type="button" class="btn btn-sm btn-as btn-as-light" @click.prevent="modalType = ``" :disabled="save_disabled">{{ t('ASTROID_MANAGER_BACK', 'Back') }}</button>
                    <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="savePreset" :disabled="save_disabled">{{ t('ASTROID_MANAGER_SAVE_SETTINGS', 'Save Settings') }}</button>
                </div>
                <div class="modal-footer" v-else-if="modalType === `import`">
                    <button type="button" class="btn btn-sm btn-as btn-as-light" @click.prevent="modalType = ``">{{ t('ASTROID_MANAGER_BACK', 'Back') }}</button>
                    <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="uploadPreset">{{ t('ASTROID_MANAGER_SUBMIT', 'Submit') }}</button>
                </div>
            </div>
        </div>
    </div>
    <div class="toast-container position-fixed bottom-0 end-0 p-3">
        <div id="loadPreset" class="toast" role="alert" aria-live="assertive" aria-atomic="true">
            <div class="toast-header">
                <i class="me-2" :class="toast_msg.icon" :style="{color: toast_msg.color}"></i>
                <strong class="me-auto">{{ toast_msg.header }}</strong>
                <button type="button" class="btn-close" data-bs-dismiss="toast" :aria-label="t('ASTROID_MANAGER_CLOSE', 'Close')"></button>
            </div>
            <div class="toast-body">
                {{ toast_msg.body }}
            </div>
        </div>
    </div>
</template>