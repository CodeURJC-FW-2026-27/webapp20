/**
 * Handles AJAX product deletion with confirmation modal and review CRUD feedback.
 */
const reviewForm = document.getElementById('newReviewForm');
const reviewsList = document.getElementById('reviewsList');
const deleteProductForm = document.getElementById('deleteProductForm');

const uiFeedback =
    typeof window.UiFeedback === 'function'
        ? new window.UiFeedback('appModal')
        : null;

function notifyUser(title, messages) {
    const list = Array.isArray(messages) ? messages : [messages];
    if (uiFeedback) {
        uiFeedback.showMessage({
            title,
            messages: list,
            confirmText: 'Cerrar',
            confirmVariant: 'site-primary'
        });
        return;
    }
    window.alert(list.join('\n') || title);
}

// ---------- Delete product with confirmation modal ----------

if (deleteProductForm) {
    const deleteButton = document.getElementById('deleteProductButton');
    const productTitle = deleteProductForm.dataset.productTitle || 'este producto';

    deleteProductForm.addEventListener('submit', function (event) {
        event.preventDefault();

        const runDelete = async () => {
            uiFeedback?.setConfirmLoading(true, 'Borrando…');
            uiFeedback?.setButtonLoading(deleteButton, true, 'Borrando…', deleteProductForm);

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
                        data.errors || ['No se ha podido eliminar el producto.']
                    );
                    return;
                }

                uiFeedback?.hide();
                window.location.assign(data.redirectUrl || '/');
            } catch {
                uiFeedback?.hide();
                notifyUser(
                    'No se pudo borrar el producto',
                    ['No se pudo conectar con el servidor. Inténtalo de nuevo.']
                );
            } finally {
                uiFeedback?.setConfirmLoading(false);
                uiFeedback?.setButtonLoading(deleteButton, false, '', deleteProductForm);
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
        } else if (window.confirm(`¿Seguro que quieres borrar "${productTitle}"?`)) {
            runDelete();
        }
    });
}

// ---------- Create review using AJAX ----------

