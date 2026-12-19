// Saare pages ke common UI helpers: safe HTML, formatting, toast, dialog, table states, pagination.
export const $ = (selector, root = document) => root.querySelector(selector);

class SafeHtml {
  constructor(value) { this.value = value; }
}
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function render(value) {
  if (Array.isArray(value)) return value.map(render).join('');
  if (value instanceof SafeHtml) return value.value;
  if (value == null || value === false) return '';
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** html`<td>${name}</td>`: har value apne aap escape hoti hai, isliye product name me <script> bhi ho to chalega nahi. */
export const html = (strings, ...values) =>
  new SafeHtml(strings.reduce((output, part, i) => output + render(values[i - 1]) + part));
export const setHtml = (element, content) => { element.innerHTML = render(content); };

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const wholeMoney = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });
const number = new Intl.NumberFormat('en-IN');
const dateTime = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const formatMoney = (value) => money.format(value);
export const formatWholeMoney = (value) => wholeMoney.format(value);
export const formatCompactMoney = (value) => compactMoney.format(value);
export const formatNumber = (value) => number.format(value);
export const formatDateTime = (value) => dateTime.format(new Date(value));

const STATUS = {
  IN_STOCK: ['good', 'In stock'],
  LOW_STOCK: ['warn', 'Low stock'],
  OUT_OF_STOCK: ['bad', 'Out of stock'],
};
export const statusBadge = (status) => html`<span class="badge ${STATUS[status][0]}">${STATUS[status][1]}</span>`;
export const typeBadge = (type) =>
  html`<span class="badge ${type === 'IN' ? 'in' : 'out'}">${type === 'IN' ? 'Stock in' : 'Stock out'}</span>`;

/** Transactions table. Dashboard, Stock, Transactions aur product details sab yahi use karte hain. */
export const transactionTable = (items, { showProduct = true, showUser = false } = {}) => html`
  <div class="table-wrap"><table>
    <thead><tr>
      <th>Date</th>${showProduct && html`<th>Product</th>`}<th>Type</th><th class="num">Quantity</th><th>Reason</th>
      ${showUser && html`<th>User</th><th class="num">ID</th>`}
    </tr></thead>
    <tbody>${items.map((t) => html`<tr>
      <td class="nowrap">${formatDateTime(t.created_at)}</td>
      ${showProduct && html`<td>${t.product_name}</td>`}
      <td>${typeBadge(t.type)}</td>
      <td class="num">${t.type === 'IN' ? '+' : '−'}${formatNumber(t.quantity)}</td>
      <td>${t.reason ?? html`<span class="muted">Not given</span>`}</td>
      ${showUser && html`<td>${t.username}</td><td class="num muted">${t.id}</td>`}
    </tr>`)}</tbody>
  </table></div>`;

export const emptyState = (title, hint, action) =>
  html`<div class="state"><strong>${title}</strong><p>${hint}</p>${action}</div>`;

/**
 * Data load karne ka common flow: pehle loading, phir content, error aaye to Retry button.
 * Jaldi-jaldi search karne par purana slow response naye result ko overwrite nahi kar sakta.
 */
export function createLoader(element) {
  let latest = 0;
  return async function load(work) {
    latest += 1;
    const current = latest;
    element.setAttribute('aria-busy', 'true');
    if (!element.hasChildNodes()) setHtml(element, html`<div class="state loading">Loading…</div>`);
    try {
      const show = await work();
      if (current === latest) show();
    } catch (error) {
      if (current !== latest) return;
      setHtml(element, html`<div class="state error"><strong>Could not load this data</strong>
        <p>${error.message}</p><button class="button" type="button" data-retry>Try again</button></div>`);
      $('[data-retry]', element).addEventListener('click', () => { element.replaceChildren(); load(work); });
    } finally {
      if (current === latest) element.removeAttribute('aria-busy');
    }
  };
}

/** Upar-daayein chhota notification. Success 4 second me hat jata hai, error 7 second me. */
export function toast(message, type = 'success') {
  let area = $('#toasts');
  if (!area) {
    area = document.createElement('div');
    area.id = 'toasts';
    area.setAttribute('role', 'status');
    document.body.append(area);
  }
  const item = document.createElement('div');
  item.className = `toast ${type}`;
  item.textContent = message;
  area.append(item);
  setTimeout(() => item.remove(), type === 'success' ? 4000 : 7000);
}

/** Server ke field errors ko form me sahi jagah dikhata hai. */
export function showFormError(form, error) {
  const box = $('.form-error', form);
  box.textContent = error?.message ?? '';
  box.hidden = !error;
  for (const input of form.elements) {
    if (input.name) input.toggleAttribute('aria-invalid', Boolean(error?.fields?.[input.name]));
  }
}

/** Form submit: double click rokta hai, error form ke andar dikhata hai. */
export function handleSubmit(form, work) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('[type=submit]', form);
    if (button.disabled) return;
    button.disabled = true;
    showFormError(form, null);
    try {
      await work(Object.fromEntries(new FormData(form)));
    } catch (error) {
      showFormError(form, error);
    } finally {
      button.disabled = false;
    }
  });
}

/** Popup. onSubmit diya to form banta hai, warna sirf Close button wali details window. */
export function openDialog({ title, body, submitLabel, danger = false, wide = false, onSubmit }) {
  const dialog = document.createElement('dialog');
  dialog.className = wide ? 'wide' : '';
  setHtml(dialog, html`<form>
    <h2>${title}</h2>
    <p class="form-error" role="alert" hidden></p>
    <div class="dialog-body">${body}</div>
    <div class="dialog-actions">
      <button class="button" type="button" data-close>${onSubmit ? 'Cancel' : 'Close'}</button>
      ${onSubmit && html`<button class="button ${danger ? 'danger' : 'primary'}" type="submit">${submitLabel}</button>`}
    </div></form>`);
  const form = $('form', dialog);
  const dismiss = () => { dialog.close(); dialog.remove(); };
  if (onSubmit) handleSubmit(form, async (values) => { await onSubmit(values); dismiss(); });
  else form.addEventListener('submit', (event) => event.preventDefault());
  $('[data-close]', dialog).addEventListener('click', dismiss);
  dialog.addEventListener('close', () => dialog.remove()); // Esc key se band karne par
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/** Previous / Next buttons. */
export function renderPagination(element, { page, pages, total, limit }, onChange) {
  const from = total ? (page - 1) * limit + 1 : 0;
  setHtml(element, html`<span>${from}–${Math.min(page * limit, total)} of ${formatNumber(total)}</span>
    <div><button class="button small" type="button" data-page="${page - 1}" ${page <= 1 && 'disabled'}>Previous</button>
    <span>Page ${page} of ${pages}</span>
    <button class="button small" type="button" data-page="${page + 1}" ${page >= pages && 'disabled'}>Next</button></div>`);
  element.hidden = total === 0;
  element.querySelectorAll('[data-page]').forEach((button) =>
    button.addEventListener('click', () => onChange(Number(button.dataset.page))));
}

/** User typing roke tabhi search ho, har key par API call na jaye. */
export function debounce(work, wait = 300) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => work(...args), wait); };
}
