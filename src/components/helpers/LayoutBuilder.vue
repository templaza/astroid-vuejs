<script setup>
import { onBeforeMount, onUpdated, ref, inject } from "vue";
import { askConfirm } from "../../services/dialog.js";
import draggable from "vuedraggable";
import LayoutGrid from "./LayoutGrid.vue";
import ElementIcon from "./ElementIcon.vue";
const emit = defineEmits(['edit:Element', 'select:Element', 'update:System', 'save:Sublayout']);
const props = defineProps(['list', 'group', 'system', 'form', 'device', 'source']);
const layout = ref([]);
const map = {
    'root': 'sections',
    'sections': 'rows',
    'rows': 'cols',
    'cols': 'elements'
}

let elClass = '';
let handle = '';

function initLayout() {
    layout.value = props.list;
    if (props.group === 'root') {
        elClass = 'astroid-sections row row-cols-1 g-3'; 
        handle = '.section-handle';
    } else if (props.group === 'sections') {
        elClass = 'astroid-section';
        handle = '.row-handle';
    } else if (props.group === 'rows') {
        elClass = 'astroid-rows row g-2';
        handle = '.column-handle';
    } else if (props.group === 'cols') {
        elClass = 'astroid-cols';
    } else if (props.group === 'elements') {
        elClass = 'astroid-elements';
    }
    layout.value[map[props.group]].forEach(element => {
        if (typeof props.system[element.type] !== 'undefined') {
            updateSystem(element.type);
        }
        if (element.type === 'column') {
            if (['1','2','3','4','5','6','7','8','9','10','11','12'].includes(element.size+'')) {
                const tmp = element.size;
                element.size = {
                    xxl: tmp,
                    xl: tmp,
                    lg: tmp,
                    md: 12,
                    sm: 12,
                    xs: 12
                }
            }
        }
        if (element.type === 'row') {
            if (typeof element.fill === 'undefined') {
                element.fill = true;
            }
        }
        if (typeof element.state === 'undefined') {
            element.state = 1;
        }
        showGrid.value[element.id] = false;
    });
}

onBeforeMount(()=>{
    initLayout();
})

onUpdated(()=>{
    initLayout();
})

function updateSystem(addonType, value = false) {
    emit('update:System', addonType, value);
}

// Grid layout configure
const showGrid  = ref(new Object());
const _addtype = ref('');

function showGridModal(id, type) {
    _addtype.value = type;
    showGrid.value[id] = true;
}

function addGrid(element, index, grid = []) {
    const sec = Date.now() * 1000 + Math.random() * 1000;
    let tmp_grid = [];
    grid.forEach(col => {
        if (col > 0) {
            tmp_grid.push({
                id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                type: 'column',
                size: {
                    xxl: col,
                    xl: col,
                    lg: col,
                    md: 12,
                    sm: 12,
                    xs: 12
                },
                elements: []
            })
        }
    });
    switch (_addtype.value) {
        case 'section':
            layout.value[map[props.group]].splice(index+1, 0, {
                id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                type: 'section',
                rows: [
                    {
                        id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                        type: 'row',
                        cols: tmp_grid
                    }
                ],
                params: [
                    {name: 'title', value: 'Astroid Section'}
                ]
            });
            break;

        case 'row':
            layout.value[map[props.group]][index].rows.push({
                id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                type: 'row',
                cols: tmp_grid
            });
            break;
    
        default:
            break;
    }
    showGrid.value[element.id] = false;
}

function editGrid(element, grid = []) {
    const sec = Date.now() * 1000 + Math.random() * 1000;
    let col_idx = 0;
    grid.forEach(col => {
        if (col > 0) {
            if (col_idx < element.cols.length) {
                element.cols[col_idx].size[props.device] = col;
            } else {
                element.cols.push({
                    id: sec.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000),
                    type: 'column',
                    size: {
                        xxl: col,
                        xl: col,
                        lg: col,
                        md: 12,
                        sm: 12,
                        xs: 12
                    },
                    elements: []
                });
            }
            col_idx ++
        } 
    });
    while (col_idx < element.cols.length) {
        if (col_idx>0 && element.cols[col_idx].elements.length > 0) {
            element.cols[col_idx - 1].elements = [...element.cols[col_idx - 1].elements , ...element.cols[col_idx].elements];
        }
        element.cols.splice(col_idx, 1);
    }
    showGrid.value[element.id] = false;
}

