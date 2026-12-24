<script setup>
import { notifyError } from "../../services/notify.js";
import { onMounted, onUpdated, ref, inject, reactive, computed } from 'vue';
import { askConfirm, showAlert } from "../../services/dialog.js";
import axios from "axios";
import DropZone from './DropZone.vue';
import { useT } from "../../services/language.js";
const t = useT();

const emit = defineEmits(['update:modelValue']);
const props = defineProps({
  field: { type: Object, default: null },
  modelValue: { type: String, default: '' },
});
const constant = inject('constant', {});
const language  =   inject('language', []);
const api = inject('api');

const _showMediaContent = ref([]);
const _showDirLocation  = ref([]);
const _currentFolder    = ref('');
const _imagePreview     = ref('');
const _media = typeof props.field.input.media !== `undefined` ? props.field.input.media : 'images';
onMounted(() => {
    if (props.modelValue !== '') {
        if (props.modelValue.search(/https*:\/\//i) === -1) {
            _currentFolder.value = props.modelValue.substring(0, props.modelValue.lastIndexOf('/'));
        }
        updatePreview();
    }
    const mediaContent = document.getElementById(props.field.input.id+'modal');
    if (mediaContent) {
        mediaContent.addEventListener('show.bs.modal', event => {
          callAjax();
        })
        mediaContent.addEventListener('hide.bs.modal', event => {
          _showMediaContent.value = [];
        })
    }
})

onUpdated(()=>{
    updatePreview();
})

function updatePreview() {
    if (props.modelValue.search(/https*:\/\//i) !== -1) {
        _imagePreview.value = props.modelValue;
    } else if (props.modelValue !== '') {
        _imagePreview.value = constant.cms_name === `moodle` ? props.modelValue : constant.site_url + props.field.input.mediaPath + '/'+ props.modelValue;
    }
}

const _isloading = ref(false);
function generateData(json = null) {
  if (!json) return false;
  _showDirLocation.value = json.current_folder.split('/');
  _showMediaContent.value = [];
  if (_currentFolder.value !== '') {
    _showMediaContent.value.push({
      id: 'go-back',
      icon: 'fas fa-left-long',
      name: t('ASTROID_MANAGER_GO_BACK', 'Go back'),
      type: 'back'
    })
  }
  json.folders.forEach((element,id) => {
    _showMediaContent.value.push({
      id: 'folder'+id,
      icon: 'fas fa-folder',
      name: element.name,
      path_relative: element.path_relative,
      type: 'folder'
    })
  });
  if (_media === 'images') {
    json.images.forEach((element,id) => {
      _showMediaContent.value.push({
        id: 'image'+id,
        name: element.name,
        path_relative: element.path_relative,
        path: constant.cms_name === `moodle` ? element.path_relative : constant.site_url + props.field.input.mediaPath + '/' + element.path_relative,
        type: 'image'
      })
    });
  }
  if (_media === 'videos') {
    json.videos.forEach((element,id) => {
      _showMediaContent.value.push({
        id: 'video'+id,
        name: element.name,
        path_relative: element.path_relative,
        path: constant.cms_name === `moodle` ? element.path_relative : constant.site_url + props.field.input.mediaPath + '/' + element.path_relative,
        type: 'video'
      })
    });
  }
}

async function callAjax() {
    _isloading.value = true;
    if (constant.cms_name === 'moodle') {
        const response = await api.moodleRequest('local_moon_media', {
            theme: constant.template_name,
            task: 'list',
            filearea: _media,
            itemid: 0,
            folder: _currentFolder.value
        });
        if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false && response.data[0].data.status === 'success') {
            response.data[0].data.data = JSON.parse(response.data[0].data.data);
            generateData(response.data[0].data.data);
        }
        _isloading.value = false;
    } else {
        let url = constant.base_url + '/index.php?option=com_ajax&astroid=media&action=library&asset=com_templates&ts='+Date.now();
        if (process.env.NODE_ENV === 'development') {
            url = "media_ajax.txt?ts="+Date.now();
        }
        const formData = new FormData(); // pass data as a form
        formData.append("folder", _currentFolder.value);
        formData.append(constant.astroid_admin_token, 1);
        axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }).then(function (response) {
            if (response.data.status === 'success') {
                generateData(response.data.data);
            }
            _isloading.value = false;
        }).catch(function (error) {
            // handle error
            console.log(error);
            notifyError(error);
            _isloading.value = false;
        });
    }
}

