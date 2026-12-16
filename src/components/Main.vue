<script setup>
import {onBeforeMount, onBeforeUnmount, onMounted, ref, reactive, inject, onUpdated, watch} from 'vue';
import { askConfirm } from "../services/dialog.js";
import axios from "axios";
import Fields from './helpers/Fields.vue'
import { useT } from "../services/language.js";
const t = useT();
const emit = defineEmits(['update:statusSave', 'update:saveFinish', 'update:switchPage', 'update:dirty']);
const props = defineProps({
  config: { type: Object, default: null },
  pageIndex: { type: Object, default: null },
  fieldSet_tabs: { type: Object, default: null},
    saveState: { type: Boolean, default: false }
});

const $scope = ref({});
const joomlaFields = ref([]);
const astroidcontentlayouts = ref({});
const constant = inject('constant', {});
const language = inject('language', {});
const api = inject('api');
let action_link = '';
const updatePreset = ref({});
const mainLayout_saved = ref(true);
let saveWarning = {
  title: 'Layouts not saved',
  body: t('ASTROID_MANAGER_YOU_HAVE_SOME_LAYOUTS_THAT_ARE_NOT_SAVED_YET_DO', 'You have some layouts that are not saved yet. Do you want to save them now?'),
  confirmText: 'Yes, Back to Layouts',
  cancelText: 'No, Discard'
};
onBeforeMount(() => {
  props.config.astroid_content.forEach((fieldSet, idx) => {
    Object.keys(fieldSet.childs).forEach(key => {
      fieldSet.childs[key].fields.forEach(field => {
          if (field.type === 'json') {
              $scope.value[field.name] = field.value;
              updatePreset.value[field.name] = false;
          } else {
              joomlaFields.value.push(field.name);
          }
      });
    });
  });
  action_link = props.config.astroid_lib.astroid_action.replace(/\&amp\;/g, '&');
})

// Unsaved changes: the options are compared with a snapshot taken at the first user interaction,
// so anything the fields normalise while they load is not reported as a change.
const dirty = ref(false);
let baseline = null;
let nativeDirty = false;
let dirtyTimer = null;
function snapshot() {
    return JSON.stringify($scope.value);
}
function setDirty(state) {
    if (dirty.value !== state) {
        dirty.value = state;
        emit('update:dirty', state);
    }
}
function captureBaseline() {
    if (baseline === null) {
        baseline = snapshot();
    }
}
// Layouts (main, sub and article layouts) are saved to their own files with their own Save button
const unsavedLayouts = reactive({});
function hasUnsavedLayout() {
    return Object.keys(unsavedLayouts).some(name => unsavedLayouts[name] === true);
}
function setLayoutUnsaved(name, state) {
    unsavedLayouts[name] = state;
    if (state) {
        setDirty(true);
    } else {
        captureBaseline();
        checkDirty();
    }
}
function checkDirty() {
    if (baseline !== null) {
        setDirty(nativeDirty || hasUnsavedLayout() || snapshot() !== baseline);
    }
}
function resetDirty() {
    clearTimeout(dirtyTimer);
    baseline = snapshot();
    nativeDirty = false;
    setDirty(hasUnsavedLayout());
}
// Fields rendered by the CMS are not bound to $scope until the style is saved
function onNativeInput(event) {
    const target = event.target;
    if (target && typeof target.id === 'string' && target.id.indexOf('params_') === 0 && joomlaFields.value.includes(target.id.substring(7))) {
        nativeDirty = true;
        setDirty(true);
    }
}
function onBeforeUnload(event) {
    if (dirty.value) {
        event.preventDefault();
        event.returnValue = '';
    }
}
watch($scope, () => {
    if (baseline === null) {
        return;
    }
    clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(checkDirty, 250);
}, {deep: true});
onMounted(() => {
    document.addEventListener('pointerdown', captureBaseline, true);
    document.addEventListener('keydown', captureBaseline, true);
    window.addEventListener('beforeunload', onBeforeUnload);
});
onBeforeUnmount(() => {
    clearTimeout(dirtyTimer);
    document.removeEventListener('pointerdown', captureBaseline, true);
    document.removeEventListener('keydown', captureBaseline, true);
    window.removeEventListener('beforeunload', onBeforeUnload);
});

