<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';

/**
 * The dialog that makes a page with AI (Beta), in two steps: the description of the page, then the
 * outline the AI proposes for it. The outline is the editor's to change: sections can be reworded,
 * reordered, removed and added. "Generate" hands the description and the outline to the builder,
 * which asks for the sections one by one and puts them into the page.
 *
 * ai: { languages: [{ tag, name }], language, ideas } from the configuration of the builder.
 *     ideas ([{ label, text, group }]) are descriptions to start from that the plugins of the
 *     site add to the four of the builder: they are offered in a list, by group
 * ask: (task, fields) => Promise of the answer of task=ai.<task>
 * start: what the dialog starts with after it was closed: { prompt, language, outline }
 * single: true when one section is asked for (the + between two sections): there is no outline
 *         then, the description goes to the builder as it is
 */
const props = defineProps(['ai', 'ask', 'text', 'start', 'single']);
const emit = defineEmits(['close', 'generate']);
const t = props.text;

const single = props.single === true;
const start = (!single && props.start) || {};
const prompt = ref(typeof start.prompt === 'string' ? start.prompt : '');
const languages = Array.isArray(props.ai.languages) ? props.ai.languages : [];
const language = ref(start.language || props.ai.language || (languages[0] ? languages[0].tag : ''));
const outline = ref(Array.isArray(start.outline) ? start.outline.map(item => ({ name: item.name, brief: item.brief })) : []);
const step = ref(!single && outline.value.length ? 'outline' : 'prompt');
const loading = ref(false);
const error = ref('');
const box = ref(null);
let asked = 0;

const ideas = [
    { label: t.aiIdeaCompany, text: t.aiIdeaCompanyText },
    { label: t.aiIdeaProduct, text: t.aiIdeaProductText },
    { label: t.aiIdeaPortfolio, text: t.aiIdeaPortfolioText },
    { label: t.aiIdeaContact, text: t.aiIdeaContactText },
].filter(idea => !single && idea.label && idea.text);

// The library of the plugins: its groups in the order they come, the ideas without one first.
const library = (!single && Array.isArray(props.ai.ideas) ? props.ai.ideas : []).filter(idea => idea && idea.label && idea.text);
const libraryGroups = library.reduce((groups, idea, index) => {
    const name = typeof idea.group === 'string' ? idea.group : '';
    let group = groups.find(item => item.name === name);
    if (!group) {
        group = { name, ideas: [] };
        groups.push(group);
    }
    group.ideas.push({ index, label: idea.label });
    return groups;
}, []).sort((a, b) => (a.name === '' ? 0 : 1) - (b.name === '' ? 0 : 1));
const picked = ref('');
function pickIdea() {
    const idea = library[Number(picked.value)];
    picked.value = '';
    if (idea) {
        useIdea(idea);
    }
}

const canAsk = computed(() => prompt.value.trim() !== '' && !loading.value);
const sections = computed(() => outline.value.filter(item => item.name.trim() !== ''));

