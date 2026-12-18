/**
 * The layout data of the front-end builder and the changes that can be made to its structure.
 *
 * A layout is { sections: [ { rows: [ { cols: [ { elements: [ … ] } ] } ] } ] }. A part is named
 * by its path: the indexes "section/row/column/element", as many as its depth. The functions
 * change the layout they are given and return the path of the part to select afterwards.
 *
 * New parts are made the same way the Layout Builder of Template Options makes them.
 */
export const KINDS = ['section', 'row', 'column', 'element'];
const LISTS = ['sections', 'rows', 'cols', 'elements'];

export function newId() {
    const seed = Date.now() * 1000 + Math.random() * 1000;
    return seed.toString(16).replace(/\./g, '').padEnd(14, '0') + Math.trunc(Math.random() * 100000000);
}

function indexes(path) {
    return String(path).split('/').map(part => parseInt(part, 10));
}
export function kindOf(path) {
    return KINDS[String(path).split('/').length - 1] || 'element';
}
export function parentOf(path) {
    const parts = String(path).split('/');
    parts.pop();
    return parts.join('/');
}
export function indexOf(path) {
    const parts = indexes(path);
    return parts[parts.length - 1];
}
function join(parent, index) {
    return parent === '' ? String(index) : parent + '/' + index;
}

/** The part at a path, or null. The path "" is the layout itself. */
export function nodeAt(layout, path) {
    let node = layout;
    if (path === '' || path === null || typeof path === 'undefined') {
        return node || null;
    }
    const parts = indexes(path);
    for (let depth = 0; depth < parts.length; depth++) {
        const list = node ? node[LISTS[depth]] : null;
        if (!Array.isArray(list) || !(parts[depth] in list)) {
            return null;
        }
        node = list[parts[depth]];
    }
    return node || null;
}

/** The list a part at this path lives in (made when its parent has none yet), or null. */
function listFor(layout, path) {
    const parent = nodeAt(layout, parentOf(path));
    if (!parent) {
        return null;
    }
    const name = LISTS[String(path).split('/').length - 1];
    if (!Array.isArray(parent[name])) {
        parent[name] = [];
    }
    return parent[name];
}

export function newColumn(size) {
    return {
        id: newId(),
        type: 'column',
        size: { xxl: size, xl: size, lg: size, md: 12, sm: 12, xs: 12 },
        elements: []
    };
}
/** grid: the widths of the columns, for example [6, 6]. Widths that are not 1 to 12 are left out. */
export function columnsOf(grid) {
    return (Array.isArray(grid) ? grid : [])
        .map(size => parseInt(size, 10))
        .filter(size => size >= 1 && size <= 12)
        .map(newColumn);
}
export function newRow(grid) {
    return { id: newId(), type: 'row', cols: columnsOf(grid) };
}
export function newSection(grid, title) {
    return {
        id: newId(),
        type: 'section',
        rows: [newRow(grid)],
        params: [{ name: 'title', value: title }]
    };
}
/**
 * A value of an element's sample content, as the layout stores it. A list of items (the buttons of
 * a Button, the items of an Accordion) is stored the way the item form stores it: as the JSON of
 * [{ id, params: [{ name, value }] }], every item with an id of its own.
 */
function sampleValue(value) {
    if (Array.isArray(value)) {
        return JSON.stringify(value.filter(item => item && typeof item === 'object' && !Array.isArray(item)).map(item => ({
            id: newId(),
            params: Object.keys(item).map(name => ({ name, value: sampleValue(item[name]) }))
        })));
    }
    if (value === null || typeof value === 'undefined') {
        return '';
    }
    return typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value;
}
/**
 * addon: the info of an element type (type, title, and sample: content to start with), or a sub
 * layout (name, title, desc, thumbnail). The sample content is what shows in the page right after
 * the element is added, so there is something to see and to change.
 */
export function newElement(addon) {
    const params = [{ name: 'title', value: addon.title }];
    const sample = addon.sample && typeof addon.sample === 'object' && !Array.isArray(addon.sample) ? addon.sample : {};
    Object.keys(sample).forEach(name => {
        if (name === 'title') {
            // The title is the content of some elements, of a Heading for one.
            params[0].value = sampleValue(sample[name]);
        } else {
            params.push({ name, value: sampleValue(sample[name]) });
        }
    });
    if (addon.type === 'sublayout') {
        params.push({ name: 'source', value: addon.name });
        params.push({ name: 'desc', value: addon.desc });
        params.push({ name: 'thumbnail', value: addon.thumbnail });
    }
    return { id: newId(), type: addon.type, state: 1, params };
}

/** A copy of a part and everything in it, with new ids. */
export function cloneNode(node) {
    const copy = {};
    Object.keys(node).forEach(key => {
        if (LISTS.includes(key) && Array.isArray(node[key])) {
            copy[key] = node[key].map(cloneNode);
        } else if (key === 'id') {
            copy.id = newId();
        } else {
            copy[key] = typeof node[key] === 'object' && node[key] !== null ? JSON.parse(JSON.stringify(node[key])) : node[key];
        }
    });
    return copy;
}