onUpdated(()=>{
    if (props.saveState === true) {
        emit('update:statusSave', false);
        if (mainLayout_saved.value !== true) {
            document.getElementById('saveWarningBtn').click();
        } else {
            saveStyle();
        }
    }
})
function backToLayouts() {
    emit('update:switchPage', (constant.cms_name === 'moodle' ? 'layout' : 'astroid_layout'), 'layout_group');
    emit('update:saveFinish', true);
}
function handleSaveResponse(responseData) {
    const toastAstroidMsg = document.getElementById('mainMessage');
    const toastBootstrap = Toast.getOrCreateInstance(toastAstroidMsg);
    toast_msg.icon = 'fa-solid fa-floppy-disk';
    if (responseData.status === 'success') {
        toast_msg.header= 'Style has been saved';
        toast_msg.body = t('ASTROID_MANAGER_STYLE_SAVED', 'Style %s has been saved', constant.template_name);
        toast_msg.color = 'darkviolet';
        resetDirty();
    } else {
        toast_msg.header= 'Style could not be saved';
        toast_msg.body = responseData.message;
        toast_msg.color = 'red';
    }
    emit('update:saveFinish', true);
    toastBootstrap.show();
}
function handleSaveError(err) {
    console.error(err);
    let message = 'The request failed. Please check your connection or login session and try again.';
    if (err && typeof err.message === 'string' && err.message !== '') {
        message += ' (' + err.message + ')';
    }
    handleSaveResponse({status: 'error', message: message});
}
function saveStyle() {
    const action_link = constant.astroid_action.replace(/\&amp\;/g, '&');
    // Fields rendered by the CMS are read from the page on every save, so a later edit is not lost
    const params = Object.assign({}, $scope.value);
    joomlaFields.value.forEach(field => {
        const el = document.getElementById('params_'+field);
        if (el) {
            if (el.type === 'checkbox') {
                params[field] = (el.checked ? 1 : 0);
            } else {
                params[field] = el.value;
            }
        } else if (typeof params[field] === 'undefined') {
            params[field] = '';
        }
    });
    if (constant.cms_name === `moodle`) {
        const save_method = 'local_moon_save';
        const args = {
            theme: constant.template_name,
            params: JSON.stringify(params),
        };
        const requests = [
            {
                index: 0,
                methodname: save_method,
                args: args
            }
        ];
        axios.post(action_link, JSON.stringify(requests), {
            params: {
                sesskey: constant.astroid_admin_token,
                info: save_method
            }
        }).then((response) => {
            handleSaveResponse(response.data[0].data);
        }).catch(handleSaveError);
    } else {
        const formData = new FormData(); // pass data as a form;
        formData.append('params', JSON.stringify(params));
        formData.append(constant.astroid_admin_token, 1);
        axios.post(action_link, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }).then((response) => {
            handleSaveResponse(response.data);
        }).catch(handleSaveError);
    }
}
function checkShow(field) {
  if (field.ngShow !== '' && field.ngShow.match(/\[\S+?\]/)) {
    const expression = field.ngShow.replace(/\[(\S+?)\]/g, "$scope.value\['$1'\]");
    try {
      return new Function('$scope', 'return ' + expression)($scope);
    } catch (error) {
      console.log(error);
      console.log('Error at: '+expression);
    }
  }
  return true;
}

// The group that lists the preset profiles does not need its own preset loader
function isPresetGroup(group) {
  return group.fields.some(field => field.input !== null && typeof field.input === 'object' && field.input.type === 'astroidpreset');
}

// Groups of a page that are shown one at a time (option-type="tab")
function pageTabs(fieldSet) {
  const tabs = [];
  Object.keys(fieldSet.childs).forEach(key => {
    const group = fieldSet.childs[key];
    if (group['option-type'] === 'tab' && typeof group.title === 'string' && group.title !== '' && hasVisibleField(group)) {
      tabs.push({ key: key, title: group.title });
    }
  });
  return tabs;
}

function checkShowGroup(group, fieldsetName, index) {
  if (group['option-type'] === 'tab') {
    if (props.fieldSet_tabs[fieldsetName] !== index) {
      return false;
    }
  }
  return hasVisibleField(group);
}

