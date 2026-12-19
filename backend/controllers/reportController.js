import * as reportService from '../services/reportService.js';
import { sendCsv } from '../utils/csv.js';
import { parseOption } from '../utils/validators.js';

// ?format=csv ho to file download, warna normal JSON.
const wantsCsv = (req) => parseOption(req.query.format, ['csv', 'json']) === 'csv';

export async function lowStock(req, res) {
  const csv = wantsCsv(req);
  const products = await reportService.lowStock(req.user.id);
  if (!csv) return res.json({ count: products.length, products });
  return sendCsv(res, 'low-stock-report.csv',
    ['Product', 'Category', 'Available quantity', 'Minimum stock level', 'Status'],
    products.map((p) => [p.name, p.category, p.quantity, p.min_stock_level,
      p.status === 'OUT_OF_STOCK' ? 'Out of stock' : 'Low stock']));
}

export async function valuation(req, res) {
  const csv = wantsCsv(req);
  const report = await reportService.valuation(req.user.id);
  if (!csv) return res.json(report);
  return sendCsv(res, 'stock-valuation-report.csv',
    ['Product', 'Category', 'Unit price', 'Available quantity', 'Stock value'],
    [
      ...report.products.map((p) => [p.name, p.category, p.price, p.quantity, p.stock_value]),
      ['Total', '', '', '', report.total_value],
    ]);
}
