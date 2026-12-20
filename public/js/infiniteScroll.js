
document.addEventListener('DOMContentLoaded', function() {

    const container = document.getElementById('products-container');
    const loadingIndicator = document.getElementById('products-loading');

    if (!container || !window.pokeData) return;

    let page = window.pokeData.currentPage;
    let loading = false;
    let hasMore = window.pokeData.hasMore === 'true';

    const search = window.pokeData.search || '';
    const category = window.pokeData.category || '';

    async function fetchProducts(page) {
        const params = new URLSearchParams({ page, search, category });

        const response = await fetch('/loadmoreproducts?' + params.toString());

        if (!response.ok) {
            throw new Error('Error loading products');
        }

        return await response.json();
    }

    function renderProducts(products) {
        products.forEach(product => {
            const col = document.createElement('div');
            col.className = 'col';

            col.innerHTML = `
                <a href="/products/${product._id}" class="card product-card h-100">
                    <img src="${product.image}" class="card-img-top product-image" alt="">
                    <div class="card-body text-center">
                        <h3 class="product-name"></h3>
                        <p class="product-price mb-0"></p>
                    </div>
                </a>
            `;

            col.querySelector('.product-name').textContent = product.title;
            col.querySelector('.product-price').textContent = `${product.price} €`;

            container.appendChild(col);
        });
    }

    async function loadNextPage() {
        if (loading || !hasMore) return;

        loading = true;
        page++;

        // Show spinner
        loadingIndicator?.classList.remove('d-none');

        try {
            const data = await fetchProducts(page);

            renderProducts(data.products);
            hasMore = data.hasNext;

            if (!hasMore) {
                window.removeEventListener('scroll', checkScroll);
            }

        } catch (error) {
            console.error(error);
            page--;

        } finally {
            // Hide spinner and allow next request
            loadingIndicator?.classList.add('d-none');
            loading = false;
        }
    }

    function checkScroll() {
        if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 300) {
            loadNextPage();
        }
    }

    window.addEventListener('scroll', checkScroll);
    checkScroll();

});
