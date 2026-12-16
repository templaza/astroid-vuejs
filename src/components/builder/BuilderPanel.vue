<script setup>
import { computed, nextTick, onBeforeMount, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import Fields from '../helpers/Fields.vue';
import ElementIcon from '../helpers/ElementIcon.vue';

// The settings of one part of the layout. Unlike the modal of the Layout Builder there is no Save
// button: a change is passed on shortly after it is made, so the preview can follow.
const emit = defineEmits(['update:params', 'close']);
const props = defineProps({
    path: { type: String, required: true },
    element: { type: Object, required: true },
    form: { type: Object, required: true },
    label: { type: String, default: '' },
    colorMode: { type: Number, default: 0 },
    layoutType: { type: String, default: '' },
    text: { type: Object, default: () => ({}) }
});
const params = ref({});
const activeTab = ref(0);
const root = ref(null);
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
});
// Hand over a change that is still waiting.
function flush() {
    if (timer !== null) {
        clearTimeout(timer);
        push();
    }
}
defineExpose({ flush });
onBeforeUnmount(flush);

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
            <ul class="astroid-modal-tabs nav nav-tabs mt-0" role="tablist">
                <li v-for="(fieldset, idx) in form.content" :key="fieldset.name" class="nav-item" role="presentation">
                    <button class="nav-link" :class="{ active: idx === activeTab }" type="button" role="tab" :aria-selected="idx === activeTab ? 'true' : 'false'" @click="activeTab = idx">{{ fieldset.label }}</button>
                </li>
            </ul>
        </div>
        <div class="as-builder-panel-body">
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