// Element Configure
function selectElement(element) {
    emit('select:Element', element);
}

function cloneElement(element) {
    let id = Date.now() * 1000 + Math.random() * 1000;
    id = id.toString(16).replace(/\./g, "").padEnd(14, "0")+Math.trunc(Math.random() * 100000000);
    let tmp = {};
    Object.keys(element).forEach(key => {
        if (key === 'rows' || key === 'cols' || key === 'elements') {
            tmp[key] = [];
            element[key].forEach(el => {
                tmp[key].push(cloneElement(el));
            });
        } else if (key === 'id') {
            tmp.id = id;
        } else {
            tmp[key] = element[key];
        }
    });
    return tmp;
}

function duplicateElement(element, index) {
    layout.value[map[props.group]].splice(index+1, 0, cloneElement(element));
}

function _editElement(element) {
    emit('edit:Element', element);
}

// Only available where a Sub Layouts manager exists on the page
const editSublayout = inject('editSublayout', null);
function _editSublayout(element) {
    const source = (element.params || []).find((param) => param.name === 'source');
    if (source) {
        editSublayout(source.value);
    }
}

function elementState(element) {
    if (typeof element.state === 'undefined') {
        element.state = 0;
    } else {
        element.state = Math.abs(element.state - 1);
    }
}

function findSystemAddon(element) {
    switch (element.type) {
        case 'section':
            element.rows.forEach(el => {
                findSystemAddon(el);
            })
            break;
        case 'row':
            element.cols.forEach(el => {
                findSystemAddon(el);
            })
            break;
        case 'column':
            element.elements.forEach(el => {
                findSystemAddon(el);
            })
            break;
        default:
            if (typeof props.system[element.type] !== 'undefined') {
                updateSystem(element.type, true);
            }
            break;
    }
}