if (reviewForm && reviewsList) {
    reviewForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        const submitButton = reviewForm.querySelector('button[type="submit"]');
        const formData = new FormData(reviewForm);
        uiFeedback?.setButtonLoading(submitButton, true, 'Guardando…', reviewForm);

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
                    'No se pudo crear la reseña',
                    data.errors || ['No se ha podido crear la reseña.']
                );
                reviewForm.elements.title.value = '';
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
                                Borrar
                            </button>
                        </form>
                    </div>
                    <form class="review-form edit-review-form mt-3"
                        id="edit-form-${review._id}"
                        data-review-id="${review._id}"
                        action="/products/${review.productId}/reviews/${review._id}/edit"
                        method="POST"
                        hidden>
                        <div class="mb-3">
                            <label class="form-label">Título de la reseña</label>
                            <input class="form-control" name="title" value="${escapeHTML(review.title)}" maxlength="80" required>
                        </div>
                        <div class="mb-3">
                            <label class="form-label">Autor</label>
                            <input class="form-control" name="author" value="${escapeHTML(review.author)}" maxlength="50" required>
                        </div>
                        <div class="mb-3">
                            <label class="form-label">Puntuación</label>
                            <select class="form-select" name="rating" required>
                                ${[5, 4, 3, 2, 1].map((value) =>
                                    `<option value="${value}" ${Number(review.rating) === value ? 'selected' : ''}>${value}</option>`
                                ).join('')}
                            </select>
                        </div>
                        <div class="mb-3">
                            <label class="form-label">Reseña</label>
                            <textarea class="form-control" name="text" rows="4" minlength="10" maxlength="300" required>${escapeHTML(review.text)}</textarea>
                        </div>
                        <div class="d-flex justify-content-end gap-2">
                            <button type="button" class="btn btn-site-secondary cancel-edit-button" data-review-id="${review._id}">
                                Cancelar
                            </button>
                            <button type="submit" class="btn btn-site-primary">
                                Guardar cambios
                            </button>
                        </div>
                    </form>
                </article>
            `;

            const emptyMessage =
                reviewsList.querySelector('.empty-reviews-message') ||
                reviewsList.querySelector('p');

            if (emptyMessage && emptyMessage.textContent.includes('Todavía no hay reseñas')) {
                emptyMessage.remove();
            }

            reviewsList.insertAdjacentHTML('beforeend', reviewHTML);
            reviewForm.reset();
        } catch {
            notifyUser(
                'No se pudo crear la reseña',
                ['No se ha podido crear la reseña. Inténtalo de nuevo.']
            );
        } finally {
            uiFeedback?.setButtonLoading(submitButton, false, '', reviewForm);
        }
    });
}

// ---------- Show and hide inline edit forms ----------

if (reviewsList) {
    reviewsList.addEventListener('click', function (event) {
        const editButton = event.target.closest('.edit-review-button');
        if (editButton) {
            const reviewCard = editButton.closest('.review-card');
            if (!reviewCard) return;

            const content = reviewCard.querySelector('.review-content');
            const actions = reviewCard.querySelector('.review-actions');
            const form = reviewCard.querySelector('.edit-review-form');

            if (content && actions && form) {
                content.hidden = true;
                actions.hidden = true;
                form.hidden = false;
            }
            return;
        }

        const cancelButton = event.target.closest('.cancel-edit-button');
        if (cancelButton) {
            const reviewCard = cancelButton.closest('.review-card');
            if (!reviewCard) return;

            const content = reviewCard.querySelector('.review-content');
            const actions = reviewCard.querySelector('.review-actions');
            const form = reviewCard.querySelector('.edit-review-form');

            if (content && actions && form) {
                form.elements.title.value = content.querySelector('.review-title').textContent;
                form.elements.author.value = content.querySelector('.review-author').textContent;
                const ratingStars = content.querySelector('.review-rating').textContent;
                form.elements.rating.value = Array.from(ratingStars).filter((ch) => ch === '⭐').length;
                form.elements.text.value = content.querySelector('.review-text').textContent;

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

        const submitButton = form.querySelector('button[type="submit"]');
        const formData = new FormData(form);
        uiFeedback?.setButtonLoading(submitButton, true, 'Guardando…', form);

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
                    'No se pudo actualizar la reseña',
                    data.errors || ['No se ha podido actualizar la reseña.']
                );
                return;
            }

            const review = data.review;
            const reviewCard = form.closest('.review-card');
            if (!reviewCard) return;

            reviewCard.querySelector('.review-title').textContent = review.title;
            reviewCard.querySelector('.review-author').textContent = review.author;
            reviewCard.querySelector('.review-rating').textContent = review.ratingStars;
            reviewCard.querySelector('.review-text').textContent = review.text;

            form.elements.title.value = review.title;
            form.elements.author.value = review.author;
            form.elements.rating.value = review.rating;
            form.elements.text.value = review.text;

            form.hidden = true;
            reviewCard.querySelector('.review-content').hidden = false;
            reviewCard.querySelector('.review-actions').hidden = false;
        } catch {
            notifyUser(
                'No se pudo actualizar la reseña',
                ['No se ha podido actualizar la reseña. Inténtalo de nuevo.']
            );
        } finally {
            uiFeedback?.setButtonLoading(submitButton, false, '', form);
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
        const deleteButton = form.querySelector('button[type="submit"]');
        if (!reviewCard || !deleteButton) return;

        uiFeedback?.setButtonLoading(deleteButton, true, 'Borrando…', form);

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
                    data.errors || ['No se ha podido eliminar la reseña.']
                );
                return;
            }

            reviewCard.remove();

            if (!reviewsList.querySelector('.review-card')) {
                const emptyMessage = document.createElement('p');
                emptyMessage.className = 'empty-reviews-message';
                emptyMessage.textContent = 'Todavía no hay reseñas para este producto.';
                reviewsList.appendChild(emptyMessage);
            }
        } catch {
            notifyUser(
                'No se pudo eliminar la reseña',
                ['No se ha podido eliminar la reseña. Inténtalo de nuevo.']
            );
        } finally {
            uiFeedback?.setButtonLoading(deleteButton, false, '', form);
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