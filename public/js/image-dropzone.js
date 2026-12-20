/**
 * Controls drag-and-drop, preview, clearing, and server deletion flag for product images.
 */
class ImageDropzoneController {
    constructor(options) {
        this.form = options.form;
        this.dropzone = options.dropzone;
        this.input = options.input;
        this.preview = options.preview;
        this.clearButton = options.clearButton;
        this.removeFlag = options.removeFlag;
        this.defaultSrc = options.defaultSrc || '';
        this.defaultAlt = options.defaultAlt || 'Imagen del producto';
        this.isEdit = Boolean(options.isEdit);
        this.onError = options.onError || (() => {});
        this.onChange = options.onChange || (() => {});

        this.initialSrc = this.preview ? this.preview.getAttribute('src') || '' : '';
        this.initialAlt = this.preview ? this.preview.getAttribute('alt') || '' : '';
        this.objectUrl = null;
        this.removedExisting = false;

        this._bindEvents();
        this._syncClearButton();
    }

    _bindEvents() {
        if (!this.input) return;

        if (this.dropzone) {
            this.dropzone.addEventListener('click', () => this.input.click());

            this.dropzone.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    this.input.click();
                }
            });

            ['dragenter', 'dragover'].forEach((eventName) => {
                this.dropzone.addEventListener(eventName, (event) => {
                    event.preventDefault();
                    this.dropzone.classList.add('is-dragover', 'border-primary', 'bg-light');
                });
            });

            ['dragleave', 'dragend'].forEach((eventName) => {
                this.dropzone.addEventListener(eventName, () => {
                    this.dropzone.classList.remove('is-dragover', 'border-primary', 'bg-light');
                });
            });

            this.dropzone.addEventListener('drop', (event) => {
                event.preventDefault();
                this.dropzone.classList.remove('is-dragover', 'border-primary', 'bg-light');

                const files = event.dataTransfer?.files;
                if (!files || files.length === 0) return;

                this._assignFile(files[0]);
            });
        }

        this.input.addEventListener('change', () => {
            const file = this.input.files?.[0];
            if (!file) {
                this._restorePreview();
                this.onChange();
                return;
            }
            this._previewFile(file);
        });

        this.clearButton?.addEventListener('click', () => {
            this.clear();
        });
    }

    _isValidImage(file) {
        const extension = file.name.split('.').pop()?.toLowerCase() || '';
        const isPng = extension === 'png' && file.type === 'image/png';
        const isJpeg = ['jpg', 'jpeg'].includes(extension) && file.type === 'image/jpeg';
        return isPng || isJpeg;
    }

    _assignFile(file) {
        if (!this._isValidImage(file)) {
            this.input.value = '';
            this._restorePreview();
            this.onError('La imagen debe ser un archivo PNG o JPEG válido.');
            this.onChange();
            return;
        }

        if (typeof DataTransfer !== 'undefined') {
            const transfer = new DataTransfer();
            transfer.items.add(file);
            this.input.files = transfer.files;
        }

        this._previewFile(file);
    }

    _previewFile(file) {
        this._revokeUrl();

        if (!this._isValidImage(file)) {
            this._restorePreview();
            this.onError('La imagen debe ser un archivo PNG o JPEG válido.');
            this.onChange();
            return;
        }

        try {
            this.objectUrl = URL.createObjectURL(file);
            if (this.preview) {
                this.preview.src = this.objectUrl;
                this.preview.alt = 'Vista previa de la imagen seleccionada';
            }
            this.removedExisting = false;
            if (this.removeFlag) this.removeFlag.value = 'false';
        } catch {
            this._restorePreview();
            this.onError('No se pudo mostrar la vista previa de la imagen seleccionada.');
        }

        this._syncClearButton();
        this.onChange();
    }

    clear() {
        this._revokeUrl();
        if (this.input) this.input.value = '';

        const hadExisting = this.isEdit && Boolean(this.initialSrc) && !this.removedExisting;

        if (hadExisting) {
            this.removedExisting = true;
            if (this.removeFlag) this.removeFlag.value = 'true';
            if (this.preview) {
                this.preview.src = this.defaultSrc;
                this.preview.alt = this.defaultAlt;
            }
        } else {
            if (this.removeFlag) this.removeFlag.value = this.removedExisting ? 'true' : 'false';
            this._restorePreview();
        }

        this._syncClearButton();
        this.onChange();
    }

    _restorePreview() {
        this._revokeUrl();
        if (!this.preview) return;

        if (this.isEdit && !this.removedExisting && this.initialSrc) {
            this.preview.src = this.initialSrc;
            this.preview.alt = this.initialAlt;
        } else {
            this.preview.src = this.defaultSrc;
            this.preview.alt = this.defaultAlt;
        }
        this._syncClearButton();
    }

    _syncClearButton() {
        if (!this.clearButton) return;
        const hasFile = Boolean(this.input?.files && this.input.files.length > 0);
        const hasExisting = this.isEdit && Boolean(this.initialSrc) && !this.removedExisting;
        this.clearButton.disabled = !(hasFile || hasExisting);
    }

    _revokeUrl() {
        if (this.objectUrl) {
            URL.revokeObjectURL(this.objectUrl);
            this.objectUrl = null;
        }
    }
}

window.ImageDropzoneController = ImageDropzoneController;