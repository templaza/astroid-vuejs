<script setup>
import {computed, inject, onBeforeMount, onMounted, onUnmounted, ref} from 'vue';
import { ColorPicker } from 'vue-color-kit'
import { useT } from "../../services/language.js";
const t = useT();
const theme = inject('theme', 'light');
const emit = defineEmits(['update:modelValue']);
const props = defineProps(['modelValue', 'field']);
const _showColorPicker = ref(false);
const _currentColor = ref('#59c7f9');
const _currentColorMode = ref('start');
const gradient = ref({
    'type' : 'linear',
    'start': '',
    'stop' : '',
    'start_pos' : 0,
    'stop_pos' : 100,
    'angle': 0,
    'position' : 'at center center'
});
onBeforeMount(()=>{
    if (typeof props.modelValue !== 'undefined' && props.modelValue !== '') {
        gradient.value = {
            ...gradient.value,
            ...JSON.parse(props.modelValue)
        };
    }
})
onMounted(()=>{
    document.addEventListener('click', handleClickOutside);
})
onUnmounted(() => {
    document.removeEventListener('click', handleClickOutside);
});
const handleClickOutside = function(event) {
    const elem          = document.getElementById(props.field.input.id+'-colorpicker');
    const circle_start  = document.getElementById(props.field.input.id+'-colorcircle-start');
    const circle_stop   = document.getElementById(props.field.input.id+'-colorcircle-stop');
    if (_showColorPicker.value === true) {
        if (
            elem
            && !elem.contains(event.target)
            && (
                (circle_start && !circle_start.contains(event.target) && _currentColorMode.value === 'start')
                || (circle_stop && !circle_stop.contains(event.target) && _currentColorMode.value === 'stop')
            )
        ) {
            _showColorPicker.value = false;
        }
    }
};
function showColorPicker(color) {
    _currentColorMode.value = color;
    _currentColor.value = gradient.value[_currentColorMode.value];
    _showColorPicker.value = true;
}
function changeColor(color) {
    const { r, g, b, a } = color.rgba;
    gradient.value[_currentColorMode.value] = `rgba(${r}, ${g}, ${b}, ${a})`;
}
const getGradientStyle = computed(() => {
    emit('update:modelValue', JSON.stringify(gradient.value));
    if (gradient.value.type === 'linear') {
        return gradient.value.type+'-gradient('+gradient.value.angle+'deg, '+gradient.value.start+' '+gradient.value.start_pos+'%, '+gradient.value.stop+' '+gradient.value.stop_pos+'%)';
    } else {
        return gradient.value.type+'-gradient('+gradient.value.position+', '+gradient.value.start+' '+gradient.value.start_pos+'%, '+gradient.value.stop+' '+gradient.value.stop_pos+'%)';
    }
})
</script>
<template>
    <div class="gradient-preview mb-3">
        <div class="gradient" :style="{'background': getGradientStyle}"></div>
    </div>
    <div class="color-picker mb-3">
        <div class="astroid-color row" style="max-width: 210px;">
            <div class="col-4 text-center">
                <i class="border astroid-color-picker fas fa-circle fa-3x" :id="props.field.input.id+`-colorcircle-start`" :style="{'color': gradient.start}" @click="showColorPicker('start')" role="button" tabindex="0" :aria-label="t('ASTROID_MANAGER_START_COLOR', 'Start color')" :title="t('ASTROID_MANAGER_START_COLOR', 'Start color')" @keydown.enter.prevent="showColorPicker('start')" @keydown.space.prevent="showColorPicker('start')"></i>
            </div>
            <div class="col text-center py-3">
                <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </div>
            <div class="col-4 text-center">
                <i class="border astroid-color-picker fas fa-circle fa-3x" :id="props.field.input.id+`-colorcircle-stop`" :style="{'color': gradient.stop}" @click="showColorPicker('stop')" role="button" tabindex="0" :aria-label="t('ASTROID_MANAGER_STOP_COLOR', 'Stop color')" :title="t('ASTROID_MANAGER_STOP_COLOR', 'Stop color')" @keydown.enter.prevent="showColorPicker('stop')" @keydown.space.prevent="showColorPicker('stop')"></i>
            </div>
        </div>
        <div v-if="_showColorPicker" class="row">
            <div class="col-auto">
                <div class="position-relative">
                    <a href="#" @click.prevent="_showColorPicker = false" class="link-body-emphasis position-absolute top-0 start-100 translate-middle" :title="t('ASTROID_MANAGER_CLOSE', 'Close')" :aria-label="t('ASTROID_MANAGER_CLOSE', 'Close')"><i class="fa-solid fa-circle-xmark fa-xl" aria-hidden="true"></i></a>
                    <ColorPicker
                        :theme="theme"
                        :color="_currentColor"
                        :sucker-hide="true"
                        :sucker-canvas="null"
                        :sucker-area="[]"
                        :id="props.field.input.id+`-colorpicker`"
                        @changeColor="changeColor"
                    />
                </div>
            </div>
        </div>
    </div>
    <div class="gradient-start-stop-position mb-3">
        <div class="row row-cols-2">
            <div>
                <label :for="props.field.input.id+`-gradient-start-pos`" class="form-label form-text">{{ t('ASTROID_MANAGER_START_COLOR_POSITION', 'Start Color Position') }}: {{ gradient.start_pos }}%</label>
                <input type="range" v-model="gradient.start_pos" :id="props.field.input.id+`-gradient-start-pos`" class="form-range" min="0" max="100">
            </div>
            <div>
                <label :for="props.field.input.id+`-gradient-stop-pos`" class="form-label form-text">{{ t('ASTROID_MANAGER_STOP_COLOR_POSITION', 'Stop Color Position') }}: {{ gradient.stop_pos }}%</label>
                <input type="range" v-model="gradient.stop_pos" :id="props.field.input.id+`-gradient-stop-pos`" class="form-range" min="0" max="100">
            </div>
        </div>
    </div>
    <div class="gradient-type">
        <div class="row row-cols-2">
            <div>
                <label :for="props.field.input.id+`-gradient-type`" class="form-label form-text">{{ t('ASTROID_MANAGER_GRADIENT_TYPE', 'Gradient Type') }}</label>
                <select v-model="gradient.type" :id="props.field.input.id+`-gradient-type`" class="form-select">
                    <option value="linear">{{ t('ASTROID_MANAGER_LINEAR', 'Linear') }}</option>
                    <option value="radial">{{ t('ASTROID_MANAGER_RADIAL', 'Radial') }}</option>
                </select>
            </div>
            <div>
                <div class="gradient-angle" v-if="gradient.type === `linear`">
                    <label :for="props.field.input.id+`-gradient-angle`" class="form-label form-text">{{ t('ASTROID_MANAGER_GRADIENT_ANGLE', 'Gradient Angle') }}: {{ gradient.angle }}°</label>
                    <input type="range" v-model="gradient.angle" :id="props.field.input.id+`-gradient-angle`" class="form-range" min="0" max="360">
                </div>
                <div class="gradient-position" v-else-if="gradient.type === `radial`">
                    <label :for="props.field.input.id+`-gradient-position`" class="form-label form-text">{{ t('ASTROID_MANAGER_GRADIENT_POSITION', 'Gradient Position') }}</label>
                    <select v-model="gradient.position" :id="props.field.input.id+`-gradient-position`" class="form-select">
                        <option value="at center top">{{ t('ASTROID_MANAGER_TOP_CENTER', 'Top Center') }}</option>
                        <option value="at left top">{{ t('ASTROID_MANAGER_TOP_LEFT', 'Top Left') }}</option>
                        <option value="at right top">{{ t('ASTROID_MANAGER_TOP_RIGHT', 'Top Right') }}</option>
                        <option value="at center center">{{ t('ASTROID_MANAGER_CENTER_CENTER', 'Center Center') }}</option>
                        <option value="at left center">{{ t('ASTROID_MANAGER_LEFT_CENTER', 'Left Center') }}</option>
                        <option value="at right center">{{ t('ASTROID_MANAGER_RIGHT_CENTER', 'Right Center') }}</option>
                        <option value="at center bottom">{{ t('ASTROID_MANAGER_BOTTOM_CENTER', 'Bottom Center') }}</option>
                        <option value="at left bottom">{{ t('ASTROID_MANAGER_BOTTOM_LEFT', 'Bottom Left') }}</option>
                        <option value="at right bottom">{{ t('ASTROID_MANAGER_BOTTOM_RIGHT', 'Bottom Right') }}</option>
                    </select>
                </div>
            </div>
        </div>
    </div>
    
    <input
        :id="props.field.input.id"
        :name="props.field.input.name"
        :value="modelValue"
        type="hidden"
    />
</template>