function useIdea(idea) {
    prompt.value = idea.text;
    nextTick(() => { if (box.value) box.value.focus(); });
}
async function suggest() {
    if (!canAsk.value) {
        return;
    }
    if (single) {
        emit('generate', { prompt: prompt.value, language: language.value, single: true });
        return;
    }
    loading.value = true;
    error.value = '';
    const mine = ++asked;
    try {
        const data = await props.ask('outline', { prompt: prompt.value, language: language.value });
        if (mine !== asked) {
            return;
        }
        outline.value = (Array.isArray(data.sections) ? data.sections : []).map(item => ({ name: String(item.name || ''), brief: String(item.brief || '') }));
        step.value = 'outline';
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
function move(index, by) {
    const to = index + by;
    if (to < 0 || to >= outline.value.length) {
        return;
    }
    outline.value.splice(to, 0, outline.value.splice(index, 1)[0]);
}
function add() {
    outline.value.push({ name: '', brief: '' });
    nextTick(() => {
        const inputs = document.querySelectorAll('.as-builder-ai-outline [data-field="name"]');
        if (inputs.length) {
            inputs[inputs.length - 1].focus();
        }
    });
}
function back() {
    // An answer that is still on its way is not waited for.
    asked++;
    loading.value = false;
    error.value = '';
    step.value = 'prompt';
}
function state() {
    return { prompt: prompt.value, language: language.value, outline: sections.value.map(item => ({ name: item.name.trim(), brief: item.brief.trim() })) };
}
function close() {
    asked++;
    emit('close', single ? null : state());
}
function generate() {
    if (sections.value.length) {
        emit('generate', state());
    }
}
onMounted(() => {
    nextTick(() => { if (box.value) box.value.focus(); });
});
</script>
<template>
    <div class="astroid-modal modal d-block as-builder-ai" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="as-builder-ai-title" @click.self="close" @keydown.esc.stop="close">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 id="as-builder-ai-title" class="modal-title"><i class="fa-solid fa-wand-magic-sparkles me-2" aria-hidden="true"></i>{{ single ? t.aiSectionTitle : t.aiTitle }} <span class="badge text-bg-warning ms-1">{{ t.aiBeta }}</span></h5>
                    <button type="button" class="btn-close" :aria-label="t.close" @click="close"></button>
                </div>
                <div v-if="step === 'prompt'" class="modal-body p-3" data-step="prompt">
                    <label class="form-label" for="as-builder-ai-prompt">{{ single ? t.aiSectionPrompt : t.aiPrompt }}</label>
                    <textarea id="as-builder-ai-prompt" ref="box" v-model="prompt" class="form-control" rows="6" maxlength="4000" :placeholder="single ? t.aiSectionPromptHint : t.aiPromptHint" :disabled="loading" @keydown.ctrl.enter.prevent="suggest" @keydown.meta.enter.prevent="suggest"></textarea>
                    <div v-if="ideas.length" class="as-builder-ai-ideas mt-2">
                        <span class="form-text me-1">{{ t.aiIdeas }}</span>
                        <button v-for="idea in ideas" :key="idea.label" type="button" class="btn btn-sm btn-as btn-as-light" data-action="idea" :disabled="loading" @click="useIdea(idea)">{{ idea.label }}</button>
                    </div>
                    <div v-if="library.length" class="mt-2">
                        <select v-model="picked" class="form-select form-select-sm" data-action="idea-library" :aria-label="t.aiIdeaLibrary" :disabled="loading" @change="pickIdea">
                            <option value="">{{ t.aiIdeaLibrary }}</option>
                            <template v-for="group in libraryGroups" :key="group.name">
                                <optgroup v-if="group.name !== ''" :label="group.name">
                                    <option v-for="idea in group.ideas" :key="idea.index" :value="String(idea.index)">{{ idea.label }}</option>
                                </optgroup>
                                <option v-for="idea in (group.name === '' ? group.ideas : [])" :key="idea.index" :value="String(idea.index)">{{ idea.label }}</option>
                            </template>
                        </select>
                    </div>
                    <div v-if="languages.length > 1" class="mt-3">
                        <label class="form-label" for="as-builder-ai-language">{{ t.aiLanguage }}</label>
                        <select id="as-builder-ai-language" v-model="language" class="form-select" :disabled="loading">
                            <option v-for="item in languages" :key="item.tag" :value="item.tag">{{ item.name }}</option>
                        </select>
                    </div>
                    <p class="form-text mt-3 mb-0">{{ t.aiPrivacy }}</p>
                </div>
                <div v-else class="modal-body p-3" data-step="outline">
                    <p class="mb-3">{{ t.aiOutlineHelp }}</p>
                    <ol class="as-builder-ai-outline list-unstyled m-0">
                        <li v-for="(item, index) in outline" :key="index" class="d-flex gap-2 align-items-start mb-2">
                            <span class="as-builder-ai-number" aria-hidden="true">{{ index + 1 }}</span>
                            <div class="flex-grow-1">
                                <input v-model="item.name" type="text" class="form-control form-control-sm mb-1" data-field="name" maxlength="80" :placeholder="t.aiSectionName" :aria-label="t.aiSectionName + ' ' + (index + 1)">
                                <textarea v-model="item.brief" class="form-control form-control-sm" data-field="brief" rows="2" maxlength="400" :placeholder="t.aiSectionBrief" :aria-label="t.aiSectionBrief + ' ' + (index + 1)"></textarea>
                            </div>
                            <div class="btn-group-vertical">
                                <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="up" :title="t.moveUp" :aria-label="t.moveUp" :disabled="index === 0" @click="move(index, -1)"><i class="fa-solid fa-chevron-up" aria-hidden="true"></i></button>
                                <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="down" :title="t.moveDown" :aria-label="t.moveDown" :disabled="index === outline.length - 1" @click="move(index, 1)"><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
                            </div>
                            <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="remove" :title="t.remove" :aria-label="t.remove" @click="outline.splice(index, 1)"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
                        </li>
                    </ol>
                    <button v-if="outline.length < 12" type="button" class="btn btn-sm btn-as btn-as-light mt-1" data-action="add" @click="add"><i class="fa-solid fa-plus me-1" aria-hidden="true"></i>{{ t.aiAddSection }}</button>
                </div>
                <div v-if="error !== ''" class="alert alert-danger rounded-0 m-0" role="alert">{{ error }}</div>
                <div class="modal-footer">
                    <span v-if="loading" class="me-auto" role="status"><span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>{{ t.aiOutlining }}</span>
                    <template v-if="step === 'prompt'">
                        <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="cancel" @click="close">{{ t.aiCancel }}</button>
                        <button type="button" class="btn btn-sm btn-as btn-as-primary" data-action="outline" :disabled="!canAsk" @click="suggest">{{ single ? t.aiSectionGenerate : t.aiOutline }}</button>
                    </template>
                    <template v-else>
                        <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="back" @click="back">&larr; {{ t.aiBack }}</button>
                        <button type="button" class="btn btn-sm btn-as btn-as-primary" data-action="generate" :disabled="sections.length === 0" @click="generate">{{ t.aiGenerate }}</button>
                    </template>
                </div>
            </div>
        </div>
    </div>
</template>
