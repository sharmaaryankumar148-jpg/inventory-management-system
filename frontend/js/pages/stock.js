import '../layout.js';
import { api, toQuery } from '../api.js';
import { attachPreview, stockFields, stockText, submitMovement } from '../stockForm.js';
import {
  $, createLoader, debounce, emptyState, formatNumber, handleSubmit, html, setHtml, statusBadge, toast, transactionTable,
} from '../ui.js';

const form = $('#movement');
const search = $('#product-search');
const loadResults = createLoader($('#results'));
const loadRecent = createLoader($('#recent'));
let product = null;
const params = new URLSearchParams(window.location.search);
let type = params.get('type') === 'OUT' ? 'OUT' : 'IN';

/** Step 1: product dhundo. Hazaaron products ho tab bhi sirf 6 result aate hain. */
function searchProducts() {
  return loadResults(async () => {
    const { items } = await api.get(`/products${toQuery({ search: search.value.trim(), limit: 6 })}`);
    return () => {
      setHtml($('#results'), items.length
        ? html`<ul class="picker">${items.map((p) => html`<li><button type="button" data-id="${p.id}" aria-pressed="${p.id === product?.id}">
            <span><strong>${p.name}</strong><small>${p.category}</small></span>
            <span class="picker-stock">${formatNumber(p.quantity)} ${statusBadge(p.status)}</span></button></li>`)}</ul>`
        : emptyState('No products found', 'Check the spelling, or add the product first.', html`<a class="button" href="/products?new=1">Add product</a>`));
      $('#results').querySelectorAll('[data-id]').forEach((button) => button.addEventListener('click', () => {
        product = items.find((p) => p.id === Number(button.dataset.id));
        $('#results').querySelectorAll('[data-id]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
        showForm();
      }));
    };
  });
}

/** Step 2: chune hue product ka form. Type (IN/OUT) badalne par bhi yahi dobara banta hai. */
function showForm() {
  for (const tab of document.querySelectorAll('[data-type]')) tab.setAttribute('aria-pressed', String(tab.dataset.type === type));
  const submit = $('[type=submit]', form);
  submit.textContent = stockText(type).submit;
  submit.hidden = !product;
  $('.form-error', form).hidden = true;
  if (!product) {
    setHtml($('#fields'), html`<p class="muted">Select a product from the list to continue.</p>`);
    return;
  }
  setHtml($('#fields'), html`<h3>${product.name}</h3>${stockFields(type, product)}`);
  attachPreview(form, type, product);
  $('[name=quantity]', form).focus();
}

const showRecent = () => loadRecent(async () => {
  const { items } = await api.get('/transactions?limit=8');
  return () => setHtml($('#recent'), items.length ? transactionTable(items)
    : emptyState('No stock movements yet', 'Record a stock-in and it will appear here.'));
});

for (const tab of document.querySelectorAll('[data-type]')) {
  tab.addEventListener('click', () => { type = tab.dataset.type; showForm(); });
}
handleSubmit(form, async (values) => {
  const updated = await submitMovement(type, product, values);
  product = { ...product, ...updated };
  showForm();
  searchProducts();
  showRecent();
});
search.addEventListener('input', debounce(searchProducts));

// Dashboard ka "Restock" button /stock?type=IN&product=5 par bhejta hai, to product pehle se chuna hua mile.
if (params.has('product')) {
  try {
    ({ product } = await api.get(`/products/${encodeURIComponent(params.get('product'))}`));
  } catch (error) {
    toast(error.message, 'error');
  }
}
showForm();
// Quick search me "rice -5" likha ho to quantity bhi pehle se bhari aati hai. Save user hi karta hai.
if (product && params.has('quantity')) {
  const input = $('[name=quantity]', form);
  input.value = params.get('quantity');
  input.dispatchEvent(new Event('input'));
}
if (params.size) window.history.replaceState(null, '', '/stock'); // refresh par purana product dobara na chune
searchProducts();
showRecent();
