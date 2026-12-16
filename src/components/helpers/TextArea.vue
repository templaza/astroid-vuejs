<script setup>
import { onMounted, onUpdated, ref, inject, computed } from 'vue';
import { useT } from "../../services/language.js";
const t = useT();
const emit = defineEmits(['update:modelValue']);
const props = defineProps(['modelValue', 'field']);
const theme = inject('theme', 'light');
const MONACO_EDITOR_OPTIONS = {
    automaticLayout: true,
    formatOnType: true,
    formatOnPaste: true,
    height: '200px',
}
const code = ref('');

// rows / maxlength come from the PHP field as numbers, or (older Astroid versions)
// as attribute strings such as ' rows="4"'. Return a positive integer or null.
function toNumber(value) {
    if (value === undefined || value === null || value === false || value === '') {
        return null;
    }
    const match = String(value).match(/\d+/);
    const number = match ? parseInt(match[0], 10) : 0;
    return number > 0 ? number : null;
}
const rows = computed(() => toNumber(props.field.input.rows) || 8);
const maxlength = computed(() => toNumber(props.field.input.maxlength));
const fullscreen = ref(false);
function handleChange(newValue) {
    emit('update:modelValue', newValue);
}
onMounted(()=>{
    code.value = props.modelValue;
})
onUpdated(()=>{
    if (code.value !== props.modelValue) {
        code.value = props.modelValue;
    }
})
</script>
<template>
    <div v-if="typeof props.field.input.code !== 'undefined' && props.field.input.code !== ''">
        <vue-monaco-editor
            v-model:value="code"
            :theme="(theme === 'light' ? 'light' : 'vs-dark')"
            :language="props.field.input.code"
            height="200px"
            className="border"
            :options="MONACO_EDITOR_OPTIONS"
            @change="handleChange"
        />
        <div class="d-grid">
            <button type="button" class="btn btn-sm btn-as btn-primary btn-as-primary rounded-0" @click.prevent="fullscreen = true">
                <i class="fas fa-expand me-1"></i> Edit in Fullscreen
            </button>
        </div>
        <div class="modal d-block" :id="props.field.input.id+`_full_editor`" tabindex="-1" v-if="fullscreen">
            <div class="modal-dialog modal-fullscreen">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title" v-html="props.field.label"></h5>
                        <button type="button" class="btn-close" :aria-label="t('ASTROID_MANAGER_CLOSE', 'Close')" @click.prevent="fullscreen = false"></button>
                    </div>
                    <div class="modal-body">
                        <vue-monaco-editor
                        v-model:value="code"
                            :theme="(theme === 'light' ? 'light' : 'vs-dark')"
                            :language="props.field.input.code"
                            height="100%"
                            className="border"
                            :options="MONACO_EDITOR_OPTIONS"
                            @change="handleChange"
                        />
                    </div>
                </div>
            </div>
        </div>
        <textarea class="d-none" :id="props.field.input.id" :name="props.field.input.name" v-text="modelValue"></textarea>
    </div>
    <textarea v-else class="form-control" :id="props.field.input.id" :name="props.field.input.name" :rows="rows" :maxlength="maxlength" :placeholder="props.field.input.hint" v-text="modelValue" @input="emit('update:modelValue', $event.target.value)"></textarea>
</template>