
const reviewForm = document.getElementById('newReviewForm');
const reviewsList = document.getElementById('reviewsList');

if (reviewForm && reviewsList) {

    reviewForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        const formData = new FormData(reviewForm);

        try {
            const response = await fetch(reviewForm.action, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json'
                },
                body: new URLSearchParams(formData)
            });

            const data = await response.json();

            if (!response.ok) {
                alert(data.errors.join('\n'));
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

                        <form action="/products/${review.productId}/reviews/${review._id}/delete"
                            method="POST">
                            <button type="submit" class="btn btn-site-danger">
                                Borrar
                            </button>
                        </form>
                    </div>

                </article>
            `;

            const emptyMessage = reviewsList.querySelector('p');

            if (emptyMessage && emptyMessage.textContent.includes('Todavía no hay reseñas')) {
                emptyMessage.remove();
            }

            reviewsList.insertAdjacentHTML('beforeend', reviewHTML);

            reviewForm.reset();

        } catch (error) {
            alert('No se ha podido crear la reseña. Inténtalo de nuevo.');
        }
    });
}

function escapeHTML(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
