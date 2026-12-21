<script setup>
import { computed, nextTick, onBeforeMount, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import Fields from '../helpers/Fields.vue';
import ElementIcon from '../helpers/ElementIcon.vue';

// The settings of one part of the layout. Unlike the modal of the Layout Builder there is no Save
// button: a change is passed on shortly after it is made, so the preview can follow.
const emit = defineEmits(['update:params', 'close', 'action']);
const props = defineProps({
    path: { type: String, required: true },
    element: { type: Object, required: true },
    form: { type: Object, required: true },
    label: { type: String, default: '' },
    colorMode: { type: Number, default: 0 },
    hint: { type: String, default: '' },
    layoutType: { type: String, default: '' },
    // What the AI can do with the texts of this part: [{ name, label }], see BuilderAiAction.
    actions: { type: Array, default: () => [] },
    text: { type: Object, default: () => ({}) }
});
const params = ref({});
const activeTab = ref(0);
const root = ref(null);
// The tabs stay on one line. When the column is too narrow for them they slide, and a button at
// each end that has more shows it.
const tabs = ref(null);
const tabsBack = ref(false);
const tabsOn = ref(false);
let tabsWatch = null;
function tabsCheck() {
    const el = tabs.value;
    if (!el) {
        return;
    }
    // In a right-to-left page scrollLeft runs from 0 down.
    const at = Math.abs(el.scrollLeft);
    const end = el.scrollWidth - el.clientWidth;
    tabsBack.value = at > 1;
    tabsOn.value = at < end - 1;
}
function tabsSlide(way) {
    const el = tabs.value;
    if (!el) {
        return;
    }
    const rtl = window.getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollBy({ left: way * rtl * Math.max(80, el.clientWidth * 0.6), behavior: 'smooth' });
}
function tabsShow() {
    const el = tabs.value;
    const tab = el ? el.querySelector('.nav-link.active') : null;
    if (!tab) {
        return;
    }
    // Leave room for the button at each end.
    const room = 28;
    const box = el.getBoundingClientRect();
    const at = tab.getBoundingClientRect();
    if (at.left < box.left + room) {
        el.scrollBy({ left: at.left - box.left - room, behavior: 'smooth' });
    } else if (at.right > box.right - room) {
        el.scrollBy({ left: at.right - box.right + room, behavior: 'smooth' });
    }
}
let last = '';
let ready = false;
let timer = null;

function collect() {
    return Object.keys(params.value).map(key => ({
        name: key,
        value: copyOf(params.value[key])
    }));
}
function push() {
    timer = null;
    const next = collect();
    const json = JSON.stringify(next);
    if (json === last) {
        return;
    }
    last = json;
    emit('update:params', props.path, next);
}
// The fields work on a copy: some complete a value in place while they mount, and the layout
// changes only through what is passed on.
function copyOf(value) {
    return typeof value === 'object' && value !== null ? JSON.parse(JSON.stringify(value)) : value;
}
onBeforeMount(() => {
    props.form.info.params.forEach(param => {
        params.value[param.name] = copyOf(param.value);
    });
    if (Array.isArray(props.element.params)) {
        props.element.params.forEach(param => {
            params.value[param.name] = copyOf(param.value);
        });
    }
});
onMounted(async () => {
    // The fields complete their values while they mount. That is not a change by the editor.
    await nextTick();
    last = JSON.stringify(collect());
    ready = true;
    tabsCheck();
    if (tabs.value && typeof ResizeObserver !== 'undefined') {
        tabsWatch = new ResizeObserver(tabsCheck);
        tabsWatch.observe(tabs.value);
    }
});
watch(params, () => {
    if (!ready) {
        return;
    }
    clearTimeout(timer);
    timer = setTimeout(push, 250);
}, { deep: true });
// Another tab starts at its top, not where the last one was left.
watch(activeTab, () => {
    const scroller = root.value ? root.value.closest('.as-builder-side') : null;
    if (scroller) {
        scroller.scrollTop = 0;
    }
    nextTick(tabsShow);
});
// Hand over a change that is still waiting.
function flush() {
    if (timer !== null) {
        clearTimeout(timer);
        push();
    }
}
// A text that was typed in the page: the field shows it, and it is not passed on again.
function setParam(name, value) {
    if (!ready || typeof params.value[name] === 'undefined') {
        return;
    }
    flush();
    params.value[name] = value;
    nextTick(() => {
        clearTimeout(timer);
        timer = null;
        last = JSON.stringify(collect());
    });
}
defineExpose({ flush, setParam });
onBeforeUnmount(() => {
    if (tabsWatch) {
        tabsWatch.disconnect();
    }
    flush();
});

// The name of the kind of part, as the list shows it. Rows and columns of older layouts carry no type.
const typeLabel = computed(() => {
    if (props.label !== '') {
        return props.label;
    }
    const info = props.form && props.form.info ? props.form.info : null;
    if (info && typeof info.title === 'string' && info.title !== '') {
        return info.title;
    }
    const type = typeof props.element.type === 'string' ? props.element.type.replace(/_/g, ' ') : '';
    return type.charAt(0).toUpperCase() + type.slice(1);
});
function checkShow(field) {
    if (typeof field.ngShow === 'string' && field.ngShow !== '' && field.ngShow.match(/\[\S+?\]/)) {
        const expression = field.ngShow.replace(/\[(\S+?)\]/g, "params.value\['$1'\]");
        try {
            return new Function('params', 'return ' + expression)(params);
        } catch (error) {
            console.log('Error at: ' + expression, error);
        }
    }
    return true;
}
function checkShowGroup(fields) {
    return Array.isArray(fields) && fields.some(field => typeof field.ngShow === 'string' && checkShow(field));
}
const labelOnTop = ['astroidpreloaders', 'astroidmedia', 'astroidcolor', 'astroidicon', 'astroidcalendar', 'astroidgradient', 'astroidspacing', 'astroidgetpro'];
const pro_badge = '<span class="badge text-bg-danger ms-2">PRO</span>';
</script>
<template>
    <section ref="root" class="as-builder-panel astroid-modal" :aria-label="typeLabel">
        <div class="as-builder-panel-top">
            <header class="as-builder-panel-head">
                <button type="button" class="as-builder-back" @click="emit('close')">&larr; {{ props.text.structure }}</button>
                <div class="astroid-modal-heading">
                    <ElementIcon v-if="form.info && form.info.icon" :icon="form.info.icon" />
                    <span class="astroid-modal-type">{{ typeLabel }}</span>
                </div>
            </header>
            <div class="as-builder-panel-tabs">
            <button v-show="tabsBack" type="button" class="as-builder-tabs-slide as-builder-tabs-back" data-action="tabs-back" tabindex="-1" :title="props.text.tabsBack" :aria-label="props.text.tabsBack" @click="tabsSlide(-1)"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
            <ul ref="tabs" class="astroid-modal-tabs nav nav-tabs mt-0" role="tablist" @scroll.passive="tabsCheck">
                <li v-for="(fieldset, idx) in form.content" :key="fieldset.name" class="nav-item" role="presentation">
                    <button class="nav-link" :class="{ active: idx === activeTab }" type="button" role="tab" :aria-selected="idx === activeTab ? 'true' : 'false'" @click="activeTab = idx">{{ fieldset.label }}</button>
                </li>
            </ul>
            <button v-show="tabsOn" type="button" class="as-builder-tabs-slide as-builder-tabs-on" data-action="tabs-on" tabindex="-1" :title="props.text.tabsOn" :aria-label="props.text.tabsOn" @click="tabsSlide(1)"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
            </div>
        </div>
        <div class="as-builder-panel-body">
            <div v-if="props.actions.length && activeTab === 0" class="as-builder-panel-actions mb-3">
                <button v-for="action in props.actions" :key="action.name" type="button" class="btn btn-sm btn-as btn-as-light" data-action="ai-action" :data-name="action.name" @click="emit('action', action)"><i class="fa-solid fa-wand-magic-sparkles me-1" aria-hidden="true"></i>{{ action.label }}<span class="badge text-bg-warning ms-1">{{ props.text.aiBeta }}</span></button>
            </div>
            <p v-if="props.hint !== '' && activeTab === 0" class="form-text mt-0 mb-3" data-note="inline-hint"><i class="fa-solid fa-i-cursor me-1" aria-hidden="true"></i>{{ props.hint }}</p>
            <div v-for="(fieldset, idx) in form.content" :key="fieldset.name" v-show="idx === activeTab" role="tabpanel">
                <div v-for="(group, gid) in fieldset.childs" :key="gid" :class="`group-` + gid" v-show="checkShowGroup(group.fields)">
                    <div v-if="group.title || group.description" class="heading-group mb-4">
                        <h5 v-if="group.title" class="astroid-heading-line"><span>{{ group.title }}</span></h5>
                        <p v-if="group.description" class="form-text">{{ group.description }}</p>
                    </div>
                    <div v-for="field in group.fields" :key="field.id" class="mb-4" v-show="checkShow(field)">
                        <div v-if="(field.input.type === `astroidradio` && field.input.role !== 'switch') || labelOnTop.includes(field.input.type)" class="form-label fw-bold" v-html="(field.label + (field.input.type === `astroidgetpro` ? pro_badge : ``))"></div>
                        <label v-else-if="field.input.type !== `astroidheading` && field.label" :for="field.input.id" class="form-label fw-bold" v-html="field.label"></label>
                        <div v-if="typeof field.type !== 'undefined' && field.type === `json`" class="position-relative">
                            <Fields :field="field" :scope="params" :colorMode="props.colorMode" :layoutType="props.layoutType" :actSave="false" />
                        </div>
                        <div v-else v-html="field.input"></div>
                        <p v-if="field.description !== '' && field.input.type !== `astroidheading`" v-html="field.description" class="form-text"></p>
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>
