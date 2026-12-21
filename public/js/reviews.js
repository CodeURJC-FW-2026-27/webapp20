
/**
 * Handles AJAX product deletion and review CRUD operations.
 * Includes Bootstrap client-side validation, AJAX review title
 * availability checks and visible loading spinners.
 */

const reviewForm = document.getElementById('newReviewForm');
const reviewsList = document.getElementById('reviewsList');
const deleteProductForm = document.getElementById('deleteProductForm');

const uiFeedback =
    typeof window.UiFeedback === 'function'
        ? new window.UiFeedback('appModal')
        : null;

function notifyUser(title, messages, confirmText = 'Cerrar') {
    const list = Array.isArray(messages) ? messages : [messages];

    if (uiFeedback) {
        uiFeedback.showMessage({
            title,
            messages: list,
            confirmText,
            confirmVariant: 'site-primary'
        });
        return;
    }

    window.alert(list.join('\n') || title);
}

// Show all validation errors in a Bootstrap modal.
function notifyReviewValidationError(form) {
    const errors = getReviewFields(form)
        .map((field) => getFieldError(field))
        .filter((error) => error);

    notifyUser(
        'No se pudo guardar la reseña',
        errors.length > 0
            ? errors
            : ['Ha ocurrido un error.'],
        'Corregir datos'
    );
}

// ---------- Bootstrap spinner management ----------

function prepareSpinnerButton(button) {
    if (!button) return null;

    let spinner = button.querySelector('.spinner-border');

    if (!spinner) {
        spinner = document.createElement('span');
        spinner.className = 'spinner-border spinner-border-sm me-2';
        spinner.setAttribute('role', 'status');
        spinner.setAttribute('aria-hidden', 'true');
        spinner.hidden = true;

        button.prepend(spinner);
    }

    let label = button.querySelector('.button-label');

    if (!label) {
        label = document.createElement('span');
        label.className = 'button-label';

        const text = Array.from(button.childNodes)
            .filter((node) =>
                node.nodeType === Node.TEXT_NODE
            )
            .map((node) => node.textContent)
            .join('')
            .trim();

        Array.from(button.childNodes).forEach((node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                node.remove();
            }
        });

        label.textContent = text;
        button.appendChild(label);
    }

    return { spinner, label };
}

function setSpinnerLoading(button, loading, loadingText = '') {
    if (!button) return;

    const elements = prepareSpinnerButton(button);

    if (!elements) return;

    const { spinner, label } = elements;

    if (loading) {
        if (button.dataset.originalText === undefined) {
            button.dataset.originalText = label.textContent;
        }

        button.dataset.loadingStart = Date.now();

        spinner.hidden = false;
        button.disabled = true;
        label.textContent = loadingText;
    }
}

async function stopSpinnerLoading(button) {
    if (!button) return;

    const elements = prepareSpinnerButton(button);

    if (!elements) return;

    const { spinner, label } = elements;

    const start = Number(
        button.dataset.loadingStart || Date.now()
    );

    const elapsed = Date.now() - start;
    const remaining = Math.max(0, 500 - elapsed);

    if (remaining > 0) {
        await new Promise((resolve) => {
            setTimeout(resolve, remaining);
        });
    }

    spinner.hidden = true;
    button.disabled = false;

    label.textContent =
        button.dataset.originalText || label.textContent;

    delete button.dataset.loadingStart;
}

// ---------- Review form validation ----------

function getReviewFields(form) {
    return [
        form.elements.title,
        form.elements.author,
        form.elements.rating,
        form.elements.text
    ];
}

function getFieldError(field) {
    const value = field.value.trim();

    switch (field.name) {
        case 'title':
            if (!value) return 'Introduce un título para la reseña.';
            if (value.length > 80) {
                return 'El título no puede superar los 80 caracteres.';
            }
            break;

        case 'author':
            if (!value) return 'Introduce el nombre del autor.';
            if (value.length > 50) {
                return 'El autor no puede superar los 50 caracteres.';
            }
            break;

        case 'rating': {
            const rating = Number(value);

            if (
                !value ||
                !Number.isInteger(rating) ||
                rating < 1 ||
                rating > 5
            ) {
                return 'Selecciona una puntuación entre 1 y 5.';
            }
            break;
        }

        case 'text':
            if (!value) return 'Escribe una reseña.';
            if (value.length < 10) {
                return 'La reseña debe tener al menos 10 caracteres.';
            }
            if (value.length > 300) {
                return 'La reseña no puede superar los 300 caracteres.';
            }
            break;
    }

    return '';
}