// Titles can hold markup (a heading with a <br> or a <span>): the builder shows them as plain text
function plainText(value) {
    if (typeof value !== 'string' || value.indexOf('<') === -1) {
        return typeof value === 'string' ? value : '';
    }
    const doc = new DOMParser().parseFromString(value.replace(/<(br|\/p|\/div|\/h[1-6]|\/li)\b[^>]*>/gi, ' $&'), 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

function elementTitle(element) {
    const param = Array.isArray(element.params) ? element.params.find((param) => param.name === 'title') : null;
    return param && param.value ? plainText(param.value) : '';
}

// The name of the element type as it is shown in the "Add Element" list, e.g. "Module Position"
function elementTypeLabel(element) {
    const info = props.form[element.type] && props.form[element.type].info ? props.form[element.type].info : null;
    return info && typeof info.title === 'string' && info.title !== '' ? info.title : element.type;
}

const removeLabels = { root: 'section', sections: 'row', rows: 'column', cols: 'element' };
async function deleteElement(element, index) {
    const title = elementTitle(element);
    const kind = removeLabels[props.group] || 'item';
    if (await askConfirm('Remove the ' + kind + (title !== '' ? ' "' + title + '"' : '') + '? This cannot be undone.', { confirmText: 'Remove', danger: true })) {
        findSystemAddon(element);
        layout.value[map[props.group]].splice(index, 1);
    }
}

function getColumnClass(element) {
    let column_class = props.device !== 'xs' ? `col-`+element.size[props.device] : `col-`+element.size.xs;
    let column_order = 0;
    if (typeof element.params !== 'undefined') {
        element.params.every(param => {
            if (param.name === 'column_order_' + props.device) {
                column_order = parseInt(param.value);
                return false;
            }
            return true;
        });
    }
    if (column_order > 0) {
        column_class += ' order-' + column_order;
    }
    return column_class;
}

// Save sublayout
function saveLayout(element) {
    emit('save:Sublayout', {
        sections : [element],
        devices : layout.value.devices
    });
}

function selectLayout(element) {
    emit('select:Element', element, 'loadSublayout');
}
</script>
<template>
    <draggable
        :class="elClass"
        tag="div"
        :list="layout[map[props.group]]"
        :group="{ name: map[props.group] }"
        ghost-class="ghost"
        :handle="handle"
        item-key="id"
    >
        <template #item="{ element, index }">
            <div v-if="props.group === `root`" class="astroid-section-container">
                <div class="astroid-section-card">
                    <nav class="section-toolbar navbar shadow-none" :aria-label="elementTitle(element)">
                        <span class="navbar-text section-title"><span class="section-handle handle" title="Drag to reorder the section"><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></span><span class="section-name">{{ elementTitle(element) }}</span></span>
                        <ul class="nav my-0">
                            <li class="nav-item">
                                <a class="nav-link" href="#" role="button" title="Edit Section" aria-label="Edit Section" @click.prevent="_editElement(element)"><i class="fas fa-pencil-alt" aria-hidden="true"></i></a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link" href="#" role="button" title="Duplicate Section" aria-label="Duplicate Section" @click.prevent="duplicateElement(element, index)"><i class="fas fa-copy" aria-hidden="true"></i></a>
                            </li>
                            <li class="nav-item" v-if="props.source === `root`">
                                <a class="nav-link" href="#" role="button" title="Load Section from Sublayout" aria-label="Load Section from Sublayout" @click.prevent="selectLayout(element)"><i class="fa-solid fa-cubes" aria-hidden="true"></i></a>
                            </li>
                            <li class="nav-item" v-if="props.source === `root`">
                                <a class="nav-link" href="#" role="button" title="Save Section as Sublayout" aria-label="Save Section as Sublayout" @click.prevent="saveLayout(element)"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i></a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link nav-link-danger" href="#" role="button" @click.prevent="deleteElement(element, index)" title="Remove Section" aria-label="Remove Section"><i class="fas fa-trash-alt" aria-hidden="true"></i></a>
                            </li>
                            <li class="nav-item nav-item-add">
                                <a class="nav-link nav-link-add" href="#" role="button" title="Add a row to this section" @click.prevent="showGridModal(element.id, 'row')"><i class="fas fa-plus" aria-hidden="true"></i> New Row</a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link nav-link-add" href="#" role="button" title="Add a section below this one" @click.prevent="showGridModal(element.id, 'section')"><i class="fas fa-plus" aria-hidden="true"></i> New Section</a>
                            </li>
                        </ul>
                    </nav>
                    <LayoutBuilder :list="element" :group="map[props.group]" :system="props.system" :form="props.form" :device="props.device" @edit:Element="_editElement" @select:Element="selectElement" @update:System="updateSystem" />
                </div>
                <Transition name="fade">
                    <LayoutGrid v-if="showGrid[element.id]" :element="element" @update:close-element="(id) => {showGrid[id] = false}" @update:saveElement="(grid) => {addGrid(element, index, grid)}" />
                </Transition>
            </div>
            <div v-else-if="props.group === `sections`" class="astroid-row-container position-relative">
                <div class="row-toolbar position-absolute">
                    <div class="row-handle handle text-dark-emphasis" title="Drag to reorder the row"><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></div>
                    <div><a href="#" role="button" title="Edit Columns" aria-label="Edit Columns" class="text-dark-emphasis" @click.prevent="showGridModal(element.id, 'row')"><i class="fa-solid fa-table-columns" aria-hidden="true"></i></a></div>
                    <div><a href="#" role="button" @click.prevent="_editElement(element)" title="Edit Row" aria-label="Edit Row" class="text-dark-emphasis"><i class="fa-solid fa-pencil" aria-hidden="true"></i></a></div>
                    <div><a href="#" role="button" @click.prevent="deleteElement(element, index)" title="Remove Row" aria-label="Remove Row" class="text-dark-emphasis row-remove"><i class="fa-solid fa-trash" aria-hidden="true"></i></a></div>
                    <div>
                        <input class="form-check-input" type="checkbox" v-model="element.fill" :id="`fill-row-`+element.id" title="Fill Up Row" aria-label="Fill Up Row">
                    </div>
                </div>
                <LayoutBuilder :list="element" :group="map[props.group]" :system="props.system" :form="props.form" :device="props.device" @edit:Element="_editElement" @select:Element="selectElement" @update:System="updateSystem" />
                <Transition name="fade">
                    <LayoutGrid v-if="showGrid[element.id]" :element="element" @update:close-element="(id) => {showGrid[id] = false}" @update:saveElement="(grid) => {editGrid(element, grid)}" />
                </Transition>
            </div>
            <div v-else-if="props.group === `rows`" class="astroid-col-container" :class="getColumnClass(element)">
                <div class="d-flex justify-content-between align-items-center">
                    <div class="column-size mb-2">
                        <select class="form-select form-select-sm" v-model="element.size[props.device]" aria-label="Select column size" :id="`select-column-size-`+element.id">
                            <option v-for="option in [1,2,3,4,5,6,7,8,9,10,11,12]" :value="option" :key="option">{{ 'col'+(props.device !== 'xs' ? '-'+props.device+'-'+option : '-'+option) }}</option>
                        </select>
                    </div>
                    <div class="column-toolbar">
                        <span class="column-handle handle bg-body-secondary px-1 py-1 rounded text-dark-emphasis me-1" title="Drag to reorder the column"><i class="fa-solid fa-arrows-up-down-left-right" aria-hidden="true"></i></span>
                        <a href="#" role="button" @click.prevent="_editElement(element)" title="Edit Column" aria-label="Edit Column"><span class="bg-body-secondary px-1 py-1 rounded text-dark-emphasis me-1"><i class="fas fa-pencil-alt" aria-hidden="true"></i></span></a>
                    </div>
                </div>
                <LayoutBuilder :list="element" :group="map[props.group]" :system="props.system" :form="props.form" :device="props.device" @edit:Element="_editElement" @select:Element="selectElement" @update:System="updateSystem" />
                <div class="add-element d-flex justify-content-center">
                    <a href="#" role="button" @click.prevent="selectElement(element)" class="border px-2 py-1 rounded-pill" title="Add Element" aria-label="Add Element"><i class="fas fa-plus" aria-hidden="true"></i><span class="add-element-text ms-1">Add Element</span></a>
                </div>
            </div>
            <div v-else-if="props.group === `cols` && typeof props.form[element.type] !== `undefined`" class="astroid-element card card-default card-body" :class="{'element-disabled' : !element.state}">
                <div class="d-flex justify-content-between">
                    <div class="element-name">
                        <div class="element-title"><ElementIcon class="text-body-tertiary me-2" :icon="props.form[element.type].info.icon" />{{ elementTitle(element) }}<i v-if="element.type === `sublayout`" class="fa-regular fa-circle-question text-body-tertiary ms-1" :title="element.params.find((param) => param.name === 'desc').value"></i></div>
                        <div class="element-type form-text">{{ elementTypeLabel(element) }}</div>
                    </div>
                    <div class="element-toolbar">
                        <ul class="nav">
                            <li class="nav-item">
                                <a class="nav-link py-0 ps-0 pe-1" href="#" role="button" title="Enable/Disable Element" aria-label="Enable/Disable Element" @click.prevent="elementState(element)"><i :class="{'fas fa-eye' : element.state, 'fas fa-eye-slash' : !element.state}"></i></a>
                            </li>
                            <li class="nav-item" v-if="element.type !== `sublayout`">
                                <a class="nav-link py-0 px-1" href="#" role="button" title="Edit Element" aria-label="Edit Element" @click.prevent="_editElement(element)"><i class="fas fa-pencil-alt"></i></a>
                            </li>
                            <li class="nav-item" v-else-if="editSublayout !== null">
                                <a class="nav-link py-0 px-1" href="#" role="button" title="Edit Sub-Layout" aria-label="Edit Sub-Layout" @click.prevent="_editSublayout(element)"><i class="fas fa-pencil-alt"></i></a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link py-0 px-1" href="#" role="button" title="Duplicate Element" aria-label="Duplicate Element" @click.prevent="duplicateElement(element, index)"><i class="fas fa-copy"></i></a>
                            </li>
                            <li class="nav-item">
                                <a class="nav-link py-0 pe-0 ps-1" href="#" role="button" @click.prevent="deleteElement(element, index)" title="Remove Element" aria-label="Remove Element"><i class="fas fa-trash-alt"></i></a>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </template>
    </draggable>
</template>