import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { BACKEND_DIR } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { api } from './routes/index.js';

export const app = express();

// Security headers. upgrade-insecure-requests band hai kyunki local app http par chalti hai.
app.use(helmet({
  contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } },
  strictTransportSecurity: false,
}));
app.use(express.json({ limit: '50kb' }));

app.use('/api', api);
app.use('/api', notFound);

// Frontend bhi yahi server deta hai, isliye alag frontend server ya CORS ki zarurat nahi.
app.use('/vendor', express.static(path.join(BACKEND_DIR, 'node_modules/chart.js/dist')));
app.use(express.static(path.join(BACKEND_DIR, '../frontend'), { extensions: ['html'] }));

app.use(errorHandler);
