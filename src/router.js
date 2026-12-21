
import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { ObjectId } from 'mongodb';

import * as products from './products.js';
import { setTimeout } from 'node:timers/promises';

const router = express.Router();
export default router;

const upload = multer({ dest: products.UPLOADS_FOLDER });
const categories = ['Cartas', 'Peluches', 'Figuras', 'Ropa', 'Accesorios'];


// ---------- Async route helper ----------

function asyncRoute(handler) {
    return (req, res, next) => handler(req, res, next).catch(next);
}


// ---------- Rendering helpers ----------

function renderConfirmation(res, { title, message, backUrl, backText }) {
    res.render('confirmation', {
        pageTitle: title,
        title,
        message,
        backUrl,
        backText
    });
}

function renderError(res, status, { message, backUrl, backText }) {
    res.status(status).render('error', {
        pageTitle: 'Error',
        message,
        backUrl,
        backText
    });
}

function renderNotFound(res, message = 'Producto no encontrado.') {
    renderError(res, 404, { message });
}

function renderProductForm(res, product = {}) {
    const isEdit = Boolean(product._id);

    res.render('new-product', {
        pageTitle: isEdit ? 'Editar producto' : 'Nuevo producto',
        isEdit,
        product,
        formAction: isEdit
            ? `/products/${product._id}/edit`
            : '/products/new',
        cancelUrl: isEdit ? `/products/${product._id}` : '/',
        categoryOptions: categories.map((name) => ({
            name,
            selected: name === product.category
        }))
    });
}


// ---------- Data helpers ----------