function getFeedbackElement(field) {
    let feedback = field.parentElement.querySelector('.invalid-feedback');

    if (!feedback) {
        feedback = document.createElement('div');
        feedback.className = 'invalid-feedback';
        field.insertAdjacentElement('afterend', feedback);
    }

    return feedback;
}

function showFieldError(field, message) {
    const feedback = getFeedbackElement(field);

    field.classList.add('is-invalid');
    field.classList.remove('is-valid');
    feedback.textContent = message;
}

function validateReviewField(field) {
    if (!field) return true;

    const error = getFieldError(field);
    const feedback = getFeedbackElement(field);

    if (error) {
        showFieldError(field, error);
        return false;
    }

    field.classList.remove('is-invalid');
    field.classList.add('is-valid');
    feedback.textContent = '';

    return true;
}

function validateReviewForm(form) {
    const fields = getReviewFields(form);
    let isValid = true;
    let firstInvalidField = null;

    fields.forEach((field) => {
        if (!validateReviewField(field)) {
            isValid = false;

            if (!firstInvalidField) {
                firstInvalidField = field;
            }
        }
    });

    if (firstInvalidField) {
        firstInvalidField.focus();
    }

    return isValid;
}

function clearReviewValidation(form) {
    if (!form) return;

    getReviewFields(form).forEach((field) => {
        field.classList.remove('is-invalid', 'is-valid');

        const feedback =
            field.parentElement.querySelector('.invalid-feedback');

        if (feedback) {
            feedback.textContent = '';
        }

        delete field.dataset.validationRequest;
    });
}

// ---------- AJAX review title availability ----------

