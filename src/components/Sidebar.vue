<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from "vue";
import { useT } from "../services/language.js";
const t = useT();

const emit = defineEmits(['sidebarActive']);
const props = defineProps({
  config: { type: Object, default: null },
  activePage: { type: String, default: '' },
  activeGroup: { type: String, default: '' }
});

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
const searchInput = ref(null);
const query = ref('');
const cursor = ref(0);
const MAX_RESULTS = 12;

function plainText(value) {
  if (typeof value !== 'string' || value === '') {
    return '';
  }
  const doc = new DOMParser().parseFromString(value, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

function childGroups(group) {
  const items = [];
  Object.keys(group.childs).forEach(key => {
    if (typeof group.childs[key].title === 'string' && group.childs[key].title !== '') {
      items.push({ key: key, title: group.childs[key].title });
    }
  });
  return items;
}

// Every group and labelled option of the template, so a setting can be found by name
const searchIndex = computed(() => {
  const index = [];
  const hidden = ['astroidhidden', 'hidden', 'astroidheading'];
  props.config.astroid_content.forEach(fieldSet => {
    const pageLabel = plainText(fieldSet.label);
    Object.keys(fieldSet.childs).forEach(key => {
      const group = fieldSet.childs[key];
      const groupTitle = typeof group.title === 'string' ? group.title : '';
      if (groupTitle !== '') {
        index.push({
          id: fieldSet.name + '/' + key,
          page: fieldSet.name, group: key, field: null,
          label: groupTitle, path: pageLabel, name: groupTitle.toLowerCase(),
          haystack: (groupTitle + ' ' + pageLabel).toLowerCase(), extra: ''
        });
      }
      group.fields.forEach(field => {
        const label = plainText(field.label);
        const type = field.input !== null && typeof field.input === 'object' ? field.input.type : '';
        if (label === '' || hidden.includes(type)) {
          return;
        }
        index.push({
          id: fieldSet.name + '/' + key + '/' + field.name,
          page: fieldSet.name, group: key, field: field.name,
          label: label, path: groupTitle !== '' ? pageLabel + ' › ' + groupTitle : pageLabel, name: label.toLowerCase(),
          haystack: (label + ' ' + groupTitle + ' ' + pageLabel).toLowerCase(),
          extra: plainText(field.description).toLowerCase()
        });
      });
    });
  });
  return index;
});

const results = computed(() => {
  const tokens = query.value.toLowerCase().split(/\s+/).filter(token => token !== '');
  if (tokens.length === 0) {
    return [];
  }
  // Best first: the name of the setting, then the name of its group or page, then its description
  const byName = [];
  const byPath = [];
  const byDescription = [];
  for (const item of searchIndex.value) {
    if (tokens.every(token => item.name.includes(token))) {
      byName.push(item);
    } else if (tokens.every(token => item.haystack.includes(token))) {
      byPath.push(item);
    } else if (item.extra !== '' && tokens.every(token => item.haystack.includes(token) || item.extra.includes(token))) {
      byDescription.push(item);
    }
  }
  return byName.concat(byPath, byDescription).slice(0, MAX_RESULTS);
});

watch(query, () => {
  cursor.value = 0;
});

function closeOffcanvas() {
  const el = document.getElementById('asSidebar');
  if (el !== null && typeof bootstrap !== 'undefined' && bootstrap.Offcanvas) {
    const instance = bootstrap.Offcanvas.getInstance(el);
    if (instance) {
      instance.hide();
    }
  }
}

function navigate(page, group = null, field = null) {
  emit('sidebarActive', page, group, field);
  closeOffcanvas();
}

function selectResult(item) {
  if (!item) {
    return;
  }
  navigate(item.page, item.group, item.field);
  query.value = '';
  if (searchInput.value) {
    searchInput.value.blur();
  }
}

function moveCursor(step) {
  if (results.value.length === 0) {
    return;
  }
  cursor.value = (cursor.value + step + results.value.length) % results.value.length;
}

function clearSearch() {
  query.value = '';
  if (searchInput.value) {
    searchInput.value.focus();
  }
}

// Ctrl/Cmd + K focuses the search box
function onKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
    if (searchInput.value === null || searchInput.value.offsetParent === null || document.querySelector('.astroid-modal, .modal.show') !== null) {
      return;
    }
    event.preventDefault();
    searchInput.value.focus();
    searchInput.value.select();
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <aside class="as-sidebar">
    <div class="offcanvas-lg offcanvas-start" tabindex="-1" id="asSidebar" aria-labelledby="asSidebarOffcanvasLabel">
      <div class="offcanvas-header border-bottom">
        <h5 class="offcanvas-title" id="asSidebarOffcanvasLabel">{{ t('ASTROID_MANAGER_BROWSE_MENU', 'Browse menu') }}</h5>
        <button type="button" class="btn-close" data-bs-dismiss="offcanvas" :aria-label="t('JCLOSE', 'Close')" data-bs-target="#asSidebar"></button>
      </div>
      <div class="offcanvas-body">
        <div class="as-sidebar-inner w-100">
          <div class="as-search" role="search">
            <i class="fas fa-magnifying-glass as-search-icon" aria-hidden="true"></i>
            <input ref="searchInput" v-model="query" type="search" class="form-control as-search-input" id="as-settings-search"
                   :placeholder="t('ASTROID_MANAGER_SEARCH_SETTINGS', 'Search settings')" :aria-label="t('ASTROID_MANAGER_SEARCH_SETTINGS', 'Search settings')" autocomplete="off" spellcheck="false"
                   role="combobox" aria-controls="as-search-results" :aria-expanded="query.trim() !== ''"
                   :aria-activedescendant="results.length ? 'as-search-result-' + cursor : null"
                   @keydown.down.prevent="moveCursor(1)" @keydown.up.prevent="moveCursor(-1)"
                   @keydown.enter.prevent="selectResult(results[cursor])" @keydown.esc.prevent="query = ''">
            <button v-if="query !== ''" type="button" class="as-search-clear" :aria-label="t('ASTROID_MANAGER_CLEAR_SEARCH', 'Clear search')" @click="clearSearch"><i class="fas fa-xmark" aria-hidden="true"></i></button>
            <kbd v-else class="as-search-kbd" aria-hidden="true">{{ isMac ? '⌘K' : 'Ctrl K' }}</kbd>
          </div>
          <div v-if="query.trim() !== ''" class="as-search-results" id="as-search-results" role="listbox" :aria-label="t('ASTROID_MANAGER_SEARCH_RESULTS', 'Search results')">
            <a v-for="(item, idx) in results" :key="item.id" href="#" class="as-search-result" :class="{'active': idx === cursor}"
               :id="'as-search-result-' + idx" role="option" :aria-selected="idx === cursor"
               @click.prevent="selectResult(item)" @mousemove="cursor = idx">
              <span class="as-search-result-label">{{ item.label }}</span>
              <span class="as-search-result-path">{{ item.path }}</span>
            </a>
            <p v-if="results.length === 0" class="as-search-empty mb-0" role="status">{{ t('ASTROID_MANAGER_SEARCH_EMPTY', 'No settings match “%s”.', query.trim()) }}</p>
          </div>
          <nav v-show="query.trim() === ''" class="as-links w-100" id="as-sidebar-nav" :aria-label="t('ASTROID_MANAGER_SIDEBAR_NAVIGATION', 'Sidebar navigation')">
            <ul class="as-links-nav list-unstyled mb-0 pb-3 pb-md-2">
              <li class="as-links-group" :class="{'active': group.name === props.activePage}" v-for="group in props.config.astroid_content" :key="group.name">
                <a :href="`#`+group.name" class="as-page-link" :class="{'active': group.name === props.activePage}"
                   :aria-current="group.name === props.activePage ? 'page' : null" @click.prevent="navigate(group.name)">
                  <i :class="group.icon" class="as-page-link-icon" aria-hidden="true"></i>
                  <span class="as-page-link-label" v-html="group.label"></span>
                  <i v-if="childGroups(group).length > 1" class="fas fa-chevron-right as-page-link-caret" aria-hidden="true"></i>
                </a>
                <ul class="as-links-sub list-unstyled" v-if="group.name === props.activePage && childGroups(group).length > 1">
                  <li v-for="item in childGroups(group)" :key="item.key">
                    <a href="#" @click.prevent="navigate(group.name, item.key)" class="as-links-link"
                       :class="{'active': item.key === props.activeGroup}" :aria-current="item.key === props.activeGroup ? 'true' : null">{{ item.title }}</a>
                  </li>
                </ul>
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </div>
  </aside>
</template>
