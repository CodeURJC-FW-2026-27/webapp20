const productForm = document.querySelector('.review-form');

if (productForm) {
    const fields = Array.from(productForm.querySelectorAll('input, textarea, select'));
    const titleField = document.getElementById('productTitle');
    const titleStatus = document.getElementById('productTitleStatus');
    let submitted = false;
    let submitting = false;
    let titleCheckState = 'idle';
    let checkedTitle = '';
    let titleRequestVersion = 0;
    let titleRequestController;
    let titleCheckTimer;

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
        field.setCustomValidity('');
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
            if (field === titleField) {
                handleTitleInput();
            } else if (submitted || field.dataset.touched === 'true') {
                validateField(field);
            }
        });

        field.addEventListener('change', () => {
            if (field === titleField) {
                handleTitleInput();
            } else if (submitted || field.dataset.touched === 'true') {
                validateField(field);
            }
        });
    });

    productForm.addEventListener('submit', async (event) => {
        if (submitting) return;

        event.preventDefault();
        submitted = true;
        const invalidField = fields.find((field) => !validateField(field));

        if (invalidField) {
            invalidField.focus();
            return;
        }

        clearTimeout(titleCheckTimer);
        const availability = await checkTitleAvailability();
        if (availability === 'duplicate' || availability === 'invalid' || availability === 'stale') {
            titleField.focus();
            return;
        }

        submitting = true;
        productForm.requestSubmit();
    });
}
