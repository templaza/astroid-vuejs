<script setup>
import { useT } from "../../services/language.js";
const t = useT();
import {inject, onBeforeMount, onMounted, ref} from 'vue';
import ResponsiveToggle from "./ResponsiveToggle.vue";
const emit = defineEmits(['update:modelValue']);
const props = defineProps(['modelValue', 'field', 'alias']);
const devices = ['mobile', 'landscape_mobile', 'tablet', 'desktop', 'large_desktop', 'larger_desktop', 'global'];
const unitOptions = ['px', 'em', 'rem', 'pt', '%', 'Custom'];
const constant = inject('constant', {});
const currentDevice = ref('global');
const data = ref({
    'global' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
        'lock'      : false,
        'unit'      : 'px'
    },
    'larger_desktop' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
        'lock'      : false,
        'unit'      : 'px'
    },
    'large_desktop' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
        'lock'      : false,
        'unit'      : 'px'
    },
    'desktop' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
        'lock'      : false,
        'unit'      : 'px'
    },
    'tablet'  : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
        'lock'      : false,
        'unit'      : 'px'
    },
    'landscape_mobile'  : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
        'lock'      : false,
        'unit'      : 'px'
    },
    'mobile'  : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
        'lock'      : false,
        'unit'      : 'px'
    }
});
const placeholder = ref({
    'global' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
    },
    'larger_desktop' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
    },
    'large_desktop' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
    },
    'desktop' : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
    },
    'tablet'  : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
    },
    'landscape_mobile'  : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
    },
    'mobile'  : {
        'top'       : null,
        'right'     : null,
        'bottom'    : null,
        'left'      : null,
    }
});
const positions = ['top', 'right', 'bottom', 'left'];
let alias = {
    'top' : 'Top',
    'right' : 'Right',
    'bottom' : 'Bottom',
    'left' : 'Left'
};
onBeforeMount(()=>{
    if (typeof props.modelValue !== 'undefined' && props.modelValue !== '') {
        data.value = {
            ...data.value,
            ...JSON.parse(props.modelValue)
        };
    }
    if (typeof props.alias !== 'undefined') {
        alias = props.alias;
    }
})
const fieldChanged = ref(false);
onMounted(()=>{
    positions.forEach(position => {
        if (constant.astroid_legacy && (data.value.global[position] === null || data.value.global[position] === '')) {
            for (let i = devices.length - 1; i >= 0; i--) {
                const device = devices[i];
                if (data.value[device][position] && data.value[device][position] !== '') {
                    data.value.global[position] = data.value[device][position];
                    break;
                }
            }
        }
        updatePlaceholder(position);
    });
    emit('update:modelValue', JSON.stringify(data.value));
})
function updatePlaceholder(position) {
    let lastDevice = null;
    for (let i = devices.length - 1; i >= 0; i--) {
        const device = devices[i];
        placeholder.value[device][position] = lastDevice;
        if (data.value[device][position]) {
            lastDevice = data.value[device][position];
        }
    }
}
function changeDevice(device) {
    currentDevice.value = device;
}
function updateLock(device) {
    let lockValue = null;
    positions.every(position => {
        if (data.value[device][position]) {
            lockValue = data.value[device][position];
            return false;
        }
        return true;
    });
    positions.forEach(position => {
        data.value[device][position] = lockValue;
        updatePlaceholder(position);
    });
    emit('update:modelValue', JSON.stringify(data.value));
}
function updateData(device, position) {
    updatePlaceholder(position);
    if (data.value[device].lock === true) {
        positions.forEach(pos => {
            if (pos !== position) {
                data.value[device][pos] = data.value[device][position];
                updatePlaceholder(pos);
            }
        });
    }
    emit('update:modelValue', JSON.stringify(data.value));
}
function updateUnit() {
    emit('update:modelValue', JSON.stringify(data.value));
}
</script>
<template>
    <div class="row g-3 justify-content-between">
        <div class="col col-auto">
            <div v-for="device in devices" v-show="currentDevice===device" class="input-group input-group-sm">
                <div class="input-group-text">
                    <input type="checkbox"  class="btn-check" v-model="data[device].lock" @change="updateLock(device)" :id="props.field.input.id+`-lock-`+device" autocomplete="off">
                    <label class="spacing-lock" :for="props.field.input.id+`-lock-`+device" :title="t('ASTROID_MANAGER_LINK_VALUES', 'Use the same value for all sides')"><i class="fas" aria-hidden="true" :class="{ 
                        'fa-unlock ': data[device].lock === false,
                        'fa-lock' : data[device].lock === true
                    }"></i><span class="visually-hidden">{{ t('ASTROID_MANAGER_LINK_VALUES', 'Use the same value for all sides') }}</span></label>
                </div>
                <select class="form-select" v-model="data[device].unit" :id="props.field.input.id+`-unit-`+device" :aria-label="t('ASTROID_MANAGER_UNIT', 'Unit')" :title="t('ASTROID_MANAGER_UNIT', 'Unit')" @change="updateUnit">
                    <option v-for="unit in unitOptions">{{ unit }}</option>
                </select>
            </div>
        </div>
        <div class="col col-auto">
            <ResponsiveToggle v-model="currentDevice" :fieldChanged="fieldChanged" @update:statusField="status => (fieldChanged = status)"/>
        </div>
    </div>
    <div v-for="device in devices" class="mt-2" v-show="currentDevice===device">
        <div class="input-group">
            <input v-for="position in positions" v-model="data[device][position]" @input="updateData(device, position)" type="text" class="form-control" :aria-label="alias[position] || position" :placeholder="placeholder[device][position]">
        </div>
        <div class="row">
            <div v-for="position in positions" class="col text-center form-text">{{ alias[position] }}</div>
        </div>
    </div>
    <input
        :id="props.field.input.id"
        :name="props.field.input.name"
        :value="modelValue"
        type="hidden"
    />
</template>