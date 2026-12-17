<script setup>
import { inject } from 'vue';
import BuilderTreeList from './BuilderTreeList.vue';

// The structure of the layout. It reaches every part, also those the page does not show (an
// empty section, a hidden element), and it is where parts are added, copied, removed and moved.
const props = defineProps({
    layout: { type: Object, required: true },
    allFolded: { type: Boolean, default: false }
});
const emit = defineEmits(['fold-all']);
const tree = inject('builderTree');
</script>
<template>
    <nav class="as-builder-tree" :aria-label="tree.text.structure">
        <div class="as-builder-tree-head">
            <p class="form-text m-0">{{ tree.text.selectHint }}</p>
            <button type="button" class="as-builder-tree-action" data-action="fold-all" :title="props.allFolded ? tree.text.expandAll : tree.text.collapseAll" :aria-label="props.allFolded ? tree.text.expandAll : tree.text.collapseAll" @click="emit('fold-all', !props.allFolded)"><i :class="props.allFolded ? 'fa-solid fa-angles-down' : 'fa-solid fa-angles-up'" aria-hidden="true"></i></button>
        </div>
        <BuilderTreeList :node="props.layout" path="" :depth="0" />
        <div class="as-builder-tree-add">
            <button type="button" class="btn btn-sm btn-as btn-as-light" data-action="add-section" @click="tree.act('addSection', '')"><i class="fa-solid fa-plus me-1" aria-hidden="true"></i>{{ tree.text.addSection }}</button>
        </div>
    </nav>
</template>
