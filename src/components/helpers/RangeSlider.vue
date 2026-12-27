<script setup>
import { computed } from 'vue';

const emit = defineEmits(['update:modelValue']);
// inherited: the value that applies while the field is empty, only shown by the slider
const props = defineProps(['modelValue', 'inherited', 'min', 'max', 'step']);

const position = computed(() => {
    for (const value of [props.modelValue, props.inherited]) {
        const number = parseFloat(value);
        if (!Number.isNaN(number)) {
            return number;
        }
    }
    // Without a value a browser puts the slider in the middle, which looks like a setting
    return props.min ?? 0;
});

// A browser that restores a tab (Firefox) sets every slider and sends input events for them.
// Only take over what the user does, or sliders of empty fields save a value nobody chose.
let used = false;

function markUsed() {
    used = true;
}

function onInput(event) {
    if (used || document.activeElement === event.target) {
        emit('update:modelValue', event.target.value);
    }
}
</script>
<template>
    <input type="range" class="form-range" :min="props.min" :max="props.max" :step="props.step" :value="position"
           @pointerdown="markUsed" @touchstart.passive="markUsed" @keydown="markUsed" @input="onInput">
</template>
