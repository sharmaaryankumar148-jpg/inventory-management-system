// Reorder planner: pichhli bikri dekhkar batata hai kaunsa product kab khatam hoga aur kitna mangwana hai.
// Iske liye alag API nahi hai. Products aur transactions ki maujooda API se browser me hi hisaab hota hai.
import { getAll } from './api.js';
import { toCsv } from './csv.js';
import { $, emptyState, formatDate, formatNumber, formatWholeMoney, html, setHtml, stockMeter, toast } from './ui.js';

const DAY = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 30; // pichhle 30 din ki bikri dekhte hain
const MIN_HISTORY = 7; // naye product par kam se kam 7 din, warna ek din ki bikri se anuman galat aata hai
const RANGES = [7, 15, 30];

let coverDays = 15;
let order = [];

/**
 * Har product ka hisaab:
 *   roz ki bikri = stock-out units / din
 *   kitne din chalega = available / roz ki bikri
 *   order = (roz ki bikri x aage ke din) + minimum stock - available
 */
export function planOrder(products, stockOuts, days, now = Date.now()) {
  const unitsOut = new Map();
  for (const t of stockOuts) {
    if (now - new Date(t.created_at) <= HISTORY_DAYS * DAY) {
      unitsOut.set(t.product_id, (unitsOut.get(t.product_id) ?? 0) + t.quantity);
    }
  }
  return products
    .map((p) => {
      const age = (now - new Date(p.created_at)) / DAY;
      const perDay = (unitsOut.get(p.id) ?? 0) / Math.min(HISTORY_DAYS, Math.max(MIN_HISTORY, age));
      return {
        ...p,
        perDay,
        daysLeft: p.quantity === 0 ? 0 : p.quantity / perDay, // bikri 0 ho to Infinity, yani khatam nahi hoga
        suggested: Math.max(0, Math.ceil(perDay * days + p.min_stock_level - p.quantity - 1e-9)),
      };
    })
    .filter((p) => p.suggested > 0)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name));
}

/** Products aur 30 din ki stock-out history. 30 din se purani entry aate hi agla page nahi mangwate. */
export async function loadReorder() {
  const tooOld = (items) => items.some((t) => Date.now() - new Date(t.created_at) > HISTORY_DAYS * DAY);
  const [products, stockOuts] = await Promise.all([
    getAll('/products'), getAll('/transactions', { type: 'OUT' }, tooOld),
  ]);
  return { products, stockOuts };
}

function runsOut({ quantity, daysLeft }) {
  if (quantity === 0) return html`<span class="badge bad">Out of stock</span>`;
  if (!Number.isFinite(daysLeft)) return html`<span class="muted">No recent sales</span>`;
  const days = Math.floor(daysLeft);
  const label = days < 1 ? 'Within a day' : `In ${formatNumber(days)} ${days === 1 ? 'day' : 'days'}`;
  return html`<span class="badge ${daysLeft < coverDays ? 'warn' : 'good'}">${label}</span>`;
}

const perDayText = (value) => (value === 0 ? '0' : value < 0.1 ? 'Under 0.1' : value.toFixed(1));
const chosen = () => order.filter((p) => p.units > 0);

function orderMessage() {
  return [`Stock order, ${formatDate(Date.now())}`, '',
    ...chosen().map((p, i) => `${i + 1}. ${p.name}: ${formatNumber(p.units)}`)].join('\n');
}

export const reorderCsv = () => toCsv([
  ['Product', 'Category', 'Available', 'Minimum stock', 'Units out per day', 'Order quantity', 'Unit price', 'Order value'],
  ...chosen().map((p) => [p.name, p.category, p.quantity, p.min_stock_level, Number(p.perDay.toFixed(2)), p.units, p.price, Number((p.units * p.price).toFixed(2))]),
]);

/** Order quantity badalte hi total aur WhatsApp message dono update hote hain. */
function updateTotals(root) {
  const items = chosen();
  for (const p of order) $(`[data-value="${p.id}"]`, root).textContent = formatWholeMoney(p.units * p.price);
  $('#order-total', root).textContent = formatWholeMoney(items.reduce((sum, p) => sum + p.units * p.price, 0));
  $('#order-count', root).textContent = `${formatNumber(items.length)} ${items.length === 1 ? 'product' : 'products'}, at your unit price`;
  $('#send-order', root).href = `https://wa.me/?text=${encodeURIComponent(orderMessage())}`;
  for (const button of root.querySelectorAll('.order-actions .button')) button.toggleAttribute('inert', !items.length);
}

export function showReorder(root, data) {
  order = planOrder(data.products, data.stockOuts, coverDays).map((p) => ({ ...p, units: p.suggested }));
  setHtml(root, html`<div class="order-head">
      <fieldset class="chips" aria-label="Days of stock to order"><legend>Order enough stock for</legend>
        ${RANGES.map((days) => html`<label><input type="radio" name="cover" value="${days}" ${days === coverDays && 'checked'}><span>${days} days</span></label>`)}
      </fieldset>
      ${order.length > 0 && html`<div class="button-row order-actions">
        <button class="button" type="button" id="copy-order">Copy list</button>
        <a class="button primary" id="send-order" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a></div>`}
    </div>
    ${!order.length
      ? emptyState('Nothing to order', data.products.length ? `Your stock should last the next ${coverDays} days.` : 'Add products to start planning orders.')
      : html`<p class="summary">Order value <strong id="order-total"></strong><small id="order-count"></small></p>
      <div class="table-wrap"><table class="stack">
        <thead><tr><th>Product</th><th>Available</th><th class="num">Units out per day</th><th>Runs out</th><th>Order quantity</th><th class="num">Value</th></tr></thead>
        <tbody>${order.map((p) => html`<tr>
          <td class="full"><strong>${p.name}</strong> <small>${p.category}</small></td>
          <td class="stock-cell" data-label="Available">${formatNumber(p.quantity)} <small>min ${formatNumber(p.min_stock_level)}</small>${stockMeter(p)}</td>
          <td class="num" data-label="Units out per day">${perDayText(p.perDay)}</td>
          <td data-label="Runs out">${runsOut(p)}</td>
          <td data-label="Order quantity"><input class="compact units" type="number" inputmode="numeric" min="0" max="1000000" step="1" value="${p.units}" data-units="${p.id}" aria-label="Order quantity for ${p.name}"></td>
          <td class="num" data-label="Value"><span data-value="${p.id}"></span></td></tr>`)}</tbody></table></div>`}
    <details><summary>How this is worked out</summary>
      <p class="muted">Units out per day is the average of your stock-outs over the last ${HISTORY_DAYS} days. The order quantity covers that for the days you choose and still leaves the minimum stock on the shelf. It does not know about festivals or other sudden changes, so adjust the numbers before you order.</p>
    </details>`);

  for (const option of root.querySelectorAll('[name=cover]')) {
    option.addEventListener('change', () => {
      coverDays = Number(option.value);
      showReorder(root, data);
      $(`[name=cover][value="${coverDays}"]`, root).focus();
    });
  }
  if (!order.length) return;
  for (const input of root.querySelectorAll('[data-units]')) {
    input.addEventListener('input', () => {
      const units = Math.floor(Number(input.value));
      order.find((p) => p.id === Number(input.dataset.units)).units = Math.min(1000000, Math.max(0, units || 0));
      updateTotals(root);
    });
  }
  $('#copy-order', root).addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(orderMessage());
      toast('Order list copied.');
    } catch {
      toast('Your browser blocked copying. Use Export CSV instead.', 'error');
    }
  });
  updateTotals(root);
}
