import axios from "axios";

/**
 * Check-out of layouts while the Layout Builder edits them.
 *
 * The server keeps one lock per layout, shared with the front-end builder: while a layout is
 * checked out nobody else can edit or save it. This service asks for the lock when a layout is
 * opened, gives it back when the layout is closed, and gives every lock back when the page is left.
 * It does nothing when the framework does not offer check-out (constant.layout_checkout).
 */
const held = new Map();
let constant = null;
let hooked = false;

function enabled() {
    return constant !== null && constant.cms_name !== 'moodle' && Number(constant.layout_checkout) === 1;
}

function address(task) {
    return constant.site_url + "administrator/index.php?option=com_ajax&astroid=" + task + "&ts=" + Date.now();
}

function formOf(type, name) {
    const formData = new FormData();
    formData.append(constant.astroid_admin_token, 1);
    formData.append('type', type);
    formData.append('name', name);
    formData.append('template', constant.tpl_template_name);
    return formData;
}

// The server escapes the name of the editor for HTML; dialogs and notes show plain text.
function plain(message) {
    try {
        return new DOMParser().parseFromString(String(message ?? ''), 'text/html').documentElement.textContent || '';
    } catch (e) {
        return String(message ?? '');
    }
}

function releaseAll() {
    held.forEach((item) => {
        try {
            navigator.sendBeacon(address('checkinlayout'), formOf(item.type, item.name));
        } catch (e) {
            // The page is going away: nothing more to do.
        }
    });
}

function takeAgain(event) {
    // Back from the browser's page cache: the locks were given back when the page was left.
    if (event.persisted) {
        held.forEach((item) => {
            axios.post(address('checkoutlayout'), formOf(item.type, item.name)).catch(() => {});
        });
    }
}

/** Called once by the layout manager with the configuration of the framework. */
export function setupLayoutLock(config) {
    constant = config;
    if (!hooked && typeof window !== 'undefined') {
        hooked = true;
        window.addEventListener('pagehide', releaseAll);
        window.addEventListener('pageshow', takeAgain);
    }
}

/**
 * Check a layout out. Resolves to { ok: true }, or to { ok: false, message } when somebody else
 * is editing it. Any other failure does not stop the editor: saving is still checked by the server.
 */
export async function checkoutLayout(type, name) {
    name = String(name ?? '');
    if (!enabled() || name === '') {
        return { ok: true };
    }
    try {
        const response = await axios.post(address('checkoutlayout'), formOf(type, name), {
            headers: { "Content-Type": "multipart/form-data" },
        });
        const data = response.data || {};
        if (data.status === 'error') {
            if (Number(data.code) === 423) {
                return { ok: false, message: plain(data.message) };
            }
            return { ok: true };
        }
        if (data.data && data.data.locked) {
            held.set(type + '/' + name, { type, name });
        }
    } catch (e) {
        console.error(e);
    }
    return { ok: true };
}

/** Check a layout in again, if this page holds its lock. */
export function checkinLayout(type, name) {
    name = String(name ?? '');
    if (!enabled() || !held.delete(type + '/' + name)) {
        return;
    }
    axios.post(address('checkinlayout'), formOf(type, name), {
        headers: { "Content-Type": "multipart/form-data" },
    }).catch((e) => console.error(e));
}