function selectMedia(item) {
  let dirLocation = _showDirLocation.value.join('/');
  if (item.type === 'image' || item.type === 'video') {
    _imagePreview.value = constant.cms_name === `moodle` ? item.path_relative : constant.site_url + props.field.input.mediaPath + '/' + item.path_relative;
    emit('update:modelValue', item.path_relative);
    document.getElementById(props.field.input.id+'close').click();
  }
  if (item.type === 'folder'){
    _currentFolder.value = item.path_relative;
    callAjax();
  }
  if (item.type === 'back') {
    let tmp = dirLocation.substring(dirLocation.indexOf('/')+1);
    if (tmp.indexOf('/') > 0) {
      _currentFolder.value = tmp.substring(0, tmp.lastIndexOf('/'));
    } else {
      _currentFolder.value = '';
    }
    callAjax();
  }
}

function clearMedia() {
  _imagePreview.value = '';
  emit('update:modelValue', '');
}

const _uploadForm = ref(false);
const _clickUpload = ref(false);
const _uploadBtnText = computed(() => _uploadForm.value ? t('ASTROID_MANAGER_CLICK_TO_UPLOAD', 'Click to Upload') : t('ASTROID_MANAGER_UPLOAD', 'Upload'));
function uploadFile() {
  if (_uploadForm.value === true) {
    _clickUpload.value = true;
  } else {
    _uploadForm.value = true;
    _clickUpload.value = false;
  }
}

function uploadReset() {
  _uploadForm.value = false;
  _clickUpload.value = false;
  callAjax();
}

const newFolderName = ref('');
const oldFolderName = reactive({
    name: '',
    type: ''
});
const newFolderInput = ref(null);
const editItem = ref('');

function initFormEdit(type, item = null) {
    editItem.value = type;
    if (item !== null) {
        oldFolderName.name = item.name;
        oldFolderName.type = item.type;
        newFolderName.value = item.name;
    } else {
        newFolderName.value = '';
    }
}
async function createFolder() {
    if (newFolderName.value.trim() === '') {
        await showAlert(t('ASTROID_MANAGER_FOLDER_NAME_REQUIRED', 'Enter a folder name.'));
        newFolderInput.value.focus();
        return false;
    }

    if (constant.cms_name === `moodle`) {
        const response = await api.moodleRequest('local_moon_media', {
            theme: constant.template_name,
            task: 'folder',
            filearea: _media,
            itemid: 0,
            folder: _currentFolder.value,
            name: newFolderName.value.trim()
        });
        if (response.data[0].error === false) {
            document.getElementById(props.field.input.id+`close_edit_item_dialog`).click();
        } else {
            showAlert(response.data[0].exception.message);
        }
    } else {
        let url = constant.site_url+`administrator/index.php?option=com_ajax&astroid=media&action=createFolder&ts=`+Date.now();
        const formData = new FormData(); // pass data as a form
        formData.append("name", newFolderName.value.trim());
        formData.append("dir", 'images/'+_currentFolder.value);

        formData.append(constant.astroid_admin_token, 1);
        axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }).then((response) => {
            document.getElementById(props.field.input.id+`close_edit_item_dialog`).click();
        }).catch((err) => {
            console.error(err);
            notifyError(err);
        });
    }
}
async function rename() {
    if (newFolderName.value.trim() === '') {
        await showAlert(t('ASTROID_MANAGER_NAME_REQUIRED', 'Enter a name.'));
        newFolderInput.value.focus();
        return false;
    }

    if (constant.cms_name === `moodle`) {
        const response = await api.moodleRequest('local_moon_media', {
            theme: constant.template_name,
            task: 'rename',
            filearea: _media,
            itemid: 0,
            folder: _currentFolder.value,
            name: oldFolderName.name,
            type: oldFolderName.type,
            new_name: newFolderName.value.trim()
        });
        if (response.data[0].error === false) {
            document.getElementById(props.field.input.id+`close_edit_item_dialog`).click();
        } else {
            showAlert(response.data[0].exception.message);
        }
    } else {
        let url = constant.site_url+`administrator/index.php?option=com_ajax&astroid=media&action=rename&ts=`+Date.now();
        const formData = new FormData(); // pass data as a form
        formData.append("name", oldFolderName.name);
        formData.append("type", oldFolderName.type);
        formData.append("new_name", newFolderName.value.trim());
        formData.append("dir", 'images/'+_currentFolder.value);
        formData.append(constant.astroid_admin_token, 1);
        axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }).then((response) => {
            document.getElementById(props.field.input.id+`close_edit_item_dialog`).click();
        }).catch((err) => {
            console.error(err);
            notifyError(err);
        });
    }
}

