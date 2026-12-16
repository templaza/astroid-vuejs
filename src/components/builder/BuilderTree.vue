<script setup>
import { inject } from 'vue';
import BuilderTreeList from './BuilderTreeList.vue';

// The structure of the layout. It reaches every part, also those the page does not show (an
// empty section, a hidden element), and it is where parts are added, copied, removed and moved.
const props = defineProps({
    layout: { type: Object, required: true }
});
const tree = inject('builderTree');
</script>
<template>
    <nav class="as-builder-tree" :aria-label="tree.text.structure">
        <h2 class="as-builder-side-title">{{ tree.text.structure }}</h2>
        <p class="form-text px-3">{{ tree.text.selectHint }}</p>
        <BuilderTreeList :node="props.layout" path="" :depth="0" />
        <div class="as-builder-tree-add">
            <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="add-section" @click="tree.act('addSection', '')"><i class="fa-solid fa-plus me-1" aria-hidden="true"></i>{{ tree.text.addSection }}</button>
        </div>
    </nav>
</template>
