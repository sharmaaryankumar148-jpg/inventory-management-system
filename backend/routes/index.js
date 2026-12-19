import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as auth from '../controllers/authController.js';
import * as dashboard from '../controllers/dashboardController.js';
import * as products from '../controllers/productController.js';
import * as reports from '../controllers/reportController.js';
import * as stock from '../controllers/stockController.js';
import { requireAuth } from '../middleware/auth.js';

export const api = Router();

// Password guessing rokne ke liye: 15 minute me 20 galat attempts. Sahi login count nahi hota.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts. Please try again in 15 minutes.' } },
});

// Public routes
api.post('/auth/register', authLimiter, auth.register);
api.post('/auth/login', authLimiter, auth.login);

// Is line ke neeche ke saare routes ke liye login zaruri hai.
api.use(requireAuth);

api.get('/auth/me', auth.me);

// '/categories' ko '/:id' se pehle rakhna zaruri hai, warna Express "categories" ko ID samjhega.
api.get('/products/categories', products.categories);
api.route('/products').get(products.list).post(products.create);
api.route('/products/:id').get(products.get).put(products.update).delete(products.remove);

api.post('/products/:id/stock-in', stock.stockIn);
api.post('/products/:id/stock-out', stock.stockOut);
api.get('/products/:id/transactions', stock.listForProduct);
api.get('/transactions', stock.listAll);

api.get('/reports/low-stock', reports.lowStock);
api.get('/reports/valuation', reports.valuation);

api.get('/dashboard/analytics', dashboard.analytics);
