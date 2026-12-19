import '../layout.js';
import { api, download, saveFile } from '../api.js';
import { loadReorder, reorderCsv, showReorder } from '../reorder.js';
import { $, createLoader, emptyState, formatMoney, formatNumber, html, setHtml, shareBar, statusBadge, stockMeter, toast } from '../ui.js';

const content = $('#report');
const load = createLoader(content);

const showLowStock = ({ count, products }) => setHtml(content, !count
  ? emptyState('Nothing is running low', 'Every product is above its minimum stock level.')
  : html`<p class="summary">${formatNumber(count)} ${count === 1 ? 'product is' : 'products are'} at or below minimum stock.</p>
    <div class="table-wrap"><table>
      <thead><tr><th>Product</th><th>Category</th><th>Available</th><th class="num">Minimum</th><th>Status</th></tr></thead>
      <tbody>${products.map((p) => html`<tr><td>${p.name}</td><td>${p.category}</td>
        <td class="stock-cell">${formatNumber(p.quantity)}${stockMeter(p)}</td><td class="num">${formatNumber(p.min_stock_level)}</td>
        <td>${statusBadge(p.status)}</td></tr>`)}</tbody></table></div>`);

const showValuation = ({ total_value: total, categories, products }) => setHtml(content, !products.length
  ? emptyState('No products to value', 'Add products to see what your stock is worth.')
  : html`<p class="summary">Total stock value <strong>${formatMoney(total)}</strong></p>
    <h2>By category</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Category</th><th class="num">Products</th><th class="num">Units</th><th class="num">Stock value</th><th>Share of total</th></tr></thead>
      <tbody>${categories.map((c) => html`<tr><td>${c.category}</td><td class="num">${formatNumber(c.product_count)}</td>
        <td class="num">${formatNumber(c.total_quantity)}</td><td class="num">${formatMoney(c.total_value)}</td>
        <td>${shareBar(total ? (c.total_value / total) * 100 : 0)}</td></tr>`)}</tbody></table></div>
    <h2>By product</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Product</th><th>Category</th><th class="num">Unit price</th><th class="num">Available</th><th class="num">Stock value</th></tr></thead>
      <tbody>${products.map((p) => html`<tr><td>${p.name}</td><td>${p.category}</td><td class="num">${formatMoney(p.price)}</td>
        <td class="num">${formatNumber(p.quantity)}</td><td class="num">${formatMoney(p.stock_value)}</td></tr>`)}</tbody>
      <tfoot><tr><td colspan="4">Total</td><td class="num">${formatMoney(total)}</td></tr></tfoot></table></div>`);

const REPORTS = {
  reorder: { get: loadReorder, show: (data) => showReorder(content, data), file: 'reorder-list.csv' },
  'low-stock': { get: () => api.get('/reports/low-stock'), show: showLowStock, file: 'low-stock-report.csv' },
  valuation: { get: () => api.get('/reports/valuation'), show: showValuation, file: 'stock-valuation-report.csv' },
};
// URL ka #reorder, #low-stock ya #valuation decide karta hai ki kaunsi report dikhegi.
const currentReport = () => (Object.hasOwn(REPORTS, window.location.hash.slice(1)) ? window.location.hash.slice(1) : 'reorder');

function showReport() {
  const name = currentReport();
  for (const tab of document.querySelectorAll('.report-links a')) {
    tab.toggleAttribute('aria-current', tab.hash === `#${name}`);
  }
  content.replaceChildren();
  load(async () => {
    const data = await REPORTS[name].get();
    return () => REPORTS[name].show(data);
  });
}

$('#export').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const name = currentReport();
  button.disabled = true;
  try {
    const { file } = REPORTS[name];
    if (name === 'reorder') saveFile(reorderCsv(), file); // order quantity user ne badli ho sakti hai, isliye ye file yahin banti hai
    else await download(`/reports/${name}?format=csv`, file);
    toast(`Exported ${file}.`);
  } catch (error) {
    toast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
});
window.addEventListener('hashchange', showReport);
showReport();
