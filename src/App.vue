<script setup>
import { translate } from "./services/language.js";
import { setDialogLabels } from "./services/dialog.js";
import { setNotifyLabels } from "./services/notify.js";
import Heading from "@/components/Heading.vue";
import {nextTick, onBeforeMount, onBeforeUnmount, onMounted, provide, ref} from "vue";
import { createApi } from './services/api';
import { getPromotion } from "./services/promotion";
import { Utilities } from "./services/utilities";
import 'bootstrap/scss/bootstrap.scss'
import './assets/base.scss'
import Sidebar from "@/components/Sidebar.vue";
import Main from "@/components/Main.vue";
const props = defineProps(['config']);
const astroid_config = props.config;
const api = createApi(astroid_config.astroid_lib);
const theme = ref('light');
const promotionService = getPromotion(astroid_config.astroid_lib);
const promotion = ref(null);

provide('theme', theme);
// Template Options in the full width of the window, kept per browser.
const WIDE_KEY = 'astroid.manager.wide';
const wide = ref(false);
function setWide(value) {
    wide.value = value;
    try {
        if (value) {
            window.localStorage.setItem(WIDE_KEY, '1');
        } else {
            window.localStorage.removeItem(WIDE_KEY);
        }
    } catch (error) {
        // Storage can be turned off: the choice then lasts until the page is left.
    }
}
provide('constant', astroid_config.astroid_lib);
provide('language', astroid_config.astroid_lang);
setDialogLabels({
    cancel: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_CANCEL', 'Cancel'),
    ok: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_OK', 'OK'),
    yes: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_YES', 'Yes'),
    confirm: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_CONFIRM_LABEL', 'Please confirm'),
    notice: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_NOTICE_LABEL', 'Notice'),
});
setNotifyLabels({
    close: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_CLOSE', 'Close'),
    error: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_ERROR_LABEL', 'Error'),
    requestFailed: translate(astroid_config.astroid_lang, 'ASTROID_MANAGER_REQUEST_FAILED', 'The request failed. Check your connection and try again.'),
});
provide('api', api);
provide('promotion', promotion);
const utilities = Utilities();
provide('utilities', utilities);
if (astroid_config.astroid_lib.cms_name === 'joomla') {
    promotionService.request()
        .then(data => {
            promotion.value = data;
        })
        .catch(error => {
            console.error("There was an error fetching the promotion!", error);
        });
}

window.Toast = bootstrap.Toast;
window.Modal = bootstrap.Modal;
onBeforeMount(()=>{
  try {
    wide.value = window.localStorage.getItem(WIDE_KEY) === '1';
  } catch (error) {
    wide.value = false;
  }
  const colorMode = getCookie('astroid_colormode');
  if (colorMode) {
    theme.value = colorMode;
  } else if (getCookie('osColorScheme')) {
      theme.value = getCookie('osColorScheme');
  }
})

const pageIndex     = ref({});
const fieldSet_tabs = ref({});
const activePage    = ref('');
const activeGroup   = ref('');
const isDirty       = ref(false);
const NAV_OFFSET    = 90;

onMounted(() => {
    astroid_config.astroid_content.forEach((fieldSet, idx) => {
        if (idx === 0) {
            pageIndex.value[fieldSet.name] = 'd-block';
            activePage.value = fieldSet.name;
        } else {
            pageIndex.value[fieldSet.name] = 'd-none';
        }
        fieldSet_tabs.value[fieldSet.name] = Object.keys(fieldSet.childs)[0];
    });
    window.addEventListener('scroll', onScroll, {passive: true});
    window.addEventListener('keydown', onKeydown);
    nextTick(updateActiveGroup);
    // Back from the Front-end Builder: show the page it was opened from.
    const left = /[?&]view=builder(&|$)/.test(document.referrer) ? recalledPage() : null;
    if (left !== null) {
        pageActive(left.page, left.group);
    }
})

// The page that is shown is remembered for this browser tab, per template style.
const PAGE_KEY = 'astroid.options.page.' + (new URLSearchParams(window.location.search).get('id') || '');
function rememberPage() {
    try {
        const page = activePage.value;
        window.sessionStorage.setItem(PAGE_KEY, JSON.stringify({ page: page, group: isTabPage(page) ? fieldSet_tabs.value[page] : (activeGroup.value || null) }));
    } catch (error) {
        // no storage: the first page is shown
    }
}
function recalledPage() {
    try {
        const kept = JSON.parse(window.sessionStorage.getItem(PAGE_KEY) || 'null');
        const fieldSet = kept && typeof kept.page === 'string' ? astroid_config.astroid_content.find(item => item.name === kept.page) : null;
        if (!fieldSet) {
            return null;
        }
        return { page: kept.page, group: typeof kept.group === 'string' && typeof fieldSet.childs[kept.group] !== 'undefined' ? kept.group : null };
    } catch (error) {
        return null;
    }
}

onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('keydown', onKeydown);
})

function isTabPage(pgIndex) {
    const fieldSet = astroid_config.astroid_content.find(item => item.name === pgIndex);
    return !!fieldSet && Object.keys(fieldSet.childs).some(key => fieldSet.childs[key]['option-type'] === 'tab');
}

function isVisible(el) {
    return el !== null && el.offsetParent !== null;
}

function scrollToElement(el) {
    const y = el.getBoundingClientRect().top + window.scrollY - NAV_OFFSET;
    window.scrollTo({top: Math.max(y, 0), behavior: 'smooth'});
}

