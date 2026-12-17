const productForm = document.querySelector('.review-form');

if (productForm) {
    const fields = Array.from(productForm.querySelectorAll('input, textarea, select'));
    const titleField = document.getElementById('productTitle');
    const titleStatus = document.getElementById('productTitleStatus');
    const imageField = document.getElementById('productImage');
    const imagePreview = document.getElementById('productImagePreview');
    const clearImageButton = document.getElementById('clearProductImage');
    const formStatus = document.getElementById('productFormStatus');
    const errorModalElement = document.getElementById('productErrorModal');
    const errorModalTitle = document.getElementById('productErrorModalTitle');
    const errorModalBody = document.getElementById('productErrorModalBody');
    const modalAction = document.getElementById('productModalAction');
    const successLink = document.getElementById('productSuccessLink');
    const submitSpinner = document.getElementById('productSubmitSpinner');
    const submitLabel = document.getElementById('productSubmitLabel');
    const errorModal =
        errorModalElement && window.bootstrap?.Modal
            ? window.bootstrap.Modal.getOrCreateInstance(errorModalElement)
            : null;
    const isCreateForm = productForm.dataset.formMode === 'create';
    const draftKey = 'new-product-form-draft';
    const originalImageSource = imagePreview.src;
    const originalImageAlt = imagePreview.alt;
    const successRedirectDelay = 4000;
    let submitted = false;
    let submitting = false;
    let nativeSubmitAllowed = false;
    let titleCheckState = 'idle';
    let checkedTitle = '';
    let titleRequestVersion = 0;
    let titleRequestController;
    let titleCheckTimer;
    let storageFailureShown = false;
    let previewObjectUrl;
    let fieldToFocusAfterModal;

    function showFormStatus(message, type = 'danger') {
        formStatus.textContent = message;
        formStatus.className = `alert alert-${type}`;
        formStatus.setAttribute('role', type === 'danger' ? 'alert' : 'status');
        formStatus.setAttribute('aria-live', type === 'danger' ? 'assertive' : 'polite');
    }

    function clearFormStatus() {
        formStatus.textContent = '';
        formStatus.className = 'alert d-none';
    }

    function showErrorDialog(messages, focusField) {
        const errorMessages = messages.filter((message) => typeof message === 'string' && message);

        if (!errorModal || !errorModalBody) {
            showFormStatus(errorMessages.join(' ') || 'No se pudo procesar el formulario.');
            focusField?.focus();
            return;
        }

        errorModalTitle.textContent = 'No se pudo guardar el producto';
        modalAction.textContent = 'Corregir datos';
        successLink.classList.add('d-none');
        successLink.removeAttribute('href');

        const list = document.createElement('ul');
        list.className = 'mb-0';
        errorMessages.forEach((message) => {
            const item = document.createElement('li');
            item.textContent = message;
            list.append(item);
        });
        errorModalBody.replaceChildren(list);
        fieldToFocusAfterModal = focusField;
        errorModal.show();
    }

    function showSuccessDialog(message, redirectUrl) {
        if (!errorModal || !errorModalBody) {
            showFormStatus(message, 'success');
            return;
        }

        errorModalTitle.textContent = 'Producto creado';
        errorModalBody.textContent = message;
        modalAction.textContent = 'Cerrar';
        successLink.href = redirectUrl;
        successLink.classList.remove('d-none');
        fieldToFocusAfterModal = null;
        errorModal.show();
    }

    if (errorModalElement) {
        errorModalElement.addEventListener('hidden.bs.modal', () => {
            fieldToFocusAfterModal?.focus();
            fieldToFocusAfterModal = null;
        });
    }

    function draftFields() {
        return fields.filter((field) => field.type !== 'file' && field.name);
    }

    function saveDraft() {
        if (!isCreateForm) return;

        const draft = Object.fromEntries(draftFields().map((field) => [field.name, field.value]));
        try {
            sessionStorage.setItem(draftKey, JSON.stringify(draft));
        } catch {
            if (!storageFailureShown) {
                showFormStatus('No se pudieron guardar temporalmente los datos de este formulario.');
                storageFailureShown = true;
            }
        }
    }

    function restoreDraft() {
        if (!isCreateForm) return;

        try {
            const storedDraft = sessionStorage.getItem(draftKey);
            if (!storedDraft) return;

            const draft = JSON.parse(storedDraft);
            if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
                throw new Error('El borrador guardado no es válido.');
            }

            draftFields().forEach((field) => {
                if (typeof draft[field.name] === 'string') field.value = draft[field.name];
            });

            showFormStatus(
                'Se han recuperado los datos del formulario. Tendrás que volver a seleccionar la imagen.',
                'info'
            );
        } catch (error) {
            try {
                sessionStorage.removeItem(draftKey);
            } catch (storageError) {
                console.error('No se pudo borrar el borrador inválido del formulario.', storageError);
            }
            showFormStatus('No se pudieron recuperar los datos guardados del formulario.');
        }
    }

    function clearDraft() {
        try {
            sessionStorage.removeItem(draftKey);
            return true;
        } catch (error) {
            console.error('No se pudo borrar el borrador del formulario.', error);
            return false;
        }
    }

    restoreDraft();

    function localTitleValidationMessage(value) {
        if (!value) return 'El nombre es obligatorio.';
        if (!/^[A-ZÁÉÍÓÚÑ]/.test(value)) return 'El nombre debe empezar por mayúscula.';
        if (value.length > 100) return 'El nombre no puede superar los 100 caracteres.';
        return '';
    }

    function setTitleStatus(state, message = '') {
        titleCheckState = state;
        titleStatus.textContent = message;
        titleStatus.classList.toggle('text-success', state === 'available');
        titleStatus.classList.toggle('text-danger', state === 'error');
    }

    function validationMessage(field) {
        const value = field.value.trim();

        if (field.id === 'productTitle') {
            const titleError = localTitleValidationMessage(value);
            if (titleError) return titleError;
            if (titleCheckState === 'duplicate' && checkedTitle === value) {
                return 'Ya existe un producto con ese nombre.';
            }
        }

        if (field.id === 'productText') {
            if (!value) return 'La descripción es obligatoria.';
            if (value.length < 20 || value.length > 500) {
                return 'La descripción debe tener entre 20 y 500 caracteres.';
            }
        }

        if (field.id === 'productCategory' && !value) {
            return 'Selecciona una categoría válida.';
        }

        if (field.id === 'productPrice') {
            if (!value) return 'El precio es obligatorio.';
            const price = Number(value);
            if (!/^\d+(?:\.\d{1,2})?$/.test(value) || price <= 0 || price > 10000) {
                return 'Introduce un precio entre 0,01 y 10.000 € con un máximo de dos decimales.';
            }
        }

        if (field.id === 'productImage') {
            if (field.required && field.files.length === 0) {
                return 'Selecciona una imagen para el producto.';
            }
            if (field.files.length > 0) {
                const file = field.files[0];
                const extension = file.name.split('.').pop().toLowerCase();
                const isPng = extension === 'png' && file.type === 'image/png';
                const isJpeg = ['jpg', 'jpeg'].includes(extension) && file.type === 'image/jpeg';
                if (!isPng && !isJpeg) return 'La imagen debe ser un archivo PNG o JPEG válido.';
            }
        }

        if (!field.validity.valid) {
            return field.validationMessage || 'Revisa este campo.';
        }

        return '';
    }

    function validateField(field) {
        const feedback = document.getElementById(`${field.id}Feedback`);
        field.setCustomValidity('');
        const message = validationMessage(field);
        field.classList.toggle('is-invalid', Boolean(message));
        if (field === titleField) {
            field.classList.toggle(
                'is-valid',
                !message && titleCheckState === 'available' && checkedTitle === field.value.trim()
            );
        }
        field.setAttribute('aria-invalid', String(Boolean(message)));
        field.setCustomValidity(message);

        if (feedback) feedback.textContent = message;
        return !message;
    }

    function applyServerFieldErrors(fieldErrors) {
        if (!Array.isArray(fieldErrors)) return [];

        const errorsByField = new Map();
        fieldErrors.forEach((error) => {
            if (
                !error ||
                typeof error.field !== 'string' ||
                typeof error.message !== 'string'
            ) {
                return;
            }

            const messages = errorsByField.get(error.field) ?? [];
            messages.push(error.message);
            errorsByField.set(error.field, messages);
        });

        const invalidFields = [];
        errorsByField.forEach((messages, name) => {
            const field = fields.find((candidate) => candidate.name === name);
            if (!field) return;

            const message = messages.join(' ');
            const feedback = document.getElementById(`${field.id}Feedback`);
            field.classList.add('is-invalid');
            field.classList.remove('is-valid');
            field.setAttribute('aria-invalid', 'true');
            field.setCustomValidity(message);
            if (feedback) feedback.textContent = message;
            invalidFields.push(field);
        });
        return invalidFields;
    }

    function updateImagePreview() {
        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }

        const [file] = imageField.files;
        if (!file) {
            imagePreview.src = originalImageSource;
            imagePreview.alt = originalImageAlt;
            if (clearImageButton) clearImageButton.disabled = true;
            return;
        }

        try {
            previewObjectUrl = URL.createObjectURL(file);
            imagePreview.src = previewObjectUrl;
            imagePreview.alt = 'Vista previa de la imagen seleccionada';
        } catch (error) {
            imagePreview.src = originalImageSource;
            imagePreview.alt = originalImageAlt;
            showFormStatus('No se pudo mostrar la vista previa de la imagen seleccionada.');
        }

        if (clearImageButton) clearImageButton.disabled = !file;
    }

    async function checkTitleAvailability() {
        const title = titleField.value.trim();
        if (localTitleValidationMessage(title)) return 'invalid';
        if (checkedTitle === title && ['available', 'duplicate'].includes(titleCheckState)) {
            return titleCheckState;
        }

        const requestVersion = ++titleRequestVersion;
        if (titleRequestController) titleRequestController.abort();
        titleRequestController = new AbortController();
        const controller = titleRequestController;

        setTitleStatus('checking', 'Comprobando si el nombre está disponible…');

        const query = new URLSearchParams({
            title,
            excludeId: productForm.dataset.productId || ''
        });

        try {
            const response = await fetch(`/api/products/title-availability?${query}`, {
                signal: controller.signal
            });
            if (!response.ok) throw new Error(`Title check failed with status ${response.status}`);

            const result = await response.json();
            if (typeof result.available !== 'boolean') {
                throw new Error('Invalid title availability response');
            }
            if (requestVersion !== titleRequestVersion || titleField.value.trim() !== title) {
                return 'stale';
            }

            checkedTitle = title;
            setTitleStatus(
                result.available ? 'available' : 'duplicate',
                result.available ? 'Nombre disponible.' : ''
            );
            validateField(titleField);
            return result.available ? 'available' : 'duplicate';
        } catch (error) {
            if (error.name === 'AbortError') return 'stale';
            if (requestVersion !== titleRequestVersion) return 'stale';

            checkedTitle = title;
            setTitleStatus('error', 'No se pudo comprobar el nombre. Se validará al guardar.');
            validateField(titleField);
            return 'error';
        }
    }

    function handleTitleInput() {
        titleRequestVersion += 1;
        if (titleRequestController) titleRequestController.abort();
        clearTimeout(titleCheckTimer);
        checkedTitle = '';
        setTitleStatus('idle');

        if (submitted || titleField.dataset.touched === 'true') {
            validateField(titleField);
        } else {
            titleField.classList.remove('is-valid');
        }

        if (!localTitleValidationMessage(titleField.value.trim())) {
            titleCheckTimer = setTimeout(() => checkTitleAvailability(), 350);
        }
    }

    fields.forEach((field) => {
        field.addEventListener('blur', () => {
            field.dataset.touched = 'true';
            if (field === titleField) {
                clearTimeout(titleCheckTimer);
                if (validateField(field)) checkTitleAvailability();
            } else {
                validateField(field);
            }
        });

        field.addEventListener('input', () => {
            saveDraft();
            if (field === titleField) {
                field.dataset.touched = 'true';
                handleTitleInput();
            } else if (submitted || field.dataset.touched === 'true') {
                validateField(field);
            }
        });

        field.addEventListener('change', () => {
            saveDraft();
            if (field === imageField) {
                field.dataset.touched = 'true';
                updateImagePreview();
            }
            if (field === titleField) {
                field.dataset.touched = 'true';
                handleTitleInput();
            } else if (submitted || field.dataset.touched === 'true') {
                validateField(field);
            }
        });
    });

    if (clearImageButton) {
        clearImageButton.addEventListener('click', () => {
            imageField.value = '';
            imageField.dataset.touched = 'true';
            updateImagePreview();
            validateField(imageField);
        });
    }

    productForm.addEventListener('submit', async (event) => {
        if (submitting) {
            if (nativeSubmitAllowed) {
                nativeSubmitAllowed = false;
                return;
            }
            event.preventDefault();
            return;
        }

        event.preventDefault();
        clearFormStatus();
        submitted = true;
        if (isCreateForm) productForm.classList.add('was-validated');
        const invalidFields = fields.filter((field) => !validateField(field));

        if (invalidFields.length > 0) {
            if (isCreateForm) {
                showErrorDialog(invalidFields.map(validationMessage), invalidFields[0]);
            } else {
                invalidFields[0].focus();
            }
            return;
        }

        submitting = true;
        clearTimeout(titleCheckTimer);
        const availability = await checkTitleAvailability();
        if (availability === 'duplicate' || availability === 'invalid' || availability === 'stale') {
            submitting = false;
            const message = availability === 'duplicate'
                ? 'Ya existe un producto con ese nombre.'
                : availability === 'stale'
                    ? 'El nombre ha cambiado durante la comprobación. Vuelve a intentarlo.'
                    : validationMessage(titleField);
            if (isCreateForm) {
                showErrorDialog([message], titleField);
            } else {
                titleField.focus();
            }
            return;
        }

        if (isCreateForm) {
            const submitButton = productForm.querySelector('button[type="submit"]');
            submitButton.disabled = true;
            submitLabel.textContent = 'Guardando…';
            submitSpinner.classList.remove('d-none');
            productForm.setAttribute('aria-busy', 'true');

            try {
                let response;
                try {
                    response = await fetch(productForm.action, {
                        method: productForm.method,
                        body: new FormData(productForm),
                        headers: { Accept: 'application/json' }
                    });
                } catch {
                    throw new Error('No se pudo conectar con el servidor.');
                }

                let result;
                try {
                    result = await response.json();
                } catch {
                    throw new Error('El servidor devolvió una respuesta no válida.');
                }

                if (!result || typeof result !== 'object') {
                    throw new Error('El servidor devolvió una respuesta no válida.');
                }

                if (!response.ok) {
                    const errors = Array.isArray(result.errors) ? result.errors : [];
                    const requestError = new Error(errors.join(' ') || 'No se pudo guardar el producto.');
                    requestError.messages = errors;
                    requestError.fieldErrors = result.fieldErrors;
                    throw requestError;
                }

                if (
                    typeof result.title !== 'string' ||
                    typeof result.message !== 'string' ||
                    typeof result.redirectUrl !== 'string'
                ) {
                    throw new Error('El servidor devolvió una respuesta no válida.');
                }

                if (!clearDraft()) {
                    result.message += ' No se pudo borrar el borrador temporal de esta sesión.';
                }
                showSuccessDialog(
                    `${result.message} Serás redirigido brevemente al producto.`,
                    result.redirectUrl
                );
                submitSpinner.classList.add('d-none');
                submitLabel.textContent = 'Producto creado';
                productForm.removeAttribute('aria-busy');
                window.setTimeout(() => window.location.assign(result.redirectUrl), successRedirectDelay);
            } catch (error) {
                const invalidServerFields = applyServerFieldErrors(error.fieldErrors);
                const messages = Array.isArray(error.messages) && error.messages.length > 0
                    ? error.messages
                    : [error.message || 'No se pudo guardar el producto.'];
                showErrorDialog(messages, invalidServerFields[0]);
                submitting = false;
                submitButton.disabled = false;
                submitLabel.textContent = 'Guardar producto';
                submitSpinner.classList.add('d-none');
                productForm.removeAttribute('aria-busy');
            }
            return;
        }

        nativeSubmitAllowed = true;
        productForm.requestSubmit();
    });
}