function getProductIdFromForm(form) {
    const url = new URL(form.action, window.location.origin);
    const match = url.pathname.match(/^\/products\/([^/]+)\//);

    return match ? match[1] : null;
}

async function validateReviewTitleAvailability(form, notifyOnError = false) {
    const titleField = form.elements.title;

    if (!titleField || !validateReviewField(titleField)) {
        return false;
    }

    const title = titleField.value.trim();
    const productId = getProductIdFromForm(form);

    if (!productId) {
        const message = 'No se ha podido identificar el producto.';

        showFieldError(titleField, message);

        if (notifyOnError) {
            notifyUser(
                'No se pudo guardar la reseña',
                [message],
                'Corregir datos'
            );
        }

        return false;
    }

    const requestId =
        Number(titleField.dataset.validationRequest || 0) + 1;

    titleField.dataset.validationRequest = requestId;

    const params = new URLSearchParams({ title });

    // When editing, exclude the current review from the duplicate check.
    const reviewId = form.dataset.reviewId;

    if (reviewId) {
        params.set('excludeReviewId', reviewId);
    }

    try {
        const response = await fetch(
            `/api/products/${encodeURIComponent(productId)}/reviews/title-availability?${params}`,
            {
                headers: {
                    Accept: 'application/json'
                }
            }
        );

        const data = await response.json().catch(() => ({}));

        // Ignore outdated responses if the user has changed the title.
        if (
            titleField.dataset.validationRequest !== String(requestId) ||
            titleField.value.trim() !== title
        ) {
            return false;
        }

        if (!response.ok) {
            const message =
                data.error || 'No se ha podido comprobar el título.';

            showFieldError(titleField, message);

            if (notifyOnError) {
                notifyUser(
                    'No se pudo guardar la reseña',
                    [message],
                    'Corregir datos'
                );
            }

            return false;
        }

        if (!data.available) {
            const message =
                'Ya existe una reseña con ese título.';

            showFieldError(titleField, message);

            if (notifyOnError) {
                notifyUser(
                    'No se pudo guardar la reseña',
                    [message],
                    'Corregir datos'
                );
            }

            return false;
        }

        titleField.classList.remove('is-invalid');
        titleField.classList.add('is-valid');

        getFeedbackElement(titleField).textContent = '';

        return true;
    } catch {
        if (
            titleField.dataset.validationRequest !== String(requestId) ||
            titleField.value.trim() !== title
        ) {
            return false;
        }

        const message =
            'No se ha podido comprobar el título. Inténtalo de nuevo.';

        showFieldError(titleField, message);

        if (notifyOnError) {
            notifyUser(
                'No se pudo guardar la reseña',
                [message],
                'Corregir datos'
            );
        }

        return false;
    }
}

// Check the title when the user leaves the title field.
document.addEventListener('focusout', function (event) {
    const field = event.target;

    if (field.name !== 'title') return;

    const form = field.closest('.review-form');

    if (!form || !validateReviewField(field)) return;

    validateReviewTitleAvailability(form);
});

// Revalidate fields when the user corrects their input.
document.addEventListener('input', function (event) {
    const field = event.target;
    const form = field.closest('.review-form');

    if (form && field.classList.contains('is-invalid')) {
        validateReviewField(field);
    }
});

document.addEventListener('change', function (event) {
    const field = event.target;
    const form = field.closest('.review-form');

    if (form && field.classList.contains('is-invalid')) {
        validateReviewField(field);
    }
});

// ---------- Delete product with confirmation modal ----------

if (deleteProductForm) {
    const deleteButton =
        document.getElementById('deleteProductButton');

    const productTitle =
        deleteProductForm.dataset.productTitle || 'este producto';

    deleteProductForm.addEventListener('submit', function (event) {
        event.preventDefault();

        const runDelete = async () => {
            uiFeedback?.setConfirmLoading(true, 'Borrando…');

            uiFeedback?.setButtonLoading(
                deleteButton,
                true,
                'Borrando…',
                deleteProductForm
            );

            try {
                const response = await fetch(deleteProductForm.action, {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json'
                    }
                });

                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    uiFeedback?.hide();

                    notifyUser(
                        'No se pudo borrar el producto',
                        data.errors || [
                            'No se ha podido eliminar el producto.'
                        ]
                    );

                    return;
                }

                uiFeedback?.hide();

                window.location.assign(data.redirectUrl || '/');
            } catch {
                uiFeedback?.hide();

                notifyUser(
                    'No se pudo borrar el producto',
                    [
                        'No se pudo conectar con el servidor. Inténtalo de nuevo.'
                    ]
                );
            } finally {
                uiFeedback?.setConfirmLoading(false);

                uiFeedback?.setButtonLoading(
                    deleteButton,
                    false,
                    '',
                    deleteProductForm
                );
            }
        };

        if (uiFeedback) {
            uiFeedback.confirm({
                title: 'Confirmar eliminación',
                message: `¿Seguro que quieres borrar "${productTitle}" y todas sus reseñas?`,
                confirmText: 'Borrar producto',
                confirmVariant: 'site-danger',
                onConfirm: runDelete
            });
        } else if (
            window.confirm(
                `¿Seguro que quieres borrar "${productTitle}"?`
            )
        ) {
            runDelete();
        }
    });
}

// ---------- Create review using AJAX ----------

