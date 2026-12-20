
document.addEventListener('DOMContentLoaded', function() {

    const form = document.getElementById('deleteProductForm');

    if (!form) return;

    const uiFeedback = new UiFeedback();

    form.addEventListener('submit', function(event) {
        event.preventDefault();

        const productTitle = form.dataset.productTitle;

        uiFeedback.confirm({
            title: 'Eliminar producto',
            message: `¿Estás seguro de que quieres eliminar "${productTitle}"? Esta acción no se puede deshacer.`,
            confirmText: 'Borrar',
            confirmVariant: 'site-danger',

            onConfirm: () => {
                form.submit();
            }
        });
    });

});
