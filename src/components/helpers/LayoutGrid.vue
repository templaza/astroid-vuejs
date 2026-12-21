<script setup>
import { onMounted, ref } from 'vue';
import { useT } from "../../services/language.js";
const t = useT();
const emit = defineEmits(['update:closeElement', 'update:saveElement']);
// sublayouts: sub layouts that can take the place of a new section (the Front-end Builder offers
// them when a section is added); choosing one is answered with that sub layout instead of a grid.
// aiLabel: the name of the button that has the AI write the new section (Front-end Builder); it
// is answered with { type: 'ai' }.
const props = defineProps(['element', 'sublayouts', 'sublayoutsTitle', 'aiLabel', 'aiBadge']);
const grids = [
    [12],
    [10, 2],
    [9, 3],
    [8, 4],
    [7, 5],
    [6, 6],
    [4, 4, 4],
    [3, 6, 3],
    [2, 6, 4],
    [3, 3, 3, 3],
    [2, 2, 2, 2, 2, 2]
]

const id = ref(null)
onMounted(() => {
    if (typeof props.element !== 'undefined') {
        id.value = props.element.id;
    }
})

function chooseGrid(grid) {
    if (grid[0] === 0) {
        let resp = window.prompt("Please enter custom grid size (eg. 2+3+6+1)");
        emit('update:saveElement', resp.split('+'))
    } else {
        emit('update:saveElement', grid);
    }
}
</script>
<template>
    <div class="astroid-modal modal d-block" tabindex="-1" @click.self="emit('update:closeElement', id)">
        <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">{{ t('ASTROID_MANAGER_SELECT_GRID_LAYOUT', 'Select a Grid Layout') }}</h5>
                    <button type="button" class="btn-close" :aria-label="t('JCLOSE', 'Close')" @click="emit('update:closeElement', id)"></button>
                </div>

                <div class="modal-body p-3">
                    <div v-if="props.aiLabel" class="mb-3">
                        <button type="button" class="btn btn-sm btn-as btn-as-primary" data-choice="ai" @click="emit('update:saveElement', { type: 'ai' })"><i class="fa-solid fa-wand-magic-sparkles me-1" aria-hidden="true"></i>{{ props.aiLabel }}<span v-if="props.aiBadge" class="badge text-bg-warning ms-2">{{ props.aiBadge }}</span></button>
                    </div>
                    <div class="row row-cols-4 g-4">
                        <div v-for="grid in grids">
                            <div class="row g-1 astroid-grid" @click="chooseGrid(grid)">
                                <div v-for="col in grid" :class="`col-`+col">
                                    <div class="border py-5 text-center astroid-grid-column">
                                        {{ col }}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="astroid-grid" @click="chooseGrid([0])">
                            <div class="border py-5 text-center astroid-grid-column">
                                Custom
                            </div>
                        </div>
                    </div>
                    <div v-if="Array.isArray(props.sublayouts) && props.sublayouts.length" class="astroid-grid-sublayouts mt-4" data-list="sublayouts">
                        <h5 class="mb-3">{{ props.sublayoutsTitle || t('ASTROID_MANAGER_SUBLAYOUTS', 'Sub layouts') }}</h5>
                        <div class="row row-cols-xl-4 row-cols-lg-3 row-cols-2 g-3">
                            <div v-for="sublayout in props.sublayouts" :key="sublayout.name">
                                <div class="addon-block card card-default card-body align-items-center justify-content-center" data-choice="sublayout" :data-name="sublayout.name" @click="emit('update:saveElement', sublayout)">
                                    <img v-if="sublayout.thumbnail" class="img-fluid" :src="sublayout.thumbnail" :alt="sublayout.title">
                                    <i v-else class="fa-2x mb-2 text-body-tertiary as-icon as-icon-layers"></i>
                                    <div class="form-text">{{ sublayout.title }}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>