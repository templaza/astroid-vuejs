<script setup>
import { computed, inject, onMounted, ref } from 'vue';
import axios from 'axios';
import ElementIcon from '../helpers/ElementIcon.vue';

// The elements that can be added to the layout, as a grid with a search box. A click adds the
// element; the builder decides where.
const props = defineProps({
    form: { type: Object, required: true },      // the forms of all parts, by type
    system: { type: Object, default: () => ({}) }, // elements that may be used once: false when used
    source: { type: String, default: '' },       // root | layouts | article_layouts
    text: { type: Object, required: true },
    where: { type: String, default: '' }
});
const emit = defineEmits(['pick', 'grab']);
const constant = inject('constant', {});
const query = ref('');
const sublayouts = ref([]);

const addons = computed(() => {
    const list = [];
    Object.keys(props.form).forEach(key => {
        const addon = props.form[key] && props.form[key].type === 'addon' ? props.form[key].info : null;
        if (!addon) {
            return;
        }
        if (typeof props.system[addon.type] !== 'undefined' && !props.system[addon.type]) {
            return;
        }
        if ((props.source !== 'article_layouts' && addon.element_type === 'article') || (props.source === 'article_layouts' && addon.element_type === 'system')) {
            return;
        }
        if (addon.element_type === 'widget' && parseInt(constant.enable_widget) === 0) {
            return;
        }
        list.push(addon);
    });
    return list;
});
const matches = item => {
    const words = query.value.trim().toLowerCase();
    return words === '' || String(item.title || '').toLowerCase().indexOf(words) !== -1 || String(item.type || '').toLowerCase().indexOf(words) !== -1;
};
// The groups in the order the elements name them; an element shows in its first group.
const groups = computed(() => {
    const result = [];
    const byName = {};
    addons.value.filter(matches).forEach(addon => {
        const name = Array.isArray(addon.category) && addon.category.length ? addon.category[0] : '';
        if (!byName[name]) {
            byName[name] = { name, items: [] };
            result.push(byName[name]);
        }
        byName[name].items.push(addon);
    });
    return result;
});
const shownSublayouts = computed(() => sublayouts.value.filter(matches));

onMounted(() => {
    // Sub layouts are used in a layout of the page only.
    if (props.source !== 'root' || !constant.site_url) {
        return;
    }
    axios.get(constant.site_url + 'administrator/index.php?option=com_ajax&astroid=getlayouts&template=' + encodeURIComponent(constant.tpl_template_name) + '&ts=' + Date.now())
        .then(response => {
            if (response.data && response.data.status === 'success' && Array.isArray(response.data.data)) {
                sublayouts.value = response.data.data.map(item => Object.assign({}, item, { type: 'sublayout' }));
            }
        })
        .catch(() => {
            // the elements are offered without the sub layouts
        });
});
</script>
<template>
    <div class="as-builder-elements">
        <div class="as-builder-elements-search">
            <input v-model="query" type="search" class="form-control form-control-sm" :placeholder="props.text.elementsSearch" :aria-label="props.text.elementsSearch">
        </div>
        <p class="form-text px-3 mb-2" data-note="add-where">{{ props.where }}</p>
        <section v-for="group in groups" :key="group.name" class="as-builder-elements-group">
            <h3 v-if="group.name !== ''" class="as-builder-elements-title">{{ group.name }}</h3>
            <div class="as-builder-elements-grid">
                <button v-for="addon in group.items" :key="addon.type" type="button" class="as-builder-element" :data-element="addon.type" @click="emit('pick', addon)" @pointerdown="emit('grab', addon, $event)">
                    <ElementIcon class="as-builder-element-icon" :icon="addon.icon" />
                    <span class="as-builder-element-name">{{ addon.title }}</span>
                    <span v-if="addon.pro" class="as-builder-element-pro badge text-bg-danger" data-mark="pro">PRO</span>
                </button>
            </div>
        </section>
        <section v-if="shownSublayouts.length" class="as-builder-elements-group">
            <h3 class="as-builder-elements-title">{{ props.text.elementsSublayouts }}</h3>
            <div class="as-builder-elements-grid">
                <button v-for="item in shownSublayouts" :key="item.name" type="button" class="as-builder-element" data-element="sublayout" :data-name="item.name" @click="emit('pick', item)" @pointerdown="emit('grab', item, $event)">
                    <i class="as-builder-element-icon as-icon as-icon-layers" aria-hidden="true"></i>
                    <span class="as-builder-element-name">{{ item.title }}</span>
                </button>
            </div>
        </section>
        <p v-if="groups.length === 0 && shownSublayouts.length === 0" class="form-text px-3" data-note="no-elements">{{ props.text.elementsNone }}</p>
    </div>
</template>