function trimmedField(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function today() {
    return new Date().toISOString().slice(0, 10);
}

async function findProduct(id) {
    return ObjectId.isValid(id)
        ? await products.getProduct(id)
        : null;
}

function findReview(product, reviewId) {
    return product?.reviews?.find(
        (review) => review._id.toString() === reviewId
    ) ?? null;
}

function ratingValue(rating) {
    if (typeof rating === 'string') {
        const normalized = rating.replace(/\uFE0F/g, '');

        if (/^⭐{1,5}$/.test(normalized)) {
            return Array.from(normalized).length;
        }
    }

    const value = Number(rating);

    return Number.isInteger(value) && value >= 1 && value <= 5
        ? value
        : 0;
}

function starsForRating(rating) {
    return '⭐'.repeat(ratingValue(rating));
}

async function removeUpload(imagePath) {
    if (!imagePath?.startsWith('/uploads/')) {
        return;
    }

    const filename = basename(imagePath);
    const uploadsRoot = resolve(products.UPLOADS_FOLDER);
    const targetPath = resolve(join(uploadsRoot, filename));

    if (!targetPath.startsWith(uploadsRoot + '/')) {
        return;
    }

    await fs.rm(targetPath, { force: true });
}

async function isAllowedProductImage(file) {
    const extension = extname(file.originalname).toLowerCase();
    const handle = await fs.open(file.path, 'r');

    try {
        const header = Buffer.alloc(8);

        const { bytesRead } = await handle.read(
            header,
            0,
            header.length,
            0
        );

        const isPng =
            extension === '.png' &&
            file.mimetype === 'image/png' &&
            bytesRead === 8 &&
            header.equals(
                Buffer.from([
                    0x89, 0x50, 0x4e, 0x47,
                    0x0d, 0x0a, 0x1a, 0x0a
                ])
            );

        const isJpeg =
            ['.jpg', '.jpeg'].includes(extension) &&
            file.mimetype === 'image/jpeg' &&
            bytesRead >= 3 &&
            header[0] === 0xff &&
            header[1] === 0xd8 &&
            header[2] === 0xff;

        return isPng || isJpeg;
    } finally {
        await handle.close();
    }
}


// ---------- Validation ----------

function readProductForm(body = {}) {
    return {
        title: trimmedField(body.title),
        text: trimmedField(body.text),
        price: trimmedField(body.price),
        category: trimmedField(body.category)
    };
}

async function validateProduct(product, currentId) {
    const errors = [];

    if (!product.title) {
        errors.push({
            field: 'title',
            message: 'El nombre es obligatorio.'
        });
    } else {
        if (!/^[A-ZÁÉÍÓÚÑ]/.test(product.title)) {
            errors.push({
                field: 'title',
                message: 'El nombre debe empezar por mayúscula.'
            });
        }

        if (product.title.length > 100) {
            errors.push({
                field: 'title',
                message: 'El nombre no puede superar los 100 caracteres.'
            });
        }

        const sameTitle = await products.findProductByTitle(product.title);

        if (sameTitle && sameTitle._id.toString() !== currentId) {
            errors.push({
                field: 'title',
                message: 'Ya existe un producto con ese nombre.'
            });
        }
    }

    if (product.text.length < 20 || product.text.length > 500) {
        errors.push({
            field: 'text',
            message: 'La descripción debe tener entre 20 y 500 caracteres.'
        });
    }

    if (!categories.includes(product.category)) {
        errors.push({
            field: 'category',
            message: 'Selecciona una categoría válida.'
        });
    }

    const price = Number(product.price);

    if (
        !/^\d+(?:\.\d{1,2})?$/.test(product.price) ||
        price <= 0 ||
        price > 10000
    ) {
        errors.push({
            field: 'price',
            message: 'Introduce un precio entre 0,01 y 10.000 € con un máximo de dos decimales.'
        });
    }

    return errors;
}

function readReviewForm(body = {}) {
    return {
        title: trimmedField(body.title),
        author: trimmedField(body.author),
        rating: Number(body.rating),
        text: trimmedField(body.text)
    };
}

function validateReview(review, product, currentReviewId) {
    const errors = [];

    if (!review.title) {
        errors.push('El título es obligatorio.');
    } else if (review.title.length > 80) {
        errors.push('El título no puede superar los 80 caracteres.');
    } else {
        const duplicateTitle = (product.reviews ?? []).some(
            (item) =>
                (!currentReviewId ||
                    item._id.toString() !== currentReviewId) &&
                typeof item.title === 'string' &&
                item.title.toLowerCase() === review.title.toLowerCase()
        );

        if (duplicateTitle) {
            errors.push('Ya existe una reseña con ese título.');
        }
    }

    if (!review.author) {
        errors.push('El autor es obligatorio.');
    } else if (review.author.length > 50) {
        errors.push('El autor no puede superar los 50 caracteres.');
    }

    if (
        !Number.isInteger(review.rating) ||
        review.rating < 1 ||
        review.rating > 5
    ) {
        errors.push('La puntuación debe estar entre 1 y 5.');
    }

    if (review.text.length < 10 || review.text.length > 300) {
        errors.push('La reseña debe tener entre 10 y 300 caracteres.');
    }

    return errors;
}


// ---------- Shared product processing ----------

async function saveProduct(req, res, existing) {
    const id = existing?._id.toString();
    const product = readProductForm(req.body);

    const uploadedImage = req.file
        ? '/uploads/' + req.file.filename
        : null;

    const removeImage = Boolean(
        existing && !uploadedImage && req.body?.removeImage === 'true'
    );

    const errors = await validateProduct(product, id);

    if (req.file) {
        if (!(await isAllowedProductImage(req.file))) {
            errors.push({
                field: 'image',
                message: 'La imagen debe ser un archivo PNG o JPEG válido.'
            });
        }
    } else if (!existing) {
        errors.push({
            field: 'image',
            message: 'Selecciona una imagen para el producto.'
        });
    }

    if (errors.length > 0) {
        await removeUpload(uploadedImage);

        if (res.locals.jsonResponse) {
            return res.status(400).json({
                errors: errors.map((error) => error.message),
                fieldErrors: errors
            });
        }

        return renderError(res, 400, {
            message: errors.map((error) => error.message).join(' '),
            backUrl: existing
                ? `/products/${id}/edit`
                : '/products/new',
            backText: existing
                ? 'Volver a editar el producto'
                : 'Volver a añadir producto'
        });
    }

    product.price = Number(product.price);

    if (uploadedImage) {
        product.image = uploadedImage;
    } else if (removeImage) {
        product.image = '/images/newproduct_icon.png_bg_removed.png.png';
    }

    if (existing) {
        await products.updateProduct(id, product);

        if (uploadedImage || removeImage) {
            await removeUpload(existing.image);
        }

        const productUrl = `/products/${id}`;

        const success = {
            title: 'Producto actualizado',
            message: 'Los cambios se han guardado correctamente.',
            backUrl: productUrl,
            backText: 'Ver producto',
            redirectUrl: productUrl
        };

        if (res.locals.jsonResponse) {
            return res.json(success);
        }

        return renderConfirmation(res, success);
    }

    const result = await products.addProduct({
        ...product,
        reviews: []
    });

    const productUrl = `/products/${result.insertedId}`;

    const success = {
        title: 'Producto creado',
        message: 'El producto se ha añadido correctamente.',
        backUrl: productUrl,
        backText: 'Ver producto',
        redirectUrl: productUrl
    };

    if (res.locals.jsonResponse) {
        return res.json(success);
    }

    return renderConfirmation(res, success);
}


// ---------- Main page ----------

router.get(
    '/',
    asyncRoute(async (req, res) => {
        const search = trimmedField(req.query.search);

        const category = categories.includes(req.query.category)
            ? req.query.category
            : '';

        const result = await products.getProducts(
            search,
            category,
            req.query.page
        );

        res.render('index', {
            pageTitle: 'Inicio',
            products: result.products,
            pages: result.pages,
            hasPrev: result.currentPage > 1,
            hasNext: result.currentPage < result.totalPages,
            search,
            category
        });
    })
);


// ---------- Infinite scroll ----------

router.get(
    '/loadmoreproducts',
    asyncRoute(async (req, res) => {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const search = trimmedField(req.query.search);

        const category = categories.includes(req.query.category)
            ? req.query.category
            : '';

        await setTimeout(500);

        const result = await products.getProducts(
            search,
            category,
            page,
            6
        );

        res.json({
            products: result.products,
            hasNext: result.currentPage < result.totalPages,
            nextPage: result.currentPage + 1
        });
    })
);


// ---------- Products ----------

router.get(
    '/api/products/title-availability',
    asyncRoute(async (req, res) => {
        const title = trimmedField(req.query.title);

        const excludeId = ObjectId.isValid(req.query.excludeId)
            ? req.query.excludeId
            : '';

        if (!title || title.length > 100) {
            return res.status(400).json({
                error: 'Introduce un nombre válido.'
            });
        }

        const sameTitle = await products.findProductByTitle(title);

        const available =
            !sameTitle || sameTitle._id.toString() === excludeId;

        res.json({ available });
    })
);

router.get('/products/new', (req, res) => {
    renderProductForm(res);
});

router.post(
    '/products/new',
    (req, res, next) => {
        res.locals.jsonResponse =
            req.get('Accept')?.includes('application/json') ?? false;
        next();
    },
    upload.single('image'),
    asyncRoute(async (req, res) => {
        await saveProduct(req, res, null);
    })
);


// ---------- Product detail ----------

router.get(
    '/products/:id',
    asyncRoute(async (req, res) => {
        const product = await findProduct(req.params.id);

        if (!product) {
            return renderNotFound(res);
        }

        const productId = product._id.toString();

        product.reviews = (product.reviews ?? []).map((review) => ({
            ...review,
            productId,
            ratingStars: starsForRating(review.rating),
            ratingOptions: [5, 4, 3, 2, 1].map((value) => ({
                value,
                selected: value === ratingValue(review.rating)
            }))
        }));

        res.render('detail', {
            pageTitle: product.title,
            product
        });
    })
);

router.get(
    '/products/:id/edit',
    asyncRoute(async (req, res) => {
        const product = await findProduct(req.params.id);

        if (!product) {
            return renderNotFound(res);
        }

        renderProductForm(res, product);
    })
);

router.post(
    '/products/:id/edit',
    (req, res, next) => {
        res.locals.jsonResponse =
            req.get('Accept')?.includes('application/json') ?? false;
        next();
    },
    upload.single('image'),
    asyncRoute(async (req, res) => {
        const existing = await findProduct(req.params.id);

        if (!existing) {
            await removeUpload(
                req.file ? '/uploads/' + req.file.filename : null
            );

            if (res.locals.jsonResponse) {
                return res.status(404).json({
                    errors: ['Producto no encontrado.']
                });
            }

            return renderNotFound(res);
        }

        await saveProduct(req, res, existing);
    })
);

router.post(
    '/products/:id/delete',
    (req, res, next) => {
        res.locals.jsonResponse =
            req.get('Accept')?.includes('application/json') ?? false;
        next();
    },
    asyncRoute(async (req, res) => {
        const product = ObjectId.isValid(req.params.id)
            ? await products.deleteProduct(req.params.id)
            : null;

        if (!product) {
            if (res.locals.jsonResponse) {
                return res.status(404).json({
                    errors: ['Producto no encontrado.']
                });
            }

            return renderNotFound(res);
        }

        await removeUpload(product.image);

        if (res.locals.jsonResponse) {
            return res.json({
                title: 'Producto eliminado',
                message: 'El producto y sus reseñas se han eliminado correctamente.',
                redirectUrl: '/'
            });
        }

        renderConfirmation(res, {
            title: 'Producto eliminado',
            message: 'El producto y sus reseñas se han eliminado correctamente.',
            backUrl: '/',
            backText: 'Volver a la página principal'
        });
    })
);


// ---------- Reviews ----------

// Check review title availability using AJAX
router.get(
    '/api/products/:id/reviews/title-availability',
    asyncRoute(async (req, res) => {
        const product = await findProduct(req.params.id);

        if (!product) {
            return res.status(404).json({
                error: 'Producto no encontrado.'
            });
        }

        const title = trimmedField(req.query.title);
        const excludeReviewId = trimmedField(req.query.excludeReviewId);

        if (!title || title.length > 80) {
            return res.status(400).json({
                error: 'Introduce un título válido.'
            });
        }

        if (
            excludeReviewId &&
            !ObjectId.isValid(excludeReviewId)
        ) {
            return res.status(400).json({
                error: 'Identificador de reseña no válido.'
            });
        }

        if (
            excludeReviewId &&
            !findReview(product, excludeReviewId)
        ) {
            return res.status(404).json({
                error: 'Reseña no encontrada.'
            });
        }

        const duplicateTitle = (product.reviews ?? []).some(
            (review) =>
                (!excludeReviewId ||
                    review._id.toString() !== excludeReviewId) &&
                typeof review.title === 'string' &&
                review.title.toLowerCase() === title.toLowerCase()
        );

        return res.json({
            available: !duplicateTitle
        });
    })
);


// Create review using AJAX or traditional form
router.post(
    '/products/:id/reviews/new',
    (req, res, next) => {
        res.locals.jsonResponse =
            req.get('Accept')?.includes('application/json') ?? false;
        next();
    },
    asyncRoute(async (req, res) => {
        const product = await findProduct(req.params.id);

        if (!product) {
            if (res.locals.jsonResponse) {
                return res.status(404).json({
                    errors: ['Producto no encontrado.']
                });
            }

            return renderNotFound(res);
        }

        const id = product._id.toString();
        const review = readReviewForm(req.body);
        const errors = validateReview(review, product);

        if (errors.length > 0) {
            if (res.locals.jsonResponse) {
                return res.status(400).json({ errors });
            }

            return renderError(res, 400, {
                message: errors.join(' '),
                backUrl: `/products/${id}`,
                backText: 'Volver al producto'
            });
        }

        const newReview = {
            _id: new ObjectId(),
            title: review.title,
            author: review.author,
            rating: review.rating,
            text: review.text,
            date: today()
        };

        const result = await products.addReview(id, newReview);

        if (result.matchedCount === 0) {
            throw new Error('The product was not found when saving the review.');
        }

        if (res.locals.jsonResponse) {
            return res.status(201).json({
                review: {
                    ...newReview,
                    _id: newReview._id.toString(),
                    productId: id,
                    ratingStars: starsForRating(newReview.rating)
                }
            });
        }

        return renderConfirmation(res, {
            title: 'Reseña creada',
            message: 'La reseña se ha creado correctamente.',
            backUrl: `/products/${id}`,
            backText: 'Ver producto'
        });
    })
);


// Edit review using AJAX or traditional form
router.post(
    '/products/:id/reviews/:reviewId/edit',
    (req, res, next) => {
        res.locals.jsonResponse =
            req.get('Accept')?.includes('application/json') ?? false;
        next();
    },
    asyncRoute(async (req, res) => {
        const { id, reviewId } = req.params;
        const product = await findProduct(id);

        if (!product || !findReview(product, reviewId)) {
            if (res.locals.jsonResponse) {
                return res.status(404).json({
                    errors: ['Producto o reseña no encontrados.']
                });
            }

            return renderNotFound(res, 'Reseña no encontrada.');
        }

        const review = readReviewForm(req.body);
        const errors = validateReview(review, product, reviewId);

        if (errors.length > 0) {
            if (res.locals.jsonResponse) {
                return res.status(400).json({ errors });
            }

            return renderError(res, 400, {
                message: errors.join(' '),
                backUrl: `/products/${id}/reviews/${reviewId}/edit`,
                backText: 'Volver a editar la reseña'
            });
        }

        const result = await products.updateReview(id, reviewId, review);

        if (result.matchedCount === 0) {
            if (res.locals.jsonResponse) {
                return res.status(404).json({
                    errors: ['No se ha encontrado la reseña.']
                });
            }

            return renderNotFound(res, 'Reseña no encontrada.');
        }

        if (res.locals.jsonResponse) {
            return res.json({
                review: {
                    ...review,
                    _id: reviewId,
                    productId: id,
                    ratingStars: starsForRating(review.rating)
                }
            });
        }

        return renderConfirmation(res, {
            title: 'Reseña actualizada',
            message: 'La reseña se ha actualizado correctamente.',
            backUrl: `/products/${id}`,
            backText: 'Ver producto'
        });
    })
);


// Delete review using AJAX or traditional form
router.post(
    '/products/:id/reviews/:reviewId/delete',
    (req, res, next) => {
        res.locals.jsonResponse =
            req.get('Accept')?.includes('application/json') ?? false;
        next();
    },
    asyncRoute(async (req, res) => {
        const { id, reviewId } = req.params;
        const product = await findProduct(id);

        if (!product || !findReview(product, reviewId)) {
            if (res.locals.jsonResponse) {
                return res.status(404).json({
                    errors: ['Producto o reseña no encontrados.']
                });
            }

            return renderNotFound(res, 'Reseña no encontrada.');
        }

        const result = await products.deleteReview(id, reviewId);

        if (result.modifiedCount === 0) {
            if (res.locals.jsonResponse) {
                return res.status(404).json({
                    errors: ['No se ha podido encontrar la reseña.']
                });
            }

            return renderNotFound(res, 'Reseña no encontrada.');
        }

        if (res.locals.jsonResponse) {
            return res.json({
                message: 'La reseña se ha eliminado correctamente.',
                reviewId
            });
        }

        return renderConfirmation(res, {
            title: 'Reseña eliminada',
            message: 'La reseña se ha eliminado correctamente.',
            backUrl: `/products/${id}`,
            backText: 'Volver al producto'
        });
    })
);


// ---------- Error handler ----------

router.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (res.locals.jsonResponse) {
        return res.status(500).json({
            errors: ['Ha ocurrido un error inesperado. Inténtalo de nuevo.']
        });
    }

    return renderError(res, 500, {
        message: 'Ha ocurrido un error inesperado. Inténtalo de nuevo.'
    });
});