function hasVisibleField(group) {
  let hasField = false;
  if (group.fields.length) {
    group.fields.forEach(field => {
      if (typeof field.ngShow === 'string' && checkShow(field)) {
        hasField = true;
        return hasField;
      }
    });
  }
  return hasField;
}

function updateContentLayout(index, value) {
  if (typeof astroidcontentlayouts.value[index] === 'undefined') {
    astroidcontentlayouts.value[index] = {
      'astroid_content_layout' : '',
      'module_position' : '',
      'position' : 'after'
    }
  }
  Object.keys(value).forEach(key => {
    astroidcontentlayouts.value[index][key] = value[key];
  })
  let tmp = [];
  Object.keys(astroidcontentlayouts.value).forEach(key => {
    tmp.push(astroidcontentlayouts.value[key]['astroid_content_layout']+':'+astroidcontentlayouts.value[key]['module_position']+':'+astroidcontentlayouts.value[key]['position']);
  })
  $scope.value['astroidcontentlayouts'] = tmp.join(',');
}

const presets = ref([]);
const toast_msg = reactive({
  header: '',
  body:'',
  icon: '',
  color:'darkviolet'
});
function onUpdatePreset(key) {
    updatePreset.value[key] = true;
}
function loadPreset(value) {
  let tmp = '';
  if (typeof value === 'string') {
    tmp = JSON.parse(value);
  } else {
    tmp = value;
  }
  Object.keys(tmp).forEach(key => {
    $scope.value[key] = tmp[key];
      updatePreset.value[key] = true;
  })
}
function getPreset(value) {
  presets.value = value;
}
function handlePresetResponse(responseData, group) {
    const toastAstroidMsg = document.getElementById('mainMessage');
    const toastBootstrap = Toast.getOrCreateInstance(toastAstroidMsg);
    if (responseData.status === 'success') {
        let tmp = {};
        if (typeof responseData.data === 'string') {
            tmp = JSON.parse(responseData.data);
        } else {
            tmp = responseData.data;
        }
        group.fields.forEach(field => {
            if (typeof tmp[field.name] !== 'undefined') {
                $scope.value[field.name] = tmp[field.name]
                updatePreset.value[field.name] = true;
            }
        });
        toast_msg.icon = 'fa-solid fa-rocket';
        toast_msg.header = t('ASTROID_MANAGER_PRESET_APPLIED', 'Preset %s applied.', group.title);
        toast_msg.body = t('ASTROID_MANAGER_PRESET_APPLIED_HINT', 'Click Save to keep your changes.');
        toast_msg.color = 'green';
        toastBootstrap.show();
    } else {
        toast_msg.icon = 'fa-regular fa-face-sad-tear';
        toast_msg.header = t('ASTROID_MANAGER_PRESET_NOT_APPLIED', 'Preset %s was not applied.', group.title);
        toast_msg.body = responseData.message;
        toast_msg.color = 'red';
        toastBootstrap.show();
    }
}
async function selectPreset(event, group) {
    const select = event.target;
    if (select.value === '') {
        return;
    }
    const confirmed = await askConfirm(t('ASTROID_MANAGER_LOAD_PRESET_CONFIRM', 'Your current settings will be replaced by this preset. Continue?'), { title: t('ASTROID_MANAGER_LOAD_PRESET', 'Load preset'), confirmText: t('ASTROID_MANAGER_LOAD_PRESET', 'Load preset') });
    if (!confirmed) {
        select.value = '';
        return;
    }
    {
        if (constant.cms_name === `moodle`) {
            const response = await api.moodleRequest('local_moon_preset',  {
                theme: constant.template_name,
                task: 'load_preset',
                name: event.target.value
            });
            if (Array.isArray(response.data) && response.data[0] && response.data[0].error === false) {
                handlePresetResponse(response.data[0].data, group);
                event.target.value = '';
            }
        } else {
            let url = 'index.php?t='+Math.random().toString(36).substring(7);
            if (process.env.NODE_ENV === 'development') {
                url = "preset_ajax.txt?ts="+Date.now();
            }
            const formData = new FormData(); // pass data as a form
            formData.append(constant.astroid_admin_token, 1);
            formData.append('name', event.target.value);
            formData.append('astroid', 'loadpreset');
            formData.append('option', 'com_ajax');
            formData.append('template', constant.tpl_template_name);
            axios.post(url, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            }).then((response) => {
                handlePresetResponse(response.data, group);
                event.target.value = '';
            }).catch((err) => {
                console.error(err);
            });
        }
    }
}
const pro_badge = '<span class="badge text-bg-danger ms-2">PRO</span>';
</script>
<template>
  <main class="as-main order-1">
    <form method="POST" :action="action_link" id="astroid-form">
      <input type="hidden" id="astroid-admin-token" :name="constant.astroid_admin_token" value="1" />
      <div class="as-page ps-lg-2" :class="props.pageIndex[fieldSet.name]" v-for="fieldSet in props.config.astroid_content" :key="fieldSet.name" @input="onNativeInput" @change="onNativeInput">
        <ul v-if="pageTabs(fieldSet).length > 1" class="as-page-tabs nav nav-pills" :aria-label="fieldSet.label">
          <li class="nav-item" v-for="tab in pageTabs(fieldSet)" :key="tab.key">
            <button type="button" class="nav-link" :class="{'active': props.fieldSet_tabs[fieldSet.name] === tab.key}" :aria-current="props.fieldSet_tabs[fieldSet.name] === tab.key ? 'true' : null" @click="emit('update:switchPage', fieldSet.name, tab.key)">{{ tab.title }}</button>
          </li>
        </ul>
        <div :id="`astroid-page-`+index" :data-group="index" class="as-content" v-if="Object.keys(fieldSet.childs).length > 0" v-for="(group, index) in fieldSet.childs" :key="index" v-show="checkShowGroup(group, fieldSet.name, index)">
          <div class="as-group-header">
            <div class="as-group-heading">
              <h3 v-if="group.title" class="as-group-title">{{ group.title }}<a v-if="group.help" class="as-group-help" :href="group.help" :title="`Help: ` + group.title" :aria-label="`Help: ` + group.title" target="_blank" rel="noopener"><i class="fa-regular fa-circle-question" aria-hidden="true"></i></a></h3>
              <p v-if="group.description" class="as-group-description">{{ group.description }}</p>
            </div>
            <div class="as-group-preset" v-if="group.preset !== `none` && presets.length > 0 && !isPresetGroup(group)">
              <label :for="`preset_`+fieldSet.name+`_`+index" class="visually-hidden">Load the {{ group.title }} options from a preset</label>
              <select class="form-select form-select-sm" :id="`preset_`+fieldSet.name+`_`+index" :title="`Load the ` + group.title + ` options from a preset`" @change="selectPreset($event, group)">
                <option value="">{{ t('ASTROID_MANAGER_LOAD_FROM_PRESET', 'Load from preset…') }}</option>
                <option v-for="(preset, preset_idx) in presets" :key="preset_idx" :value="preset.name">{{ preset.title }}</option>
              </select>
            </div>
          </div>
          <div v-if="group.fields.length > 0" class="as-group-content">
            <div :id="`as-field-`+field.name" class="as-field" :class="(idx !== 0 && field.input.type !== 'astroidhidden' && field.input.type !== 'hidden' ? 'mt-3 pt-3 border-top': '')" v-for="(field, idx) in group.fields" :key="field.id" v-show="checkShow(field)">
              <div class="row">
                <div v-if="(field.label || field.description) && field.input.type !== `astroidheading`" class="col-sm-6 col-md-5">
                  <div v-if="(field.input.type === `astroidradio` && field.input.role !== 'switch') || (['astroidpreloaders', 'astroidmedia', 'astroidcolor', 'astroidicon', 'astroidcalendar', 'astroidgradient', 'astroidspacing', 'astroidicons', 'astroidgetpro'].includes(field.input.type))" class="form-label" v-html="(field.label + (field.input.type === `astroidgetpro` ? pro_badge : ``))"></div>
                  <label v-else :for="(typeof field.type !== 'undefined' && field.type === `json` ? field.input.id : 'params_'+field.name)" class="form-label" v-html="field.label"></label>
                  <p v-if="field.description !== ''" v-html="field.description" class="form-text"></p>
                </div>
                <div :class="{
                  'col-sm-6 col-md-7' : (field.label || field.description) && field.input.type !== `astroidheading`,
                  'col-12': !(field.label || field.description) || field.input.type === `astroidheading`
                }">
                  <div v-if="typeof field.type !== 'undefined' && field.type === `json`" class="position-relative">
                    <Fields 
                      :field="field" 
                      :scope="$scope"
                      :colorMode="0"
                      :presetUpdated="updatePreset[field.name]"
                      @update:contentlayout="updateContentLayout"
                      @update:loadPreset="loadPreset"
                      @update:getPreset="getPreset"
                      @update:presetState="state => (updatePreset[field.name] = state)"
                      @update:mainLayoutState="state => (mainLayout_saved = state)"
                      @update:layoutUnsaved="state => setLayoutUnsaved(field.name, state)"
                      />
                  </div>
                  <div v-else v-html="field.input"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
      <div v-if="constant.cms_name === `joomla` && !constant.is_pro" class="ps-lg-2">
          <div class="alert alert-primary my-4 px-4 rounded-pill text-center" role="alert" v-html="language.ASTROID_GET_PRO_ALERT"></div>
      </div>
    <nav class="nav justify-content-center mb-3 astroid-footer-links">
      <a class="nav-link d-inline-flex align-items-center" :href="constant.donate.link" :title="constant.donate.text" target="_blank"><img :src="constant.donate.image" :alt="constant.donate.text" class="me-2">{{ constant.donate.text }}</a>
        <a class="nav-link" :href="constant.jed_link" :title="t('ASTROID_MANAGER_RATE_AND_REVIEW', 'Rate and review for us')" target="_blank"><i v-if="constant.cms_name === `joomla`" class="fa-brands fa-joomla me-2"></i><span v-if="constant.cms_name === `joomla`">{{ t('ASTROID_MANAGER_ASTROID_ON_JED', 'Astroid on JED') }}</span><span v-else>{{ t('ASTROID_MANAGER_MOON_ON_MOODLE', 'Moon on Moodle') }}</span></a>
      <a class="nav-link" :href="constant.document_link" :title="t('ASTROID_MANAGER_GO_TO_DOCUMENTATION', 'Go to Documentation')" target="_blank">{{ t('ASTROID_MANAGER_DOCUMENTATION', 'Documentation') }}</a>
    </nav>
      <button type="button" id="saveWarningBtn" class="btn btn-primary d-none" data-bs-toggle="modal" data-bs-target="#saveWarning"></button>
      <div class="modal fade" id="saveWarning" data-bs-backdrop="static" data-bs-keyboard="false" tabindex="-1" aria-labelledby="saveWarningLabel" aria-hidden="true">
          <div class="modal-dialog">
              <div class="modal-content">
                  <div class="modal-header">
                      <h1 class="modal-title fs-5" id="saveWarningLabel">{{ saveWarning.title }}</h1>
                  </div>
                  <div class="modal-body" v-html="saveWarning.body"></div>
                  <div class="modal-footer">
                      <button type="button" class="btn btn-sm btn-as btn-as-primary" data-bs-dismiss="modal" @click="backToLayouts">{{ saveWarning.confirmText }}</button>
                      <button type="button" class="btn btn-sm btn-as btn-secondary" data-bs-dismiss="modal" @click="saveStyle">{{ saveWarning.cancelText }}</button>
                  </div>
              </div>
          </div>
      </div>
    <div class="toast-container position-fixed bottom-0 end-0 p-3">
      <div id="mainMessage" class="toast" role="alert" aria-live="assertive" aria-atomic="true">
        <div class="toast-header">
          <i class="me-2" :class="toast_msg.icon" :style="{ color: toast_msg.color }"></i>
          <strong class="me-auto">{{ toast_msg.header }}</strong>
          <button type="button" class="btn-close" data-bs-dismiss="toast" :aria-label="t('JCLOSE', 'Close')"></button>
        </div>
        <div class="toast-body">{{ toast_msg.body }}</div>
      </div>
    </div>
  </main>
</template>