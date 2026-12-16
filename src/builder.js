import { createApp } from 'vue'
import Builder from './Builder.vue'
import "vue-search-select/dist/VueSearchSelect.css"
import 'vue-color-kit/dist/vue-color-kit.css'
import { install as VueMonacoEditorPlugin } from '@guolao/vue-monaco-editor'

// The front-end builder of com_astroid. Its page holds the mount point and the configuration.
const root = document.getElementById('astroid-builder');
const options = document.getElementById('astroid-builder-options');
if (root && options) {
    const config = JSON.parse(options.textContent);
    const app = createApp(Builder, { config });
    app.use(VueMonacoEditorPlugin, {
        paths: {
            vs: config.constant.monaco_editor_path
        },
    });
    app.mount(root);
}
document.addEventListener('focusin', (e) => {
    if (e.target.closest(".tox-tinymce, .tox-tinymce-aux, .moxman-window, .tam-assetmanager-root") !== null) {
        e.stopImmediatePropagation();
    }
});