if (reviewForm && reviewsList) {
    reviewForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        if (!validateReviewForm(reviewForm)) {
            notifyReviewValidationError(reviewForm);
            return;
        }

        const titleAvailable =
            await validateReviewTitleAvailability(reviewForm, true);

        if (!titleAvailable) {
            reviewForm.elements.title.focus();
            return;
        }

        const submitButton =
            reviewForm.querySelector('button[type="submit"]');

        const formData = new FormData(reviewForm);

        setSpinnerLoading(submitButton, true, 'Guardando…');

        try {
            const response = await fetch(reviewForm.action, {
                method: 'POST',
                headers: {
                    Accept: 'application/json'
                },
                body: new URLSearchParams(formData)
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                notifyUser(
                    'No se pudo guardar la reseña',
                    data.errors || ['Ha ocurrido un error.'],
                    'Corregir datos'
                );

                return;
            }

            const review = data.review;

            const reviewHTML = `
                <article class="review-card mb-3" id="review-${review._id}">
                    <div class="review-content">
                        <h3 class="review-title">${escapeHTML(review.title)}</h3>
                        <div class="d-flex justify-content-between flex-wrap gap-1">
                            <span class="review-author">${escapeHTML(review.author)}</span>
                            <span class="review-date">${escapeHTML(review.date)}</span>
                        </div>
                        <p class="review-rating mb-2">${review.ratingStars}</p>
                        <p class="review-text">${escapeHTML(review.text)}</p>
                    </div>

                    <div class="d-flex justify-content-end gap-2 review-actions">
                        <button type="button"
                            class="btn btn-site-primary edit-review-button"
                            data-review-id="${review._id}">
                            Editar
                        </button>

                        <form class="delete-review-form"
                            action="/products/${review.productId}/reviews/${review._id}/delete"
                            method="POST">
                            <button type="submit" class="btn btn-site-danger">
                                <span class="spinner-border spinner-border-sm me-2"
                                    role="status" aria-hidden="true" hidden></span>
                                Borrar
                            </button>
                        </form>
                    </div>

                    <form class="review-form edit-review-form mt-3"
                        id="edit-form-${review._id}"
                        data-review-id="${review._id}"
                        action="/products/${review.productId}/reviews/${review._id}/edit"
                        method="POST"
                        novalidate
                        hidden>

                        <div class="mb-3">
                            <label class="form-label">Título de la reseña</label>
                            <input class="form-control"
                                name="title"
                                value="${escapeHTML(review.title)}"
                                maxlength="80"
                                required>
                            <div class="invalid-feedback"></div>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Autor</label>
                            <input class="form-control"
                                name="author"
                                value="${escapeHTML(review.author)}"
                                maxlength="50"
                                required>
                            <div class="invalid-feedback"></div>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Puntuación</label>
                            <select class="form-select" name="rating" required>
                                ${[5, 4, 3, 2, 1].map((value) =>
                                    `<option value="${value}" ${Number(review.rating) === value ? 'selected' : ''}>${value}</option>`
                                ).join('')}
                            </select>
                            <div class="invalid-feedback"></div>
                        </div>

                        <div class="mb-3">
                            <label class="form-label">Reseña</label>
                            <textarea class="form-control"
                                name="text"
                                rows="4"
                                minlength="10"
                                maxlength="300"
                                required>${escapeHTML(review.text)}</textarea>
                            <div class="invalid-feedback"></div>
                        </div>

                        <div class="d-flex justify-content-end gap-2">
                            <button type="button"
                                class="btn btn-site-secondary cancel-edit-button"
                                data-review-id="${review._id}">
                                Cancelar
                            </button>

                            <button type="submit" class="btn btn-site-primary">
                                <span class="spinner-border spinner-border-sm me-2"
                                    role="status" aria-hidden="true" hidden></span>
                                Guardar cambios
                            </button>
                        </div>
                    </form>
                </article>
            `;

            const emptyMessage =
                reviewsList.querySelector('.empty-reviews-message');

            if (emptyMessage) {
                emptyMessage.remove();
            }

            reviewsList.insertAdjacentHTML('beforeend', reviewHTML);

            reviewForm.reset();
            clearReviewValidation(reviewForm);
        } catch {
            notifyUser(
                'No se pudo guardar la reseña',
                ['Ha ocurrido un error.'],
                'Corregir datos'
            );
        } finally {
            await stopSpinnerLoading(submitButton);
        }
    });
}

// ---------- Show and hide inline edit forms ----------

if (reviewsList) {
    reviewsList.addEventListener('click', function (event) {
        const editButton =
            event.target.closest('.edit-review-button');

        if (editButton) {
            const reviewCard = editButton.closest('.review-card');

            if (!reviewCard) return;

            const content =
                reviewCard.querySelector('.review-content');

            const actions =
                reviewCard.querySelector('.review-actions');

            const form =
                reviewCard.querySelector('.edit-review-form');

            if (content && actions && form) {
                clearReviewValidation(form);

                content.hidden = true;
                actions.hidden = true;
                form.hidden = false;
            }

            return;
        }

        const cancelButton =
            event.target.closest('.cancel-edit-button');

        if (cancelButton) {
            const reviewCard = cancelButton.closest('.review-card');

            if (!reviewCard) return;

            const content =
                reviewCard.querySelector('.review-content');

            const actions =
                reviewCard.querySelector('.review-actions');

            const form =
                reviewCard.querySelector('.edit-review-form');

            if (content && actions && form) {
                form.elements.title.value =
                    content.querySelector('.review-title').textContent;

                form.elements.author.value =
                    content.querySelector('.review-author').textContent;

                const ratingStars =
                    content.querySelector('.review-rating').textContent;

                form.elements.rating.value =
                    Array.from(ratingStars)
                        .filter((ch) => ch === '⭐').length;

                form.elements.text.value =
                    content.querySelector('.review-text').textContent;

                clearReviewValidation(form);

                form.hidden = true;
                content.hidden = false;
                actions.hidden = false;
            }
        }
    });
}

