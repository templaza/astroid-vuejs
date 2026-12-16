<script setup>
import { translate } from "./services/language.js";
import { setDialogLabels } from "./services/dialog.js";
import { setNotifyLabels } from "./services/notify.js";
import { onBeforeMount, ref, provide } from 'vue';
import Layout from "./components/helpers/Layout.vue";
import './assets/base.scss'
const props = defineProps(['config']);
const data = props.config;
const layout = ref('{"sections":[]}');
provide('constant', data.constant);
provide('language', data.language);
setDialogLabels({
    cancel: translate(data.language, 'ASTROID_MANAGER_CANCEL', 'Cancel'),
    ok: translate(data.language, 'ASTROID_MANAGER_OK', 'OK'),
    yes: translate(data.language, 'ASTROID_MANAGER_YES', 'Yes'),
    confirm: translate(data.language, 'ASTROID_MANAGER_CONFIRM_LABEL', 'Please confirm'),
    notice: translate(data.language, 'ASTROID_MANAGER_NOTICE_LABEL', 'Notice'),
});
setNotifyLabels({
    close: translate(data.language, 'ASTROID_MANAGER_CLOSE', 'Close'),
    error: translate(data.language, 'ASTROID_MANAGER_ERROR_LABEL', 'Error'),
    requestFailed: translate(data.language, 'ASTROID_MANAGER_REQUEST_FAILED', 'The request failed. Check your connection and try again.'),
});
onBeforeMount(()=>{
    layout.value = JSON.stringify(data.layout);
})
</script>
<template>
    <Layout v-model="layout" source="joomla_module" :colorMode="1" :field="{
                id: data.id,
                input: {
                    id: data.id,
                    name: data.name,
                    value: data.layout
                }
            }" />
</template>