/** Put a part into the list of parentPath at index (at the end when index is left out). */
export function insertAt(layout, parentPath, index, node) {
    const list = listFor(layout, join(parentPath, 0));
    if (!list) {
        return null;
    }
    const at = typeof index === 'number' && index >= 0 && index <= list.length ? index : list.length;
    list.splice(at, 0, node);
    return join(parentPath, at);
}

export function removeAt(layout, path) {
    const list = listFor(layout, path);
    const index = indexOf(path);
    if (!list || !(index in list)) {
        return null;
    }
    return list.splice(index, 1)[0];
}

export function duplicateAt(layout, path) {
    const node = nodeAt(layout, path);
    if (!node) {
        return null;
    }
    return insertAt(layout, parentOf(path), indexOf(path) + 1, cloneNode(node));
}

/**
 * Move a part to index of the list of toParent. index counts in the list as it is before the
 * move. A part only moves between lists of its own kind (an element from column to column).
 */
export function moveTo(layout, path, toParent, index) {
    const fromParent = parentOf(path);
    if (String(fromParent).split('/').length !== String(toParent).split('/').length || (fromParent === '') !== (toParent === '')) {
        return null;
    }
    const target = nodeAt(layout, toParent);
    const source = listFor(layout, path);
    const from = indexOf(path);
    if (!target || !source || !(from in source)) {
        return null;
    }
    const name = LISTS[String(path).split('/').length - 1];
    if (!Array.isArray(target[name])) {
        target[name] = [];
    }
    const destination = target[name];
    let at = typeof index === 'number' && index >= 0 ? Math.min(index, destination.length) : destination.length;
    const node = source.splice(from, 1)[0];
    if (destination === source && from < at) {
        at--;
    }
    destination.splice(at, 0, node);
    // Taking a part out of an earlier sibling list never changes the path of toParent, because
    // both parents are of the same depth and only the last index of path changed.
    return join(toParent, at);
}

/** One place up (-1) or down (1) among its siblings. */
export function shift(layout, path, by) {
    const list = listFor(layout, path);
    const from = indexOf(path);
    const to = from + by;
    if (!list || !(from in list) || to < 0 || to >= list.length) {
        return null;
    }
    list.splice(to, 0, list.splice(from, 1)[0]);
    return join(parentOf(path), to);
}

/**
 * Give a row the columns of grid for one device, or for a list of devices. Existing columns keep
 * their content and get the new width, missing ones are added, and the elements of columns that
 * go move into the last column that stays.
 *
 * With keep no column goes: a grid with fewer columns than the row is repeated over the columns,
 * so that 12 puts them under each other. That is for a screen other than the widest, where taking
 * a column away would change the other screens too.
 */
export function setGrid(row, grid, device, keep) {
    const sizes = (Array.isArray(grid) ? grid : []).map(size => parseInt(size, 10)).filter(size => size >= 1 && size <= 12);
    if (!sizes.length) {
        return false;
    }
    if (!Array.isArray(row.cols)) {
        row.cols = [];
    }
    const devices = Array.isArray(device) ? device : [device];
    sizes.forEach((size, index) => {
        if (index < row.cols.length) {
            const column = row.cols[index];
            if (typeof column.size !== 'object' || column.size === null) {
                const old = parseInt(column.size, 10) || 12;
                column.size = { xxl: old, xl: old, lg: old, md: 12, sm: 12, xs: 12 };
            }
            devices.forEach(code => { column.size[code] = size; });
        } else {
            row.cols.push(newColumn(size));
        }
    });
    if (keep) {
        for (let index = sizes.length; index < row.cols.length; index++) {
            const column = row.cols[index];
            if (typeof column.size !== 'object' || column.size === null) {
                const old = parseInt(column.size, 10) || 12;
                column.size = { xxl: old, xl: old, lg: old, md: 12, sm: 12, xs: 12 };
            }
            devices.forEach(code => { column.size[code] = sizes[index % sizes.length]; });
        }
        return true;
    }
    while (row.cols.length > sizes.length) {
        const gone = row.cols.pop();
        const last = row.cols[sizes.length - 1];
        if (Array.isArray(gone.elements) && gone.elements.length) {
            last.elements = (Array.isArray(last.elements) ? last.elements : []).concat(gone.elements);
        }
    }
    return true;
}

/** The widths of the columns of a row for one device. */
export function gridOf(row, device) {
    return (Array.isArray(row.cols) ? row.cols : []).map(column => {
        const size = typeof column.size === 'object' && column.size !== null ? column.size[device] : column.size;
        return parseInt(size, 10) || 12;
    });
}

/** Switch an element on or off. */
export function toggleState(node) {
    node.state = typeof node.state === 'undefined' ? 0 : Math.abs(parseInt(node.state, 10) - 1);
    return node.state;
}

/**
 * The element types that may be used once only (component area, messages…) and whether each
 * can still be added: { type: true|false }, the shape the element list expects.
 */
export function singleUse(layout, forms) {
    const free = {};
    Object.keys(forms || {}).forEach(key => {
        const info = forms[key] && forms[key].info;
        if (info && !info.multiple) {
            free[info.type] = true;
        }
    });
    ((layout && layout.sections) || []).forEach(section => (section.rows || []).forEach(row => (row.cols || []).forEach(column => (column.elements || []).forEach(element => {
        if (typeof free[element.type] !== 'undefined') {
            free[element.type] = false;
        }
    }))));
    return free;
}
