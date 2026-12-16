/**
 * In-app replacement for the browser's confirm() and alert().
 *
 * askConfirm(message, options) resolves to true or false.
 * showAlert(message, options) resolves when the dialog is closed.
 *
 * options: title, confirmText, cancelText, danger (red confirm button, focus starts on Cancel).
 */
let counter = 0;
const labels = { cancel: 'Cancel', ok: 'OK', yes: 'Yes', confirm: 'Please confirm', notice: 'Notice' };

/** Translated default labels; called once by each app with the CMS language strings. */
export function setDialogLabels(values = {}) {
    Object.keys(labels).forEach((name) => {
        if (typeof values[name] === 'string' && values[name] !== '') {
            labels[name] = values[name];
        }
    });
}

function build(message, options, withCancel) {
    const id = 'as-dialog-' + (++counter);
    const overlay = document.createElement('div');
    overlay.className = 'as-dialog';

    const box = document.createElement('div');
    box.className = 'as-dialog-box';
    box.setAttribute('role', withCancel ? 'alertdialog' : 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-describedby', id + '-message');

    if (options.title) {
        const title = document.createElement('div');
        title.className = 'as-dialog-title';
        title.id = id + '-title';
        title.textContent = options.title;
        box.setAttribute('aria-labelledby', title.id);
        box.appendChild(title);
    } else {
        box.setAttribute('aria-label', withCancel ? labels.confirm : labels.notice);
    }

    const body = document.createElement('div');
    body.className = 'as-dialog-message';
    body.id = id + '-message';
    body.textContent = typeof message === 'string' ? message : String(message ?? '');
    box.appendChild(body);

    const footer = document.createElement('div');
    footer.className = 'as-dialog-footer';
    let cancel = null;
    if (withCancel) {
        cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'btn btn-sm btn-as btn-as-light';
        cancel.textContent = options.cancelText || labels.cancel;
        footer.appendChild(cancel);
    }
    const confirm = document.createElement('button');
    confirm.type = 'button';
    confirm.className = 'btn btn-sm btn-as ' + (options.danger ? 'btn-danger' : 'btn-primary btn-as-primary');
    confirm.textContent = options.confirmText || labels.ok;
    footer.appendChild(confirm);
    box.appendChild(footer);
    overlay.appendChild(box);

    return { overlay, box, cancel, confirm };
}

function open(message, options = {}, withCancel = true) {
    return new Promise((resolve) => {
        const { overlay, box, cancel, confirm } = build(message, options, withCancel);
        const previous = document.activeElement;
        const buttons = [cancel, confirm].filter(Boolean);

        const close = (result) => {
            overlay.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
                previous.focus();
            }
            resolve(result);
        };
        const onKeyDown = (event) => {
            // Keep the keys inside the dialog: Escape must not close a popup underneath.
            event.stopPropagation();
            if (event.key === 'Escape') {
                event.preventDefault();
                close(false);
            } else if (event.key === 'Tab') {
                event.preventDefault();
                const index = buttons.indexOf(document.activeElement);
                const next = (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
                buttons[next].focus();
            }
        };

        overlay.addEventListener('keydown', onKeyDown);
        overlay.addEventListener('mousedown', (event) => {
            if (event.target === overlay) {
                close(false);
            }
        });
        if (cancel) {
            cancel.addEventListener('click', () => close(false));
        }
        confirm.addEventListener('click', () => close(true));

        // Inside an open Bootstrap modal, stay within it so its focus trap leaves the dialog alone.
        const modals = document.querySelectorAll('.modal.show');
        (modals.length ? modals[modals.length - 1] : document.body).appendChild(overlay);
        box.getBoundingClientRect();
        overlay.classList.add('show');
        (options.danger && cancel ? cancel : confirm).focus();
    });
}

export function askConfirm(message, options = {}) {
    return open(message, { confirmText: labels.yes, ...options }, true);
}

export function showAlert(message, options = {}) {
    return open(message, options, false).then(() => undefined);
}
