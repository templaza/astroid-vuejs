<script setup>
import { computed, inject } from 'vue';
import draggable from 'vuedraggable';

// One level of the structure list: the sections of the layout, the rows of a section, the columns
// of a row or the elements of a column. A part is dragged by its handle, within its own level:
// an element from column to column, a row from section to section.
const props = defineProps({
    node: { type: Object, required: true },   // the layout, a section, a row or a column
    path: { type: String, default: '' },      // the path of that node ("" for the layout)
    depth: { type: Number, default: 0 }
});
const tree = inject('builderTree');
const LISTS = ['sections', 'rows', 'cols', 'elements'];
const KINDS = ['section', 'row', 'column', 'element'];
const name = computed(() => LISTS[props.depth]);
const kind = computed(() => KINDS[props.depth]);
// The builder makes sure every part has its list before the tree is shown.
const list = computed(() => props.node[name.value]);

// Older layouts repeat ids or have none: give every part a key of its own.
const keys = tree.keys;
function keyOf(item) {
    if (!keys.map.has(item)) {
        keys.map.set(item, ++keys.last);
    }
    return keys.map.get(item);
}
function pathOf(index) {
    return props.path === '' ? String(index) : props.path + '/' + index;
}
// See .is-dragging-element in builder.scss.
function onStart(event) {
    event.from.closest('.as-builder-tree').classList.toggle('is-dragging-element', props.depth === 3);
}
function onEnd(event) {
    event.from.closest('.as-builder-tree').classList.remove('is-dragging-element');
    if (event.from === event.to && event.oldIndex === event.newIndex) {
        return;
    }
    const parent = event.to.getAttribute('data-parent') || '';
    tree.act('moved', parent === '' ? String(event.newIndex) : parent + '/' + event.newIndex);
}
</script>
<template>
    <draggable
        class="as-builder-tree-list"
        :class="`as-builder-tree-level-` + props.depth"
        tag="ul"
        :list="list"
        :group="{ name: `as-builder-` + name }"
        handle=".as-builder-tree-handle"
        ghost-class="as-builder-tree-ghost"
        :item-key="keyOf"
        :animation="120"
        :data-parent="props.path"
        :data-empty="props.depth === 3 ? tree.text.emptyColumn : null"
        @start="onStart"
        @end="onEnd"
    >
        <template #item="{ element, index }">
            <li>
                <div class="as-builder-tree-row" :data-path="pathOf(index)" :class="{ active: pathOf(index) === tree.selected.value, 'is-off': props.depth === 3 && element.state === 0 }" :style="{ paddingInlineStart: (0.25 + props.depth * 0.9) + 'rem' }">
                    <span class="as-builder-tree-handle" :title="tree.text.drag" aria-hidden="true"><i class="fa-solid fa-grip-vertical"></i></span>
                    <button v-if="props.depth === 0" type="button" class="as-builder-tree-fold" data-action="fold" :title="tree.text.toggleSection" :aria-label="tree.text.toggleSection" :aria-expanded="tree.isFolded(element) ? 'false' : 'true'" @click="tree.fold(element, !tree.isFolded(element))"><i :class="tree.isFolded(element) ? 'fa-solid fa-caret-right' : 'fa-solid fa-caret-down'" aria-hidden="true"></i></button>
                    <button type="button" class="as-builder-tree-item" :class="[`as-builder-tree-` + kind, { active: pathOf(index) === tree.selected.value, 'is-hidden': !tree.onPage.value[pathOf(index)] }]" :aria-current="pathOf(index) === tree.selected.value ? 'true' : null" @click="tree.act('select', pathOf(index))">
                        <span class="as-builder-tree-kind">{{ tree.labelOf(pathOf(index), element) }}</span>
                        <span v-if="tree.titleOf(element) !== ''" class="as-builder-tree-name text-truncate">{{ tree.titleOf(element) }}</span>
                    </button>
                    <span v-if="!tree.onPage.value[pathOf(index)]" class="as-builder-tree-note">{{ tree.text.hidden }}</span>
                    <span class="as-builder-tree-actions">
                        <button v-if="props.depth === 0" type="button" class="as-builder-tree-action as-builder-tree-plus" data-action="add-row" :title="tree.text.addRow" :aria-label="tree.text.addRow" @click="tree.act('addRow', pathOf(index))"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
                        <button v-if="props.depth === 1" type="button" class="as-builder-tree-action" data-action="grid" :title="tree.text.editColumns" :aria-label="tree.text.editColumns" @click="tree.act('grid', pathOf(index))"><i class="fa-solid fa-table-columns" aria-hidden="true"></i></button>
                        <button v-if="props.depth === 2" type="button" class="as-builder-tree-action as-builder-tree-plus" data-action="add-element" :title="tree.text.addElement" :aria-label="tree.text.addElement" @click="tree.act('addElement', pathOf(index))"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
                        <button v-if="props.depth === 3" type="button" class="as-builder-tree-action" data-action="toggle" :title="tree.text.toggle" :aria-label="tree.text.toggle" :aria-pressed="element.state === 0 ? 'false' : 'true'" @click="tree.act('toggle', pathOf(index))"><i :class="element.state === 0 ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'" aria-hidden="true"></i></button>
                        <button v-if="props.depth !== 2 && tree.canDuplicate(pathOf(index), element)" type="button" class="as-builder-tree-action" data-action="duplicate" :title="tree.text.duplicate" :aria-label="tree.text.duplicate" @click="tree.act('duplicate', pathOf(index))"><i class="fa-solid fa-copy" aria-hidden="true"></i></button>
                        <button v-if="props.depth !== 2" type="button" class="as-builder-tree-action as-builder-tree-remove" data-action="remove" :title="tree.text.remove" :aria-label="tree.text.remove" @click="tree.act('remove', pathOf(index))"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button>
                    </span>
                </div>
                <BuilderTreeList v-if="props.depth < 3" v-show="props.depth > 0 || !tree.isFolded(element)" :node="element" :path="pathOf(index)" :depth="props.depth + 1" />
                <button v-if="props.depth === 2 && element.elements.length === 0" type="button" class="as-builder-tree-fill" data-action="fill-column" @click="tree.act('addElement', pathOf(index))"><i class="fa-solid fa-plus me-1" aria-hidden="true"></i>{{ tree.text.addElement }}</button>
            </li>
        </template>
    </draggable>
</template>
