<script setup>
import { computed } from 'vue';

/**
 * Icon of a layout element. The element manifest may give icon font classes
 * (`as-icon as-icon-menu3`) or inline SVG code; SVG code is cleaned and drawn inline.
 */
const props = defineProps({
    icon: { type: String, default: '' },
});

const BLOCKED_TAGS = 'script, foreignObject, iframe, object, embed, style, a, animate, set, animateMotion, animateTransform, image, use';

function cleanSvg(code) {
    let root = null;
    try {
        const doc = new DOMParser().parseFromString(code, 'image/svg+xml');
        if (doc.querySelector('parsererror')) {
            return '';
        }
        root = doc.documentElement;
    } catch (e) {
        return '';
    }
    if (!root || root.nodeName.toLowerCase() !== 'svg') {
        return '';
    }
    root.querySelectorAll(BLOCKED_TAGS).forEach((node) => node.remove());
    [root, ...root.querySelectorAll('*')].forEach((node) => {
        [...node.attributes].forEach((attr) => {
            const name = attr.name.toLowerCase();
            if (name.startsWith('on') || name === 'href' || name === 'xlink:href' || name === 'style' || /javascript:|data:/i.test(attr.value)) {
                node.removeAttribute(attr.name);
            }
        });
    });
    root.removeAttribute('width');
    root.removeAttribute('height');
    root.removeAttribute('class');
    root.removeAttribute('id');
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('focusable', 'false');
    if (!root.hasAttribute('fill') && !root.hasAttribute('stroke')) {
        root.setAttribute('fill', 'currentColor');
    }
    return new XMLSerializer().serializeToString(root);
}

const value = computed(() => (typeof props.icon === 'string' ? props.icon.trim() : ''));
const isSvg = computed(() => /^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(value.value));
const svg = computed(() => (isSvg.value ? cleanSvg(value.value) : ''));
</script>
<template>
    <span v-if="isSvg" class="as-element-icon as-element-icon-svg" aria-hidden="true" v-html="svg"></span>
    <i v-else-if="value !== ''" class="as-element-icon" :class="value" aria-hidden="true"></i>
</template>
