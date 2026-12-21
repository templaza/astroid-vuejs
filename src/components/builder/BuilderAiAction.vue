<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';

/**
 * The dialog of an action the AI does with the texts of the selected widget (Beta). The actions
 * come from the plugins of the site (config.ai.actions): the builder only shows what an action
 * offers, sends the widget, and gets back the texts to change.
 *
 * action: { name, label, options: [{ value, label, language }] }
 * ai: { languages: [{ tag, name }], language } from the configuration of the builder
 * run: (fields) => Promise that ends when the texts are changed, and rejects with a message
 * widget: the name of the widget, for the title
 */
const props = defineProps(['action', 'ai', 'run', 'text', 'widget']);
const emit = defineEmits(['close']);
const t = props.text;

const options = Array.isArray(props.action.options) ? props.action.options : [];
const option = ref(options[0] ? options[0].value : '');
const languages = Array.isArray(props.ai.languages) ? props.ai.languages : [];
const language = ref(props.ai.language || (languages[0] ? languages[0].tag : ''));
const note = ref('');
const loading = ref(false);
const error = ref('');
const first = ref(null);
let asked = 0;

const chosen = computed(() => options.find(item => item.value === option.value) || null);
const needsLanguage = computed(() => !!chosen.value && chosen.value.language === true && languages.length > 0);

async function go() {
    if (loading.value) {
        return;
    }
    loading.value = true;
    error.value = '';
    const mine = ++asked;
    try {
        await props.run({ action: props.action.name, choice: option.value, language: needsLanguage.value ? language.value : '', note: note.value });
        if (mine === asked) {
            emit('close');
        }
    } catch (failure) {
        if (mine === asked) {
            error.value = failure && failure.message ? failure.message : t.error;
        }
    } finally {
        if (mine === asked) {
            loading.value = false;
        }
    }
}
function close() {
    // An answer that is still on its way is not used.
    asked++;
    emit('close');
}
onMounted(() => {
    nextTick(() => { if (first.value) first.value.focus(); });
});
</script>
<template>
    <div class="astroid-modal modal d-block as-builder-ai as-builder-ai-action" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="as-builder-ai-action-title" @click.self="close" @keydown.esc.stop="close">
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 id="as-builder-ai-action-title" class="modal-title"><i class="fa-solid fa-wand-magic-sparkles me-2" aria-hidden="true"></i>{{ action.label }} <span class="badge text-bg-warning ms-1">{{ t.aiBeta }}</span></h5>
                    <button type="button" class="btn-close" :aria-label="t.close" @click="close"></button>
                </div>
                <div class="modal-body p-3">
                    <p v-if="widget" class="form-text mt-0 mb-3">{{ t.aiActionHelp.replace('%s', () => widget) }}</p>
                    <fieldset v-if="options.length" class="mb-3" :disabled="loading">
                        <legend class="form-label fs-6">{{ t.aiActionOption }}</legend>
                        <div v-for="(item, index) in options" :key="item.value" class="form-check">
                            <input :id="'as-builder-ai-option-' + item.value" :ref="el => { if (index === 0) first = el; }" v-model="option" class="form-check-input" type="radio" name="as-builder-ai-option" :value="item.value">
                            <label class="form-check-label" :for="'as-builder-ai-option-' + item.value">{{ item.label }}</label>
                        </div>
                    </fieldset>
                    <div v-if="needsLanguage" class="mb-3">
                        <label class="form-label" for="as-builder-ai-action-language">{{ t.aiActionLanguage }}</label>
                        <select id="as-builder-ai-action-language" v-model="language" class="form-select" :disabled="loading">
                            <option v-for="item in languages" :key="item.tag" :value="item.tag">{{ item.name }}</option>
                        </select>
                    </div>
                    <label class="form-label" for="as-builder-ai-action-note">{{ t.aiActionNote }}</label>
                    <input id="as-builder-ai-action-note" v-model="note" type="text" class="form-control" maxlength="500" :placeholder="t.aiActionNoteHint" :disabled="loading" @keydown.enter.prevent="go">
                    <p class="form-text mt-3 mb-0">{{ t.aiActionPrivacy }}</p>
                </div>
                <div v-if="error !== ''" class="alert alert-danger rounded-0 m-0" role="alert">{{ error }}</div>
                <div class="modal-footer">
                    <span v-if="loading" class="me-auto" role="status"><span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>{{ t.aiActionWorking }}</span>
                    <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="cancel" @click="close">{{ t.aiCancel }}</button>
                    <button type="button" class="btn btn-sm btn-as btn-as-primary" data-action="run" :disabled="loading" @click="go">{{ t.aiActionRun }}</button>
                </div>
            </div>
        </div>
    </div>
</template>
