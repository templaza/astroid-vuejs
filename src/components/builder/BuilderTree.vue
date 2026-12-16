<script setup>
// The structure of the layout as a list. It reaches every part of the layout, also the parts the
// page does not show (an empty section, a hidden element).
const emit = defineEmits(['select']);
const props = defineProps({
    items: { type: Array, default: () => [] },
    selected: { type: String, default: '' },
    text: { type: Object, default: () => ({}) }
});
</script>
<template>
    <nav class="as-builder-tree" :aria-label="props.text.structure">
        <h2 class="as-builder-side-title">{{ props.text.structure }}</h2>
        <p class="form-text px-3">{{ props.text.selectHint }}</p>
        <ul class="list-unstyled m-0">
            <li v-for="item in props.items" :key="item.path">
                <button type="button" class="as-builder-tree-item" :class="[`as-builder-tree-` + item.kind, { active: item.path === props.selected, 'is-hidden': !item.onPage }]" :style="{ paddingInlineStart: (0.75 + item.depth * 0.9) + 'rem' }" :aria-current="item.path === props.selected ? 'true' : null" @click="emit('select', item.path)">
                    <span class="as-builder-tree-kind">{{ item.label }}</span>
                    <span v-if="item.title !== ''" class="as-builder-tree-name text-truncate">{{ item.title }}</span>
                    <span v-if="!item.onPage" class="as-builder-tree-note">{{ props.text.hidden }}</span>
                </button>
            </li>
        </ul>
    </nav>
</template>
