import { inject } from 'vue';

/**
 * Returns the translated string for a language key, or the English fallback when the CMS
 * does not provide that key (older framework, article/module widget apps).
 * Each %s in the text is replaced by the next value of args.
 */
export function translate(language, key, fallback, args = []) {
    let text = fallback;
    if (language && typeof language[key] === 'string' && language[key] !== '' && language[key] !== key) {
        text = language[key];
    }
    let index = 0;
    return String(text).replace(/%s/g, () => (index < args.length ? String(args[index++]) : ''));
}

/**
 * For <script setup>: const t = useT(); then t('KEY', 'English text', value1, value2).
 */
export function useT() {
    const language = inject('language', {});
    return (key, fallback, ...args) => translate(language, key, fallback, args);
}