// ---------- Edit review using AJAX ----------

if (reviewsList) {
    reviewsList.addEventListener('submit', async function (event) {
        const form = event.target.closest('.edit-review-form');

        if (!form) return;

        event.preventDefault();

        if (!validateReviewForm(form)) {
            notifyReviewValidationError(form);
            return;
        }

        const titleAvailable =
            await validateReviewTitleAvailability(form, true);

        if (!titleAvailable) {
            form.elements.title.focus();
            return;
        }

        const submitButton =
            form.querySelector('button[type="submit"]');

        const formData = new FormData(form);

        setSpinnerLoading(submitButton, true, 'Guardando…');

        try {
            const response = await fetch(form.action, {
                method: 'POST',
                headers: {
                    Accept: 'application/json'
                },
                body: new URLSearchParams(formData)
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                notifyUser(
                    'No se pudo guardar la reseña',
                    data.errors || ['Ha ocurrido un error.'],
                    'Corregir datos'
                );

                return;
            }

            const review = data.review;
            const reviewCard = form.closest('.review-card');

            if (!reviewCard) return;

            reviewCard.querySelector('.review-title').textContent =
                review.title;

            reviewCard.querySelector('.review-author').textContent =
                review.author;

            reviewCard.querySelector('.review-rating').textContent =
                review.ratingStars;

            reviewCard.querySelector('.review-text').textContent =
                review.text;

            form.elements.title.value = review.title;
            form.elements.author.value = review.author;
            form.elements.rating.value = review.rating;
            form.elements.text.value = review.text;

            clearReviewValidation(form);

            // Keep the edit form visible until the spinner finishes.
            await stopSpinnerLoading(submitButton);

            form.hidden = true;
            reviewCard.querySelector('.review-content').hidden = false;
            reviewCard.querySelector('.review-actions').hidden = false;
        } catch {
            notifyUser(
                'No se pudo guardar la reseña',
                ['Ha ocurrido un error.'],
                'Corregir datos'
            );
        } finally {
            await stopSpinnerLoading(submitButton);
        }
    });
}

// ---------- Delete review using AJAX ----------

if (reviewsList) {
    reviewsList.addEventListener('submit', async function (event) {
        const form = event.target.closest('.delete-review-form');

        if (!form) return;

        event.preventDefault();

        const reviewCard = form.closest('.review-card');

        const deleteButton =
            form.querySelector('button[type="submit"]');

        if (!reviewCard || !deleteButton) return;

        setSpinnerLoading(deleteButton, true, 'Borrando…');

        try {
            const response = await fetch(form.action, {
                method: 'POST',
                headers: {
                    Accept: 'application/json'
                }
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                notifyUser(
                    'No se pudo eliminar la reseña',
                    data.errors || [
                        'No se ha podido eliminar la reseña.'
                    ]
                );

                return;
            }

            // Keep the review card visible until the spinner finishes.
            await stopSpinnerLoading(deleteButton);

            reviewCard.remove();

            if (!reviewsList.querySelector('.review-card')) {
                const emptyMessage = document.createElement('p');

                emptyMessage.className = 'empty-reviews-message';

                emptyMessage.textContent =
                    'Todavía no hay reseñas para este producto.';

                reviewsList.appendChild(emptyMessage);
            }
        } catch {
            notifyUser(
                'No se pudo eliminar la reseña',
                ['No se ha podido eliminar la reseña. Inténtalo de nuevo.']
            );
        } finally {
            await stopSpinnerLoading(deleteButton);
        }
    });
}

// ---------- HTML escaping ----------

function escapeHTML(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
