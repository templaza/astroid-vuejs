<script setup>
import { notifyError } from "../../services/notify.js";
import { reactive, onUpdated, inject } from 'vue';
import { showAlert } from "../../services/dialog.js";
import axios from "axios";
import { useDropzone } from "vue3-dropzone";
import { useT } from "../../services/language.js";
const t = useT();

const props = defineProps({
    media: { type: String, default: ''},
    folder: { type: String, default: ''},
    clickUpload: { type: Boolean, default: false },
});
const emit = defineEmits(['update:media']);
const state = reactive({
  files: [],
});
const constant = inject('constant', {});
const api = inject('api');
const { getRootProps, getInputProps, isDragActive, ...rest } = useDropzone({
  onDrop,
});

function onDrop(acceptFiles, rejectReasons) {
//   console.log('acceptFile: ',acceptFiles);
//   console.log('rejectReason: ',rejectReasons);
  acceptFiles.forEach(element => {
    state.files.push(element);
  });
}

function handleClickDeleteFile(index) {
  state.files.splice(index, 1);
}

const saveFiles = (files) => {
    for (let x = 0; x < files.length; x++) {
        const formData = new FormData(); // pass data as a form
        formData.append("file", files[x]);
        if (constant.cms_name === 'moodle') {
            const uploadUrl = `${constant.base_url}/webservice/upload.php`;
            axios.post(uploadUrl, formData, {
                params: { token: constant.upload_token }
            }).then (async function (uploadResponse) {
                const response = await api.moodleRequest('local_moon_upload_media', {
                    theme: constant.template_name,
                    task: 'upload',
                    filearea: props.media,
                    itemid: 0,
                    folder: props.folder,
                    fileInfo: {
                        itemid: uploadResponse.data[0].itemid,
                        filename: uploadResponse.data[0].filename
                    }
                });
                if (response.data[0].error === false) {
                    if (x === files.length - 1) {
                        emit('update:media');
                    }
                } else {
                    showAlert(response.data[0].exception.message);
                }
            }).catch(function (error) {
                // handle error
                console.log(error);
                notifyError(error);
            });
        } else {
            formData.append(constant.astroid_admin_token, 1);
            axios.post(constant.base_url+'/index.php?option=com_ajax&astroid=media&action=upload&media='+props.media+'&dir='+props.folder, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }).then((response) => {
                // The server answers a refused file with a message, not with an error status.
                if (response.data && response.data.status === 'error') {
                    showAlert(files[x].name + ': ' + (response.data.message || t('ASTROID_MANAGER_REQUEST_FAILED', 'The request failed. Check your connection and try again.')));
                }
                if (x === files.length - 1) {
                    emit('update:media');
                }
            }).catch((err) => {
                console.error(err);
                notifyError(err);
            });
        }
    }
};

onUpdated(()=>{
    if (props.clickUpload === true && state.files.length) {
        saveFiles(state.files);
    }
})
</script>

<template>
  <div v-if="state.files.length > 0" class="files mb-3">
    <div class="file-item" v-for="(file, index) in state.files" :key="index">
      <span>{{ file.name }}</span>
      <span class="delete-file" @click="handleClickDeleteFile(index)"
      >{{ t('ASTROID_MANAGER_DELETE', 'Delete') }}</span
      >
    </div>
  </div>
  <div class="dropzone" v-bind="getRootProps()">
    <div
        class="border"
        :class="{isDragActive,}"
    >
        <input v-bind="getInputProps()" />
        <div v-if="isDragActive" class="text-center py-5">
            <i class="fas fa-cloud-arrow-up fa-4x mb-3"></i>
            <div>{{ t('ASTROID_MANAGER_DROP_THE_FILES_HERE', 'Drop the files here ...') }}</div>
        </div>
        <div v-else class="text-center py-5">
            <i class="fas fa-cloud-arrow-up fa-4x mb-3"></i>
            <div>{{ t('ASTROID_MANAGER_DRAG_AND_DROP_FILES_HERE_OR_CLICK_TO_SELECT_FILE', 'Drag and drop files here, or Click to select files') }}</div>
        </div>
    </div>
  </div>
</template>