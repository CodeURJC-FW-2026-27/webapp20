import express from 'express';
import mustacheExpress from 'mustache-express';
import bodyParser from 'body-parser';

import router from './router.js';
import './load_data.js';

const app = express();

// Template engine with partials (header and footer)
app.set('view engine', 'html');
app.engine('html', mustacheExpress('./views/partials', '.html'));
app.set('views', './views');

// Static files and uploaded images
app.use(express.static('./public'));
// Parse JSON data from AJAX requests
app.use(express.json());
app.use('/uploads', express.static('./uploads'));

app.use(bodyParser.urlencoded({ extended: true }));

app.use('/', router);

app.listen(3000, () => console.log('Web ready in http://localhost:3000/'));