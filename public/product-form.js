const productForm = document.querySelector('.review-form');

if (productForm) {
    const fields = Array.from(productForm.querySelectorAll('input, textarea, select'));
    let submitted = false;

    function validationMessage(field) {
        field.setCustomValidity('');
        const value = field.value.trim();

        if (field.id === 'productTitle') {
            if (!value) return 'El nombre es obligatorio.';
            if (!/^[A-ZÁÉÍÓÚÑ]/.test(value)) return 'El nombre debe empezar por mayúscula.';
            if (value.length > 100) return 'El nombre no puede superar los 100 caracteres.';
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
        field.setAttribute('aria-invalid', String(Boolean(message)));
        field.setCustomValidity(message);

        if (feedback) feedback.textContent = message;
        return !message;
    }

    fields.forEach((field) => {
        field.addEventListener('blur', () => {
            field.dataset.touched = 'true';
            validateField(field);
        });

        field.addEventListener('input', () => {
            if (submitted || field.dataset.touched === 'true') validateField(field);
        });

        field.addEventListener('change', () => {
            if (submitted || field.dataset.touched === 'true') validateField(field);
        });
    });

    productForm.addEventListener('submit', (event) => {
        submitted = true;
        const invalidField = fields.find((field) => !validateField(field));

        if (invalidField) {
            event.preventDefault();
            invalidField.focus();
        }
    });
}