// Highlight the group that is currently in view in the sidebar
let scrollTicking = false;
function onScroll() {
    if (scrollTicking) {
        return;
    }
    scrollTicking = true;
    window.requestAnimationFrame(() => {
        scrollTicking = false;
        updateActiveGroup();
    });
}
function updateActiveGroup() {
    if (isTabPage(activePage.value)) {
        activeGroup.value = fieldSet_tabs.value[activePage.value];
        return;
    }
    const sections = document.querySelectorAll('.as-page.d-block > .as-content');
    let current = '';
    for (const section of sections) {
        if (!isVisible(section)) {
            continue;
        }
        if (current === '' || section.getBoundingClientRect().top <= NAV_OFFSET + 40) {
            current = section.dataset.group || '';
        }
    }
    activeGroup.value = current;
    rememberPage();
}

function pageActive(pgIndex, group = null, field = null) {
    astroid_config.astroid_content.forEach(fieldSet => {
        pageIndex.value[fieldSet.name] = 'd-none';
    });
    pageIndex.value[pgIndex] = 'd-block';
    activePage.value = pgIndex;
    if (group !== null && isTabPage(pgIndex) && typeof fieldSet_tabs.value[pgIndex] !== 'undefined') {
        fieldSet_tabs.value[pgIndex] = group;
    }
    rememberPage();
    setTimeout(function () {
        const fieldEl = field !== null ? document.getElementById('as-field-' + field) : null;
        const groupEl = group !== null ? document.querySelector('.as-page.d-block > .as-content[data-group="' + group + '"]') : null;
        if (isVisible(fieldEl)) {
            scrollToElement(fieldEl);
            fieldEl.classList.remove('as-field-highlight');
            void fieldEl.offsetWidth;
            fieldEl.classList.add('as-field-highlight');
        } else if (isVisible(groupEl) && !isTabPage(pgIndex)) {
            scrollToElement(groupEl);
        } else {
            window.scrollTo({top: 0, behavior: 'smooth'});
        }
        updateActiveGroup();
    }, 100);
}

// Ctrl/Cmd + S saves the style
function onKeydown(event) {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        // An element popup has its own Save button: do not save the style behind it
        if (document.querySelector('.astroid-modal, .modal.show') !== null) {
            return;
        }
        const saveBtn = document.getElementById('save_template_style');
        if (saveBtn !== null && !saveBtn.disabled) {
            saveBtn.click();
        }
    }
}

// Open a sub-layout in the Sub Layouts editor from another page (e.g. Layout Builder)
const sublayoutEdit = ref({ name: '', ts: 0 });
function findSublayoutsPage() {
    for (const fieldSet of astroid_config.astroid_content) {
        for (const key of Object.keys(fieldSet.childs)) {
            const found = fieldSet.childs[key].fields.some(field => field.input !== null && typeof field.input === 'object'
                && field.input.type === 'astroidlayouts' && field.input.category === 'layouts');
            if (found) {
                return { page: fieldSet.name, group: key };
            }
        }
    }
    return null;
}
const sublayoutsPage = findSublayoutsPage();
function editSublayout(name) {
    if (sublayoutsPage === null || typeof name !== 'string' || name === '') {
        return;
    }
    sublayoutEdit.value = { name: name, ts: Date.now() };
    pageActive(sublayoutsPage.page, sublayoutsPage.group);
}
if (sublayoutsPage !== null) {
    provide('sublayoutEdit', sublayoutEdit);
    provide('editSublayout', editSublayout);
}

function updateColorMode(value) {
  theme.value = value;
  document.getElementById("astroid-html").setAttribute("data-bs-theme", value);
  setCookie('astroid_colormode', value, 3)
}

const setCookie = function (name, value, days) {
  if (days) {
    var date = new Date();
    date.setTime(date.getTime()+(days*24*60*60*1000));
    var expires = "; expires="+date.toGMTString();
  }
  else var expires = "";
  document.cookie = name+"="+value+expires+"; path=/";
}

const getCookie = function (name) {
  var nameEQ = name + "=";
  var ca = document.cookie.split(';');
  for(var i=0;i < ca.length;i++) {
    var c = ca[i];
    while (c.charAt(0)==' ') c = c.substring(1,c.length);
    if (c.indexOf(nameEQ) == 0) return c.substring(nameEQ.length,c.length);
  }
  return null;
}

const saveState = ref(false);
const saveFinished = ref(false);
function saveStyle() {
    saveState.value = true;
}
</script>
<template>
  <Heading :config="astroid_config" :saveStatus="saveFinished" :promotion="promotion" :dirty="isDirty" :wide="wide" @update:wide="setWide" @update:ColorMode="updateColorMode" @update:saveStyle="saveStyle" @update:saveFinished="status => (saveFinished = status)" />
    <div class="as-gutter mt-3 my-md-4 as-layout" :class="[wide ? 'container-fluid' : 'container-xxl', {'px-xxl-0': astroid_config.astroid_lib.cms_name === 'moodle'}]">
        <Sidebar :config="astroid_config" :active-page="activePage" :active-group="activeGroup" @sidebar-active="pageActive" />
        <Main :config="astroid_config"
              :page-index="pageIndex"
              :field-set_tabs="fieldSet_tabs"
              :saveState="saveState"
              @update:statusSave="status => (saveState = status)"
              @update:saveFinish="status => (saveFinished = status)"
              @update:switchPage="pageActive"
              @update:dirty="state => (isDirty = state)"
        />
    </div>
</template>