<script setup>
import {onMounted, onUpdated, reactive, ref, inject, onUnmounted} from 'vue';
import { ColorPicker } from 'vue-color-kit'
import { useT } from "../../services/language.js";
const t = useT();

const emit = defineEmits(['update:modelValue']);
const props = defineProps({
    modelValue: { type: String, default: '' },
    field: { type: Object, default: null },
    colorMode: { type: Number, default: 0 }
});
const theme = inject('theme', 'light');

onMounted(() => {
    if (props.modelValue.trim() !== '') {
        try {
            const tmp = JSON.parse(props.modelValue);
            _color.light    = tmp.light;
            _color.dark     = tmp.dark;
        } catch (e) {
            _color.light = props.modelValue;
            _color.dark = props.modelValue;
        }
    }
    _currentColorMode.value = props.colorMode === 2 ? 'dark' : 'light';
    document.addEventListener('click', handleClickOutside);
})
onUnmounted(() => {
    document.removeEventListener('click', handleClickOutside);
});
onUpdated(()=>{
    try {
        if (!!props.modelValue) {
            let tmp = JSON.parse(props.modelValue);
            _color.light = tmp.light;
            _color.dark = tmp.dark;
        }
    } catch (e) {
        _color.light = props.modelValue;
        _color.dark = props.modelValue;
    }
})
const handleClickOutside = function(event) {
    const elem          = document.getElementById(props.field.input.id+'-colorpicker');
    const circle_light  = document.getElementById(props.field.input.id+'-colorcircle-light');
    const circle_dark   = document.getElementById(props.field.input.id+'-colorcircle-dark');
    if (_showColorPicker.value === true) {
        if (
            elem
            && !elem.contains(event.target)
            && (
                (circle_light && !circle_light.contains(event.target) && _currentColorMode.value === 'light')
                || (circle_dark && !circle_dark.contains(event.target) && _currentColorMode.value === 'dark')
            )
        ) {
            _showColorPicker.value = false;
        }
    }
};
const _color = reactive({
    light: '',
    dark: ''
})
const _showColorPicker = ref(false);
const _currentColor = ref('#59c7f9');
const _currentColorMode = ref('light');

function showColorPicker(colorMode) {
    _currentColor.value     = _color[colorMode];
    _currentColorMode.value = colorMode;
    _showColorPicker.value  = true;
}

function toggleColorPicker(colorMode) {
    if (_showColorPicker.value && _currentColorMode.value === colorMode) {
        _showColorPicker.value = false;
        return;
    }
    showColorPicker(colorMode);
}

// Opaque colors are shown as hex, anything else as it is stored
function formatColor(color) {
    if (typeof color !== 'string' || color.trim() === '') {
        return t('ASTROID_MANAGER_NOT_SET', 'Not set');
    }
    const match = color.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/i);
    if (match) {
        const alpha = typeof match[4] === 'undefined' ? 1 : parseFloat(match[4]);
        const hex = '#' + [match[1], match[2], match[3]].map(value => Math.min(255, parseInt(value, 10)).toString(16).padStart(2, '0')).join('').toUpperCase();
        return alpha >= 1 ? hex : hex + ' · ' + Math.round(alpha * 100) + '%';
    }
    return color.charAt(0) === '#' ? color.toUpperCase() : color;
}

function chipTitle(colorMode) {
    const label = typeof props.field.label === 'string' ? props.field.label.replace(/<[^>]*>/g, '').trim() : '';
    const mode = props.colorMode === 1 ? ' (' + (colorMode === 'dark' ? t('ASTROID_MANAGER_DARK', 'Dark') : t('ASTROID_MANAGER_LIGHT', 'Light')) + ')' : '';
    return (label !== '' ? label : t('ASTROID_MANAGER_COLOR', 'Color')) + mode + ': ' + formatColor(_color[colorMode]);
}

