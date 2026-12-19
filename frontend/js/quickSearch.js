// Quick search: Ctrl+K dabao aur kahin se bhi product ya page kholo.
// "rice -5" likhne par seedha stock-out form khulta hai jisme quantity 5 bhari hoti hai.
import { api, toQuery } from './api.js';
import { $, createLoader, debounce, formatNumber, html, setHtml, statusBadge } from './ui.js';

const SHORTCUTS = [
  ['Add a product', '/products?new=1'],
  ['Record stock in', '/stock?type=IN'],
  ['Record stock out', '/stock?type=OUT'],
  ['Plan an order', '/reports#reorder'],
  ['Products', '/products'],
  ['Transactions', '/transactions'],
  ['Stock valuation', '/reports#valuation'],
];

/** "rice -5" -> { name: 'rice', type: 'OUT', quantity: 5 }. Sirf "rice" ho to type null. */
export function parseQuick(text) {
  const match = text.trim().match(/^(.+?)\s+([+-])\s?(\d{1,7})$/);
  if (!match || Number(match[3]) === 0) return { name: text.trim(), type: null };
  return { name: match[1], type: match[2] === '+' ? 'IN' : 'OUT', quantity: Number(match[3]) };
}

const productLink = (p, { type, quantity }) => (type
  ? `/stock${toQuery({ type, product: p.id, quantity })}`
  : `/products?view=${p.id}`);

export function openQuickSearch() {
  if ($('dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'quick';
  setHtml(dialog, html`<input type="search" placeholder="Search products and pages" aria-label="Search products and pages" maxlength="120" autocomplete="off" autofocus>
    <div class="quick-results"></div>
    <p class="quick-hint">Type <kbd>rice +10</kbd> to add stock or <kbd>rice -5</kbd> to remove it</p>`);
  const input = $('input', dialog);
  const results = $('.quick-results', dialog);
  const load = createLoader(results);
  const links = () => [...results.querySelectorAll('a')];

  const search = () => load(async () => {
    const quick = parseQuick(input.value);
    const pages = quick.type ? [] : SHORTCUTS.filter(([label]) => label.toLowerCase().includes(quick.name.toLowerCase()));
    const products = quick.name ? (await api.get(`/products${toQuery({ search: quick.name, limit: 6 })}`)).items : [];
    return () => setHtml(results, products.length + pages.length === 0
      ? html`<p class="muted">Nothing matches “${quick.name}”.</p>`
      : html`<ul>${products.map((p) => html`<li><a href="${productLink(p, quick)}">
          <span><strong>${p.name}</strong><small>${quick.type
            ? `Stock ${quick.type === 'IN' ? 'in' : 'out'}: ${formatNumber(quick.quantity)}` : p.category}</small></span>
          <span class="picker-stock">${formatNumber(p.quantity)} ${statusBadge(p.status)}</span></a></li>`)}
        ${pages.map(([label, href]) => html`<li><a href="${href}">${label}</a></li>`)}</ul>`);
  });

  input.addEventListener('input', debounce(search, 150));
  dialog.addEventListener('keydown', async (event) => {
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      await search(); // jaldi Enter dabaya ho to purane result par na chala jaye
      links()[0]?.click();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const stops = [input, ...links()];
    const next = stops.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
    stops[(next + stops.length) % stops.length].focus();
  });
  dialog.addEventListener('click', (event) => {
    // Bahar click karne par band. Link usi page ka ho (jaise /reports#valuation) tab bhi band hona chahiye.
    if (event.target === dialog || event.target.closest('a')) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  search();
}

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openQuickSearch();
  }
});
