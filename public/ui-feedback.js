/**
 * Reusable Bootstrap modal and button spinner helpers for AJAX flows.
 */
class UiFeedback {
    constructor(modalId = 'appModal') {
        this.modalEl = document.getElementById(modalId);
        this.modal =
            this.modalEl && window.bootstrap?.Modal
                ? window.bootstrap.Modal.getOrCreateInstance(this.modalEl)
                : null;

        this.titleEl = this.modalEl?.querySelector('#appModalTitle') || null;
        this.bodyEl = this.modalEl?.querySelector('#appModalBody') || null;
        this.linkEl = this.modalEl?.querySelector('#appModalLink') || null;
        this.cancelEl = this.modalEl?.querySelector('#appModalCancel') || null;
        this.confirmEl = this.modalEl?.querySelector('#appModalConfirm') || null;

        this.onConfirm = null;
        this.onHidden = null;
        this.confirmBusy = false;

        this._bindEvents();
    }

    _bindEvents() {
        if (!this.modalEl) return;

        this.confirmEl?.addEventListener('click', async () => {
            if (typeof this.onConfirm !== 'function' || this.confirmBusy) return;

            this.confirmBusy = true;
            try {
                await this.onConfirm();
            } finally {
                this.confirmBusy = false;
            }
        });

        this.modalEl.addEventListener('hidden.bs.modal', () => {
            this.onConfirm = null;
            this.confirmBusy = false;
            this.setConfirmLoading(false);

            const hiddenCallback = this.onHidden;
            this.onHidden = null;
            if (typeof hiddenCallback === 'function') {
                hiddenCallback();
            }
        });
    }

    showMessage({
        title = 'Aviso',
        messages = [],
        confirmText = 'Cerrar',
        confirmVariant = 'site-primary',
        linkHref = '',
        linkText = 'Ver producto ahora',
        onHidden = null
    }) {
        const cleanMessages = (Array.isArray(messages) ? messages : [messages]).filter(
            (msg) => typeof msg === 'string' && msg.trim().length > 0
        );

        if (!this.modal || !this.bodyEl) {
            window.alert(cleanMessages.join('\n') || title);
            onHidden?.();
            return;
        }

        if (this.titleEl) this.titleEl.textContent = title;

        if (cleanMessages.length > 1) {
            const list = document.createElement('ul');
            list.className = 'mb-0';
            cleanMessages.forEach((msg) => {
                const item = document.createElement('li');
                item.textContent = msg;
                list.append(item);
            });
            this.bodyEl.replaceChildren(list);
        } else {
            this.bodyEl.textContent = cleanMessages[0] || title;
        }

        if (this.linkEl) {
            if (linkHref) {
                this.linkEl.href = linkHref;
                this.linkEl.textContent = linkText;
                this.linkEl.classList.remove('d-none');
            } else {
                this.linkEl.removeAttribute('href');
                this.linkEl.classList.add('d-none');
            }
        }

        this.cancelEl?.classList.add('d-none');
        this.onConfirm = null;
        this.onHidden = onHidden;

        if (this.confirmEl) {
            this.setConfirmLoading(false);
            this.confirmEl.textContent = confirmText;
            this.confirmEl.className = `btn btn-${confirmVariant}`;
            this.confirmEl.setAttribute('data-bs-dismiss', 'modal');
        }

        this.modal.show();
    }

    confirm({
        title = 'Confirmar acción',
        message = '¿Estás seguro de que quieres continuar?',
        confirmText = 'Borrar',
        confirmVariant = 'site-danger',
        onConfirm
    }) {
        if (!this.modal || !this.bodyEl) {
            if (window.confirm(message) && typeof onConfirm === 'function') {
                onConfirm();
            }
            return;
        }

        if (this.titleEl) this.titleEl.textContent = title;
        this.bodyEl.textContent = message;
        this.linkEl?.classList.add('d-none');
        this.cancelEl?.classList.remove('d-none');
        this.onHidden = null;
        this.onConfirm = onConfirm;

        if (this.confirmEl) {
            this.setConfirmLoading(false);
            this.confirmEl.textContent = confirmText;
            this.confirmEl.className = `btn btn-${confirmVariant}`;
            this.confirmEl.removeAttribute('data-bs-dismiss');
        }

        this.modal.show();
    }

    hide() {
        this.modal?.hide();
    }

    setButtonLoading(button, isLoading, label = 'Procesando...', container = null) {
        if (container) {
            if (isLoading) {
                container.setAttribute('aria-busy', 'true');
            } else {
                container.removeAttribute('aria-busy');
            }
        }

        if (!button) return;

        if (isLoading) {
            if (!button.dataset.originalHtml) {
                button.dataset.originalHtml = button.innerHTML;
            }
            button.disabled = true;
            button.innerHTML =
                `<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>${label}`;
        } else if (button.dataset.originalHtml) {
            button.disabled = false;
            button.innerHTML = button.dataset.originalHtml;
            delete button.dataset.originalHtml;
        }
    }

    setConfirmLoading(isLoading, label = 'Procesando...') {
        this.setButtonLoading(this.confirmEl, isLoading, label, this.modalEl);
        if (this.cancelEl) {
            this.cancelEl.disabled = isLoading;
        }
    }
}

window.UiFeedback = UiFeedback;