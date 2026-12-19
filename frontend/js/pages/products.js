import '../layout.js';
import { api, toQuery } from '../api.js';
import { openImport } from '../importProducts.js';
import { openStockDialog } from '../stockForm.js';
import {
  $, createLoader, debounce, emptyState, formatDateTime, formatMoney, formatNumber, html, openDialog,
  renderPagination, setHtml, statusBadge, stockMeter, toast, transactionTable,
} from '../ui.js';

const table = $('#products');
const filters = $('#filters');
const load = createLoader(table);
let page = 1;
let products = [];
let categories = [];

/** Categories backend se aati hain. Filter dropdown aur form ke suggestions dono me use hoti hain. */
async function loadCategories() {
  ({ categories } = await api.get('/products/categories'));
  const selected = filters.category.value;
  setHtml(filters.category, html`<option value="">All categories</option>
    ${categories.map((category) => html`<option ${category === selected && 'selected'}>${category}</option>`)}`);
}

function showProducts({ items, pagination }) {
  products = items;
  const filtered = filters.search.value || filters.category.value || filters.status.value;
  if (!items.length) {
    setHtml(table, filtered
      ? emptyState('No products match', 'Try a different search or clear the filters.')
      : emptyState('No products yet', 'Add your first product to start tracking stock.',
        html`<button class="button primary" type="button" data-action="add">Add product</button>`));
  } else {
    setHtml(table, html`<div class="table-wrap"><table class="stack">
      <thead><tr><th>Product</th><th>Category</th><th class="num">Unit price</th><th>Available</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items.map((p) => html`<tr data-id="${p.id}">
        <td class="full"><button class="link" type="button" data-action="view">${p.name}</button> <small>#${p.id}</small></td>
        <td data-label="Category">${p.category}</td>
        <td class="num" data-label="Unit price">${formatMoney(p.price)}</td>
        <td class="stock-cell" data-label="Available">${formatNumber(p.quantity)} <small>min ${formatNumber(p.min_stock_level)}</small>${stockMeter(p)}</td>
        <td data-label="Status">${statusBadge(p.status)}</td>
        <td class="actions full">
          <button class="button small" type="button" data-action="in" aria-label="Stock in ${p.name}">In</button>
          <button class="button small" type="button" data-action="out" aria-label="Stock out ${p.name}" ${p.quantity === 0 && 'disabled'}>Out</button>
          <button class="button small" type="button" data-action="edit" aria-label="Edit ${p.name}">Edit</button>
          <button class="button small danger-text" type="button" data-action="delete" aria-label="Delete ${p.name}">Delete</button>
        </td></tr>`)}</tbody></table></div>`);
  }
  renderPagination($('#pagination'), pagination, (next) => { page = next; loadProducts(); });
}

function loadProducts() {
  return load(async () => {
    const params = { search: filters.search.value.trim(), category: filters.category.value, status: filters.status.value };
    let data = await api.get(`/products${toQuery({ ...params, page, limit: 10 })}`);
    // Last page ka aakhri product delete hua to pichle page par chale jao.
    if (page > data.pagination.pages) {
      page = data.pagination.pages;
      data = await api.get(`/products${toQuery({ ...params, page, limit: 10 })}`);
    }
    return () => showProducts(data);
  });
}

const refresh = () => Promise.all([loadProducts(), loadCategories().catch(() => {})]);

const productFields = (p) => html`
  <label>Name <input name="name" maxlength="120" required value="${p?.name}" autofocus></label>
  <label>Category <input name="category" maxlength="60" required value="${p?.category}" list="categories" autocomplete="off">
    <datalist id="categories">${categories.map((category) => html`<option value="${category}">`)}</datalist></label>
  <label>Description <span class="muted">(optional)</span>
    <textarea name="description" maxlength="500" rows="2">${p?.description}</textarea></label>
  <div class="field-row">
    <label>Unit price (₹) <input name="price" type="number" inputmode="decimal" min="0" max="9999999999.99" step="0.01" required value="${p?.price}"></label>
    ${!p && html`<label>Opening quantity <input name="quantity" type="number" inputmode="numeric" min="0" max="1000000" step="1" required value="0"></label>`}
    <label>Minimum stock <input name="min_stock_level" type="number" inputmode="numeric" min="0" max="1000000" step="1" required value="${p?.min_stock_level ?? 5}"></label>
  </div>
  ${p && html`<p class="muted">Available quantity is ${formatNumber(p.quantity)}. Change it with stock in or stock out, so the history stays complete.</p>`}`;