function updateColor(color) {
    try {
        if (!!props.modelValue) {
            let tmp = JSON.parse(props.modelValue);
            tmp[_currentColorMode.value] = color;
            emit('update:modelValue', JSON.stringify(tmp));
        } else {
            let tmp = {'light': '', 'dark': ''};
            tmp[_currentColorMode.value] = color;
            emit('update:modelValue', JSON.stringify(tmp));
        }
    } catch (e) {
        const tmp = {'light': color, 'dark': color};
        emit('update:modelValue', JSON.stringify(tmp));
    }
}

function changeColor(color) {
    const { r, g, b, a } = color.rgba;
    if (r === 0, g === 0, b === 0, a === 0) {
        _color[_currentColorMode.value] = '';
    } else {
        _color[_currentColorMode.value] = `rgba(${r}, ${g}, ${b}, ${a})`;
    }
    updateColor(_color[_currentColorMode.value]);
}

function copyColor(from) {
    if (from === 'light') {
        _color.dark = _color.light;
    } else {
        _color.light = _color.dark;
    }
    emit('update:modelValue', JSON.stringify(_color));
}
</script>
<template>
    <div class="as-color-field" :class="{'is-dual': props.colorMode === 1}">
        <button v-if="props.colorMode === 1 || props.colorMode === 0" type="button" class="as-color-chip" :class="{'active': _showColorPicker && _currentColorMode === 'light'}"
                :id="props.field.input.id+`-colorcircle-light`" :title="chipTitle('light')" :aria-label="chipTitle('light')" :aria-expanded="_showColorPicker && _currentColorMode === 'light'" @click="toggleColorPicker('light')">
            <span class="as-color-swatch"><span :style="{'background-color': _color.light}"></span></span>
            <span class="as-color-text">
                <span v-if="props.colorMode === 1" class="as-color-mode"><i class="fa-solid fa-sun" aria-hidden="true"></i>{{ t('ASTROID_MANAGER_LIGHT', 'Light') }}</span>
                <span class="as-color-value" :class="{'is-empty': !_color.light}">{{ formatColor(_color.light) }}</span>
            </span>
        </button>
        <div v-if="props.colorMode === 1" class="as-color-copy" role="group" :aria-label="t('ASTROID_MANAGER_COPY_COLOR', 'Copy Color')">
            <button type="button" :title="t('ASTROID_MANAGER_COPY_THE_DARK_COLOR_TO_LIGHT', 'Copy the dark color to light')" :aria-label="t('ASTROID_MANAGER_COPY_THE_DARK_COLOR_TO_LIGHT', 'Copy the dark color to light')" @click.prevent="copyColor('dark')"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button>
            <button type="button" :title="t('ASTROID_MANAGER_COPY_THE_LIGHT_COLOR_TO_DARK', 'Copy the light color to dark')" :aria-label="t('ASTROID_MANAGER_COPY_THE_LIGHT_COLOR_TO_DARK', 'Copy the light color to dark')" @click.prevent="copyColor('light')"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
        </div>
        <button v-if="props.colorMode === 1 || props.colorMode === 2" type="button" class="as-color-chip" :class="{'active': _showColorPicker && _currentColorMode === 'dark'}"
                :id="props.field.input.id+`-colorcircle-dark`" :title="chipTitle('dark')" :aria-label="chipTitle('dark')" :aria-expanded="_showColorPicker && _currentColorMode === 'dark'" @click="toggleColorPicker('dark')">
            <span class="as-color-swatch"><span :style="{'background-color': _color.dark}"></span></span>
            <span class="as-color-text">
                <span v-if="props.colorMode === 1" class="as-color-mode"><i class="fa-solid fa-moon" aria-hidden="true"></i>{{ t('ASTROID_MANAGER_DARK', 'Dark') }}</span>
                <span class="as-color-value" :class="{'is-empty': !_color.dark}">{{ formatColor(_color.dark) }}</span>
            </span>
        </button>
    </div>
    <input type="hidden" :name="props.field.input.name" :id="props.field.input.id" :value="modelValue" />
    <ColorPicker v-if="_showColorPicker"
        :theme="theme"
        :color="_currentColor"
        :sucker-hide="true"
        :sucker-canvas="null"
        :sucker-area="[]"
        :id="props.field.input.id+`-colorpicker`"
        @changeColor="changeColor"
    />
</template>