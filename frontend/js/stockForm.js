// Stock in/out form ka common hissa. Products page ka popup aur Stock page dono yahi use karte hain.
import { api } from './api.js';
import { $, formatNumber, html, openDialog, toast } from './ui.js';

const TEXT = {
  IN: { title: 'Stock in', submit: 'Add stock', path: 'stock-in', done: 'Added', reasons: ['Supplier delivery', 'Customer return', 'Stock count correction'] },
  OUT: { title: 'Stock out', submit: 'Remove stock', path: 'stock-out', done: 'Removed', reasons: ['Counter sales', 'Damaged', 'Expired', 'Stock count correction'] },
};
export const stockText = (type) => TEXT[type];

export const stockFields = (type, product) => html`
  <p class="available"><span>Available now</span><strong>${formatNumber(product.quantity)}</strong></p>
  <label>Quantity
    <input name="quantity" type="number" inputmode="numeric" min="1" max="${type === 'OUT' ? product.quantity : 1000000}" step="1" required autofocus>
  </label>
  <label>Reason <span class="muted">(optional)</span>
    <input name="reason" maxlength="200" list="reasons" autocomplete="off">
    <datalist id="reasons">${TEXT[type].reasons.map((reason) => html`<option value="${reason}">`)}</datalist>
  </label>
  <p class="preview" aria-live="polite"></p>`;

/** Quantity type karte hi dikhata hai ki baad me kitna stock bachega. */
export function attachPreview(root, type, product) {
  const input = $('[name=quantity]', root);
  input.addEventListener('input', () => {
    const quantity = Number(input.value);
    const after = type === 'IN' ? product.quantity + quantity : product.quantity - quantity;
    $('.preview', root).textContent = !Number.isInteger(quantity) || quantity < 1 ? ''
      : after < 0 ? `Only ${formatNumber(product.quantity)} available.`
        : `Stock after this: ${formatNumber(after)}`;
  });
}

export async function submitMovement(type, product, values) {
  const result = await api.post(`/products/${product.id}/${TEXT[type].path}`, {
    quantity: Number(values.quantity), reason: values.reason,
  });
  toast(`${TEXT[type].done} ${formatNumber(result.transaction.quantity)}. ${product.name} now has ${formatNumber(result.product.quantity)}.`);
  return result.product;
}

export function openStockDialog(type, product, onDone) {
  const dialog = openDialog({
    title: `${TEXT[type].title}: ${product.name}`,
    submitLabel: TEXT[type].submit,
    body: stockFields(type, product),
    onSubmit: async (values) => { await submitMovement(type, product, values); onDone(); },
  });
  attachPreview(dialog, type, product);
}