/** Add aur Edit dono ke liye ek hi form. product diya to edit, nahi diya to naya. */
function openProductForm(product) {
  openDialog({
    title: product ? 'Edit product' : 'Add product',
    submitLabel: product ? 'Save changes' : 'Add product',
    body: productFields(product),
    onSubmit: async (values) => {
      if (product) await api.put(`/products/${product.id}`, values);
      else await api.post('/products', values);
      toast(product ? `Saved ${values.name.trim()}.` : `Added ${values.name.trim()}.`);
      if (!product) page = 1;
      refresh();
    },
  });
}

async function openDetails({ id }) {
  try {
    const [{ product: p }, history] = await Promise.all([
      api.get(`/products/${id}`), api.get(`/products/${id}/transactions?limit=10`),
    ]);
    const { total } = history.pagination;
    openDialog({
      title: p.name,
      wide: true,
      body: html`<p>${p.description ?? html`<span class="muted">No description</span>`}</p>
        <dl class="details">
          <div><dt>Status</dt><dd>${statusBadge(p.status)}</dd></div>
          <div><dt>Category</dt><dd>${p.category}</dd></div>
          <div><dt>Unit price</dt><dd>${formatMoney(p.price)}</dd></div>
          <div><dt>Available</dt><dd>${formatNumber(p.quantity)}</dd></div>
          <div><dt>Minimum stock</dt><dd>${formatNumber(p.min_stock_level)}</dd></div>
          <div><dt>Stock value</dt><dd>${formatMoney(p.price * p.quantity)}</dd></div>
          <div><dt>Product ID</dt><dd>${p.id}</dd></div>
          <div><dt>Added</dt><dd>${formatDateTime(p.created_at)}</dd></div>
          <div><dt>Last updated</dt><dd>${formatDateTime(p.updated_at)}</dd></div>
        </dl>
        <h3>Stock history ${total > 10 && html`<span class="muted">(latest 10 of ${formatNumber(total)})</span>`}</h3>
        ${total ? transactionTable(history.items, { showProduct: false }) : html`<p class="muted">No stock movements yet.</p>`}`,
    });
  } catch (error) {
    toast(error.message, 'error');
  }
}

function confirmDelete(product) {
  openDialog({
    title: 'Delete product?',
    submitLabel: 'Delete product',
    danger: true,
    body: html`<p><strong>${product.name}</strong> and its full stock history will be deleted. This cannot be undone.</p>`,
    onSubmit: async () => {
      await api.delete(`/products/${product.id}`);
      toast(`Deleted ${product.name}.`);
      refresh();
    },
  });
}

const actions = {
  add: () => openProductForm(),
  import: () => openImport(() => { page = 1; refresh(); }),
  view: openDetails,
  edit: openProductForm,
  in: (product) => openStockDialog('IN', product, loadProducts),
  out: (product) => openStockDialog('OUT', product, loadProducts),
  delete: confirmDelete,
};
// Ek hi listener poori table ke buttons sambhalta hai (event delegation).
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = Number(button.closest('[data-id]')?.dataset.id);
  actions[button.dataset.action](products.find((product) => product.id === id));
});

const applyFilters = () => { page = 1; loadProducts(); };
filters.addEventListener('submit', (event) => event.preventDefault());
filters.search.addEventListener('input', debounce(applyFilters));
// Category dropdown aur status chips dono yahin sambhalte hain. Search ka apna listener upar hai.
filters.addEventListener('change', (event) => { if (event.target !== filters.search) applyFilters(); });

await refresh();
// Dashboard ka "Add product" button /products?new=1 par bhejta hai, aur quick search /products?view=5 par.
const params = new URLSearchParams(window.location.search);
if (params.size) window.history.replaceState(null, '', '/products');
if (params.has('new')) openProductForm();
if (params.has('view')) openDetails({ id: encodeURIComponent(params.get('view')) });
