/**
 * One place for the small messages shown in the bottom right corner.
 *
 * notify({ header, body, icon, color, type, html, duration })
 *   type: 'success' | 'error' | 'info' | 'warning'. When it is left out, a red colour means an error.
 *   html: true renders body as HTML (only for text that comes from the CMS itself).
 *   duration: milliseconds before the message hides itself; 0 keeps it until it is closed.
 * notifyError(error, header) reports a failed request to the user.
 */
const labels = {
    close: 'Close',
    error: 'Error',
    requestFailed: 'The request failed. Check your connection and try again.'
};
const MAX_VISIBLE = 4;

/** Translated labels; called once by each app with the CMS language strings. */
export function setNotifyLabels(values = {}) {
    Object.keys(labels).forEach((name) => {
        if (typeof values[name] === 'string' && values[name] !== '') {
            labels[name] = values[name];
        }
    });
}

function getContainer() {
    let container = document.querySelector('.as-toasts');
    if (!container) {
        container = document.createElement('div');
        container.className = 'as-toasts';
        container.setAttribute('role', 'region');
        document.body.appendChild(container);
    }
    return container;
}

function resolveType(options) {
    if (options.type) {
        return options.type;
    }
    return ['red', 'danger'].includes(options.color) ? 'error' : 'success';
}

export function notify(options = {}) {
    const type = resolveType(options);
    const container = getContainer();

    const toast = document.createElement('div');
    toast.className = 'as-toast as-toast-' + type;
    // Errors interrupt a screen reader, everything else waits its turn
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    toast.setAttribute('aria-atomic', 'true');

    const icon = document.createElement('i');
    icon.className = 'as-toast-icon ' + (options.icon || (type === 'error' || type === 'warning' ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle-check'));
    icon.setAttribute('aria-hidden', 'true');
    if (options.color && type !== 'error') {
        icon.style.color = options.color;
    }
    toast.appendChild(icon);

    const content = document.createElement('div');
    content.className = 'as-toast-content';
    if (options.header) {
        const header = document.createElement('div');
        header.className = 'as-toast-title';
        header.textContent = options.header;
        content.appendChild(header);
    }
    if (options.body) {
        const body = document.createElement('div');
        body.className = 'as-toast-body';
        if (options.html) {
            body.innerHTML = options.body;
        } else {
            body.textContent = options.body;
        }
        content.appendChild(body);
    }
    toast.appendChild(content);

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn-close as-toast-close';
    close.setAttribute('aria-label', labels.close);
    toast.appendChild(close);

    let timer = null;
    const hide = () => {
        clearTimeout(timer);
        if (!toast.isConnected) {
            return;
        }
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 200);
    };
    // Errors stay longer so they can be read
    const duration = typeof options.duration === 'number' ? options.duration : (type === 'error' ? 10000 : (type === 'warning' ? 0 : 5000));
    const start = () => {
        clearTimeout(timer);
        if (duration > 0) {
            timer = setTimeout(hide, duration);
        }
    };
    close.addEventListener('click', hide);
    // Reading or tabbing into a message keeps it on screen
    toast.addEventListener('mouseenter', () => clearTimeout(timer));
    toast.addEventListener('mouseleave', start);
    toast.addEventListener('focusin', () => clearTimeout(timer));
    toast.addEventListener('focusout', start);

    container.appendChild(toast);
    while (container.children.length > MAX_VISIBLE) {
        container.firstElementChild.remove();
    }
    requestAnimationFrame(() => toast.classList.add('show'));
    start();
    return hide;
}

/** Tell the user what the server had to say about something it saved, for example about Custom CSS. */
export function notifyWarning(data) {
    if (data && typeof data === 'object' && typeof data.warning === 'string' && data.warning !== '') {
        notify({ type: 'warning', body: data.warning });
    }
}

/** Tell the user a request failed instead of only writing to the console. */
export function notifyError(error, header = '') {
    let body = '';
    const data = error && error.response ? error.response.data : null;
    if (data && typeof data === 'object' && typeof data.message === 'string' && data.message !== '') {
        body = data.message;
    } else if (typeof error === 'string' && error !== '') {
        body = error;
    }
    return notify({
        type: 'error',
        header: header || labels.error,
        body: body || labels.requestFailed
    });
}