// Only real files and folders count; the "Go back" tile is navigation
const _isEmptyFolder = computed(() => !_isloading.value && _showMediaContent.value.filter(item => item.type !== 'back').length === 0);
function submitEditItem() {
    if (editItem.value === 'createfolder') {
        createFolder();
    } else {
        rename();
    }
}
async function remove(item) {
    const question = item.name
        ? t('ASTROID_MANAGER_DELETE_MEDIA_NAMED', '“%s” will be deleted. This cannot be undone.', item.name)
        : t('ASTROID_MANAGER_DELETE_MEDIA_CONFIRM', 'This item will be deleted. This cannot be undone.');
    if (!(await askConfirm(question, { confirmText: t('ASTROID_MANAGER_DELETE', 'Delete'), danger: true }))) {
        return false;
    }

    if (constant.cms_name === `moodle`) {
        const response = await api.moodleRequest('local_moon_media', {
            theme: constant.template_name,
            task: 'delete',
            filearea: _media,
            itemid: 0,
            folder: _currentFolder.value,
            name: item.name,
            type: item.type
        });
        if (response.data[0].error === false) {
            callAjax();
        } else {
            showAlert(response.data[0].exception.message);
        }
    } else {
        let url = constant.site_url+`administrator/index.php?option=com_ajax&astroid=media&action=remove&ts=`+Date.now();
        const formData = new FormData(); // pass data as a form
        formData.append("name", item.name);
        formData.append("type", item.type);
        formData.append("dir", 'images/'+_currentFolder.value);
        formData.append(constant.astroid_admin_token, 1);
        axios.post(url, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }).then((response) => {
            callAjax();
        }).catch((err) => {
            console.error(err);
            notifyError(err);
        });
    }
}
</script>
<template>
    <div v-if="_imagePreview !== ''" class="image-preview mb-3">
      <i v-if="_media === 'videos'" class="fa-solid fa-video fa-3x"></i>
      <img v-else :src="_imagePreview" :alt="props.field.name" />
    </div>
    <div class="input-group input-group-sm mb-3">
        <span class="input-group-text" :id="props.field.input.id+`url`">{{ t('ASTROID_MANAGER_URL_LABEL', 'Url') }}</span>
        <input type="text" class="form-control" :value="modelValue" @input="emit('update:modelValue', $event.target.value)" :aria-label="t('ASTROID_MANAGER_URL', 'URL')" :aria-describedby="props.field.input.id+`url`">
    </div>
    <div v-if="_imagePreview === ''" class="astroid-media-selector">
      <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`modal`">{{ language['TPL_ASTROID_SELECT_' + _media.toUpperCase()]  }}</button>
    </div>
    <div v-else="_imagePreview !== ''" class="astroid-media-selector btn-group" role="group">
        <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="" data-bs-toggle="modal" :data-bs-target="`#`+props.field.input.id+`modal`">{{ language['TPL_ASTROID_CHANGE_' + _media.toUpperCase()] }}</button>
        <button type="button" class="btn btn-sm btn-as btn-as-light" @click.prevent="clearMedia">{{ language.ASTROID_CLEAR }}</button>
    </div>
    <div class="modal fade" :id="props.field.input.id+`modal`" tabindex="-1">
        <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title"><i class="fas fa-folder" aria-hidden="true"></i> / {{ _showDirLocation.join(' / ') }}</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" :aria-label="t('ASTROID_MANAGER_CLOSE', 'Close')" :id="props.field.input.id+'close'"></button>
                </div>
                <div class="modal-body p-3">
                    <div v-if="!_uploadForm" class="row row-cols-2 row-cols-lg-4 row-cols-xl-5 gx-3 gy-2">
                        <div v-for="item in (_isloading ? [] : _showMediaContent)" :key="item.id" class="col p-4 text-center media-item">
                            <div class="card card-default media-icon justify-content-center align-items-center border" :class="[item.type+`-type`, {'is-current': item.path_relative !== undefined && item.type !== 'folder' && item.path_relative === modelValue}]" role="button" tabindex="0" :title="item.name" :aria-label="item.name" @click="selectMedia(item)" @keydown.enter.prevent="selectMedia(item)" @keydown.space.prevent="selectMedia(item)">
                                <i v-if="(item.type === 'folder' || item.type ==='back') && item.icon !== undefined && item.icon" :class="item.icon" class="as-system-icon fa-3x" aria-hidden="true"></i>
                                <img v-else-if="(item.type === 'image' && item.path !== undefined && item.path)" :src="item.path" class="img-fluid" :alt="item.name" loading="lazy" />
                                <i v-else-if="item.type === 'video'" class="fa-solid fa-video fa-3x" aria-hidden="true"></i>
                            </div>
                            <div v-if="item.name !== undefined && item.name">
                                <div class="form-text text-truncate" :title="item.name">{{ item.name }}</div>
                                <ul v-if="item.type !== 'back'" class="nav toolbox justify-content-center">
                                    <li class="nav-item"><a class="nav-link position-relative px-2" href="#" :title="t('ASTROID_MANAGER_RENAME', 'Rename')" @click.prevent="initFormEdit('rename', item)" :data-bs-target="`#`+props.field.input.id+`edit_item_dialog`" data-bs-toggle="modal"><i class="fa-solid fa-pencil"></i><span class="position-absolute top-100 start-50 translate-middle form-text">{{ t('ASTROID_MANAGER_RENAME', 'Rename') }}</span></a></li>
                                    <li class="nav-item"><a class="nav-link position-relative px-2" href="#" :title="t('ASTROID_MANAGER_REMOVE', 'Remove')" @click.prevent="remove(item)"><i class="fa-solid fa-trash"></i><span class="position-absolute top-100 start-50 translate-middle form-text">{{ t('ASTROID_MANAGER_DELETE', 'Delete') }}</span></a></li>
                                </ul>
                            </div>
                        </div>
                        <div v-if="_isEmptyFolder" class="media-empty text-body-secondary text-center w-100 py-4">
                            <i class="fa-regular fa-folder-open fa-2x mb-2 d-block" aria-hidden="true"></i>
                            {{ t('ASTROID_MANAGER_EMPTY_FOLDER', 'This folder is empty. Upload a file or create a folder.') }}
                        </div>
                        <div v-if="_isloading" class="loading d-flex justify-content-center flex-column w-100" style="align-items: center;">
                            <i class="fa-solid fa-basketball fa-bounce fa-3x" style="--fa-bounce-land-scale-x: 1.2;--fa-bounce-land-scale-y: .8;--fa-bounce-rebound: 5px;"></i>
                            <div class="fa-beat-fade mt-3" style="--fa-beat-fade-opacity: 0.1; --fa-beat-fade-scale: 1.05;">{{ t('ASTROID_MANAGER_LOADING', 'Loading...') }}</div>
                        </div>
                    </div>
                    <div v-else>
                      <DropZone
                        :media="_media"
                        :folder="constant.cms_name === `moodle` ? _currentFolder : `images/`+_currentFolder"
                        :click-upload="_clickUpload"
                        @update:media="uploadReset" />
                    </div>
                </div>
                <div class="modal-footer">
                    <button v-if="!_uploadForm" type="button" class="btn btn-sm btn-as btn-as-light" data-bs-dismiss="modal">{{ t('ASTROID_MANAGER_CLOSE', 'Close') }}</button>
                    <button v-else type="button" class="btn btn-sm btn-as btn-as-light" @click="uploadReset">{{ t('ASTROID_MANAGER_CANCEL', 'Cancel') }}</button>
                    <button type="button" v-if="!_uploadForm" class="btn btn-sm btn-as btn-as-light" @click.prevent="initFormEdit('createfolder')" :data-bs-target="`#`+props.field.input.id+`edit_item_dialog`" data-bs-toggle="modal">{{ t('ASTROID_MANAGER_CREATE_NEW_FOLDER', 'Create New Folder') }}</button>
                    <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary" @click="uploadFile">{{ _uploadBtnText }}</button>
                </div>
            </div>
        </div>
    </div>
    <div class="modal fade" :id="props.field.input.id+`edit_item_dialog`" aria-hidden="true" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">{{ (editItem === `createfolder` ? t('ASTROID_MANAGER_CREATE_NEW_FOLDER', 'Create New Folder') : t('ASTROID_MANAGER_RENAME', 'Rename')) }}</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" :aria-label="t('ASTROID_MANAGER_CLOSE', 'Close')"></button>
                </div>
                <div class="modal-body p-3">
                    <label :for="props.field.input.id + `folder_name`" class="form-label">{{ (editItem === `createfolder` ? t('ASTROID_MANAGER_FOLDER_NAME', 'Folder Name') : t('ASTROID_MANAGER_ENTER_NEW_NAME', 'Enter new name')) }}</label>
                    <input type="text" ref="newFolderInput" class="form-control" v-model="newFolderName" :id="props.field.input.id + `folder_name`" :placeholder="t('ASTROID_MANAGER_ENTER_ITEM_NAME', 'Enter Item name')" @keydown.enter.prevent="submitEditItem">
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-sm btn-as btn-as-light" :id="props.field.input.id+`close_edit_item_dialog`" :data-bs-target="`#`+props.field.input.id+`modal`" @click.prevent="" data-bs-toggle="modal">{{ t('ASTROID_MANAGER_CANCEL', 'Cancel') }}</button>
                    <button type="button" v-if="editItem === `createfolder`" class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="createFolder">{{ t('ASTROID_MANAGER_CREATE', 'Create') }}</button>
                    <button type="button" v-else class="btn btn-sm btn-as btn-primary btn-as-primary" @click.prevent="rename">{{ t('ASTROID_MANAGER_RENAME', 'Rename') }}</button>
                </div>
            </div>
        </div>
    </div>
    <input
        :id="props.field.input.id"
        :name="props.field.input.name"
        :value="modelValue"
        type="hidden"
    />
</template>