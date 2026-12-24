<script setup>
import { computed, onMounted, onUpdated, ref, watch } from 'vue';
import { askConfirm } from "../../services/dialog.js";
import { ColorPicker } from 'vue-color-kit'
import draggable from "vuedraggable";
import { useT } from "../../services/language.js";
const t = useT();
const emit = defineEmits(['update:modelValue']);
const props = defineProps(['modelValue', 'field']);
const socialSearch = ref('');
const filterSocial = computed(() => {
    let tmp = [];
    props.field.input.options.forEach(element => {
        if (socialSearch.value === '' || (element.title.toLowerCase().includes(socialSearch.value.toLowerCase()))) {
            tmp.push(element);
        }
    });
    return tmp;
});
const list = ref([]);
function isEmpty(val) {
    return val === '' || val === null || val === undefined;
}

onMounted(() => {
    list.value = isEmpty(props.modelValue) ? [] : JSON.parse(props.modelValue);
});

onUpdated(() => {
    if (!isEmpty(props.modelValue) && props.modelValue !== JSON.stringify(list.value)) {
        list.value = JSON.parse(props.modelValue);
    }
});
const list_text = computed(() => {
  return JSON.stringify(list.value);
})
watch(list_text, (newText) => {
    if (newText !== props.modelValue) {
        emit('update:modelValue', newText);
    }
})
async function removeAt(idx) {
    if (await askConfirm(t('ASTROID_MANAGER_REMOVE_SOCIAL_CONFIRM', 'Remove this social profile?'), { confirmText: t('ASTROID_MANAGER_REMOVE', 'Remove'), danger: true })) {
        list.value.splice(idx, 1);
    }
}
const customSocial = {
    title   : 'My Social Link',
    link    : '#',
    icons   : [],
    color   : 'rgb(42, 99, 156)',
    enabled : false,
    icon    : '',
    id      : ''
}
function addSocial(item){
    const sec = Date.now() * 1000 + Math.random() * 1000;
    const newItem = {
        title   : item.title,
        link    : item.link,
        icons   : item.icons,
        color   : item.color,
        enabled : false,
        icon    : item.icon,
        id      : sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000)
    }
    list.value.push(newItem);
    _showColorPicker.value[newItem.id] = false;
}
const _showColorPicker = ref({});
function showColorPicker(id) {
    _showColorPicker.value[id]  = true;
}
</script>
<template>
    <textarea class="d-none" :id="props.field.input.id" :name="props.field.input.name" v-text="modelValue"></textarea>
    <div class="row g-4 astroid-socialprofiles">
        <div class="col-lg-8 col-xl-9">
            <div v-if="list.length === 0" class="as-social-empty text-body-secondary text-center border rounded-3 px-3 py-4 mb-4">
                <i class="fa-solid fa-share-nodes fa-lg mb-2 d-block" aria-hidden="true"></i>
                {{ t('ASTROID_MANAGER_NO_SOCIAL_PROFILES', 'No social profiles yet. Pick a brand from the list or add a custom profile.') }}
            </div>
            <draggable 
                v-model="list" 
                class="astroid-profile row row-cols-1 g-4"
                handle=".item-move"
                item-key="id">
                <template #item="{element, index}">
                    <div>
                        <div class="card card-default">
                            <div class="card-header d-flex justify-content-between align-items-center">
                                <span>
                                    <i class="me-2" :class="element.icon" :style="{'color': element.color}"></i>{{ element.title }}
                                </span>
                                <span>
                                    <i class="item-move fa-solid fa-up-down me-3" :title="t('ASTROID_MANAGER_DRAG_TO_REORDER', 'Drag to reorder')"></i>
                                    <a href="#" class="link-danger" :title="t('ASTROID_MANAGER_REMOVE', 'Remove')" :aria-label="t('ASTROID_MANAGER_REMOVE', 'Remove') + ' ' + element.title" @click.prevent="removeAt(index)"><i class="fas fa-trash-alt" aria-hidden="true"></i></a>
                                </span>
                            </div>
                            <div class="card-body">
                                <div class="row g-2 mb-2">
                                    <div class="col-sm-4">
                                        <label v-if="element.title === 'WhatsApp'" class="form-label" :for="`astroid_profile_link`+index">{{ props.field.input.lang.astroid_mobile_number }}</label>
                                        <label v-else-if="element.title === 'Telegram'" class="form-label" :for="`astroid_profile_link`+index">{{ props.field.input.lang.astroid_username }}</label>
                                        <label v-else-if="element.title === 'Skype'" class="form-label" :for="`astroid_profile_link`+index">{{ props.field.input.lang.astroid_skype_id }}</label>
                                        <label v-else class="form-label" :for="`astroid_profile_link`+index">{{ props.field.input.lang.astroid_link }}</label>
                                    </div>
                                    <div class="col-sm-8">
                                        <input v-model="element.link" type="text" class="form-control" :id="`astroid_profile_link`+index">
                                    </div>
                                </div>
                                <div v-if="element.icons.length === 0" class="row g-2">
                                    <div class="col-sm-4">
                                        <label class="form-label" :for="`astroid_profile_icon_class`+index">{{ props.field.input.lang.astroid_icon_class }}</label>
                                    </div>
                                    <div class="col-sm-8">
                                        <input v-model="element.icon" type="text" class="form-control" :id="`astroid_profile_icon_class`+index">
                                    </div>
                                    <div class="col-sm-4">
                                        <label class="form-label" :for="`astroid_profile_title`+index">{{ props.field.input.lang.astroid_title }}</label>
                                    </div>
                                    <div class="col-sm-8">
                                        <input v-model="element.title" type="text" class="form-control" :id="`astroid_profile_title`+index">
                                    </div>
                                    <div class="col-sm-4">
                                        <div class="form-label">{{ props.field.input.lang.astroid_color }}</div>
                                    </div>
                                    <div class="col-sm-8 astroid-color">
                                        <i :id="props.field.input.id+`-colorcircle-`+element.id" class="fas fa-circle fa-3x border astroid-color-picker" :style="{'color': element.color}" @click="showColorPicker(element.id)" role="button" tabindex="0" :aria-label="t('ASTROID_MANAGER_COLOR', 'Color')" :title="t('ASTROID_MANAGER_COLOR', 'Color')" @keydown.enter.prevent="showColorPicker(element.id)" @keydown.space.prevent="showColorPicker(element.id)"></i>
                                        <div v-if="_showColorPicker[element.id]" class="row">
                                            <div class="col-auto">
                                                <div class="position-relative">
                                                    <a href="#" @click.prevent="_showColorPicker[element.id] = false" class="link-body-emphasis position-absolute top-0 start-100 translate-middle"><i class="fa-solid fa-circle-xmark fa-xl"></i></a>
                                                    <ColorPicker
                                                        theme="light"
                                                        :color="element.color"
                                                        :sucker-hide="true"
                                                        :sucker-canvas="null"
                                                        :sucker-area="[]"
                                                        :id="props.field.input.id+`-colorpicker-`+element.id"
                                                        @changeColor="(color) => {element.color = color.rgba.r || color.rgba.g || color.rgba.b || color.rgba.a ? `rgba(${color.rgba.r}, ${color.rgba.g}, ${color.rgba.b}, ${color.rgba.a})` : '';}"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div v-else class="row g-2">
                                    <div class="col-sm-4">
                                        <div class="form-label">{{ props.field.input.lang.astroid_icon }}</div>
                                    </div>
                                    <div class="col-sm-8">
                                        <ul class="list-inline mb-0">
                                            <li v-for="(icon, key) in element.icons" :key="key" class="list-inline-item astroid-icons">
                                                <a href="#" @click.prevent="element.icon = icon;" class="as-social-icon-choice link-body-emphasis link-opacity-100-hover" :class="{'link-opacity-100 active' : element.icon === icon, 'link-opacity-50' : element.icon !== icon}" :aria-label="icon" :aria-pressed="element.icon === icon ? 'true' : 'false'"><i :class="icon" class="fa-lg" aria-hidden="true"></i></a>
                                            </li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </template>
            </draggable>
            <div class="text-center mt-4">
                <button type="button" @click.prevent="addSocial(customSocial)" class="btn btn-as btn-primary btn-as-primary">{{ props.field.input.lang.add_custom_social_label }}</button>
            </div>
        </div>
        <div class="col-lg-4 col-xl-3">
            <div class="as-social-brands">
                <h3 class="as-social-brands-title">{{ props.field.input.lang.social_brands }}</h3>
                <input type="search" class="form-control form-control-sm" :placeholder="props.field.input.lang.social_search" :aria-label="props.field.input.lang.social_search" v-model="socialSearch">
                <div class="as-social-brand-list mt-3">
                    <button v-for="(social, key) in filterSocial" :key="key" type="button" class="as-social-brand" :title="social.title" @click.prevent="addSocial(social)">
                        <i :class="social.icon" aria-hidden="true"></i>
                        <span class="text-truncate">{{ social.title }}</span>
                        <i class="fa-solid fa-plus as-social-brand-add" aria-hidden="true"></i>
                    </button>
                </div>
                <div v-if="filterSocial.length === 0" class="text-body-secondary small mt-3">{{ t('ASTROID_MANAGER_NO_BRAND_FOUND', 'No brand matches “%s”.', socialSearch) }}</div>
            </div>
        </div>
    </div>
</template>
