import '../layout.js';
import { api } from '../api.js';
import {
  $, createLoader, emptyState, formatCompactMoney, formatMoney, formatNumber, formatWholeMoney, html, setHtml,
  stockMeter, transactionTable,
} from '../ui.js';

const { Chart } = window;
const css = getComputedStyle(document.documentElement);
const color = (name) => css.getPropertyValue(name).trim();
const MAX_SLICES = 6;
let SERIES;

/** Chart ke colours CSS se aate hain. Dark mode badalne par dobara padhte hain. */
function readColors() {
  SERIES = [1, 2, 3, 4, 5, 6].map((n) => color(`--series-${n}`));
  Object.assign(Chart.defaults, { color: color('--muted'), borderColor: color('--grid') });
}
readColors();
Object.assign(Chart.defaults, { maintainAspectRatio: false, animation: false });
Chart.defaults.font.family = css.fontFamily;
Chart.defaults.plugins.legend.display = false;
Object.assign(Chart.defaults.plugins.tooltip, { padding: 10, boxPadding: 4, usePointStyle: true });

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const dayLabel = (date) => shortDay.format(new Date(`${date}T00:00:00`));

/** Chart + "View as table". Data khaali ho to chart ki jagah message dikhta hai. */
function drawChart(id, { hasData, empty, label, config, head, rows }) {
  const card = document.getElementById(id);
  const area = $('.chart-area', card);
  Chart.getChart($('canvas', area) ?? '')?.destroy();
  if (!hasData) {
    setHtml(area, html`<p class="chart-empty">${empty}</p>`);
    return;
  }
  setHtml(area, html`<div class="chart"><canvas role="img" aria-label="${label}"></canvas></div>
    <details><summary>View as table</summary><div class="table-wrap"><table>
      <thead><tr>${head.map((name, i) => html`<th class="${i > 0 && 'num'}">${name}</th>`)}</tr></thead>
      <tbody>${rows.map((row) => html`<tr>${row.map((value, i) => html`<td class="${i > 0 && 'num'}">${value}</td>`)}</tr>`)}</tbody>
    </table></div></details>`);
  new Chart($('canvas', area), config);
}

function showSummary(s) {
  // Har card: [label, value, chhota note, CSS class]
  const cards = [
    ['Inventory value', formatWholeMoney(s.total_inventory_value), 'Price × available quantity', 'hero'],
    ['Total products', formatNumber(s.total_products)],
    ['Stock units', formatNumber(s.total_stock_quantity)],
    ['Low stock products', formatNumber(s.low_stock_count), null, s.low_stock_count > 0 && 'alert'],
    ['Stock-in transactions', formatNumber(s.stock_in_transactions), `${formatNumber(s.stock_in_units)} units in`, 'half'],
    ['Stock-out transactions', formatNumber(s.stock_out_transactions), `${formatNumber(s.stock_out_units)} units out`, 'half'],
  ];
  setHtml($('#kpis'), cards.map(([label, value, note, type]) => html`<div class="kpi ${type}">
    <span>${label}</span><strong>${value}</strong>${note && html`<small>${note}</small>`}</div>`));
}

function showMovement(days) {
  const line = (label, key, stroke) => ({
    label, data: days.map((day) => day[key]), borderColor: stroke, borderWidth: 2,
    fill: true, backgroundColor: `${stroke}1f`, pointBackgroundColor: stroke, pointRadius: 0, pointHoverRadius: 5, pointHoverBorderColor: color('--surface'), pointHoverBorderWidth: 2,
  });
  drawChart('movement', {
    hasData: days.some((day) => day.stock_in || day.stock_out),
    empty: 'No stock movement in this period.',
    label: 'Line chart of units moved in and out each day',
    head: ['Day', 'Stock in', 'Stock out'],
    rows: days.filter((day) => day.stock_in || day.stock_out)
      .map((day) => [dayLabel(day.date), formatNumber(day.stock_in), formatNumber(day.stock_out)]),
    config: {
      type: 'line',
      data: { labels: days.map((day) => dayLabel(day.date)), datasets: [line('Stock in', 'stock_in', SERIES[0]), line('Stock out', 'stock_out', SERIES[1])] },
      options: {
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 24 } },
          y: { beginAtZero: true, border: { display: false }, ticks: { precision: 0, maxTicksLimit: 6 } },
        },
      },
    },
  });
}

/** Horizontal bar chart: top products aur category value dono isi se bante hain. */
function showBars(id, { items, name, value, format, axisFormat, label, empty, head }) {
  drawChart(id, {
    hasData: items.some((item) => value(item) > 0),
    empty, label, head,
    rows: items.map((item) => [name(item), format(value(item))]),
    config: {
      type: 'bar',
      data: {
        labels: items.map(name),
        datasets: [{ data: items.map(value), backgroundColor: SERIES[0], borderRadius: 4, maxBarThickness: 20 }],
      },
      options: {
        indexAxis: 'y',
        plugins: { tooltip: { displayColors: false, callbacks: { label: (point) => format(point.raw) } } },
        scales: {
          x: { beginAtZero: true, border: { display: false }, ticks: { precision: 0, maxTicksLimit: 5, callback: (tick) => axisFormat(tick) } },
          y: {
            grid: { display: false },
            ticks: {
              callback(index) {
                const text = this.getLabelForValue(index);
                return text.length > 20 ? `${text.slice(0, 19)}…` : text;
              },
            },
          },
        },
      },
    },
  });
}

function showDistribution(categories) {
  const sorted = categories.filter((c) => c.total_quantity > 0).sort((a, b) => b.total_quantity - a.total_quantity);
  // Zyada categories ho to chhoti wali "Other" me jod do, warna chart padha nahi jata.
  const slices = sorted.length <= MAX_SLICES ? sorted : [
    ...sorted.slice(0, MAX_SLICES - 1),
    { category: 'Other', total_quantity: sorted.slice(MAX_SLICES - 1).reduce((sum, c) => sum + c.total_quantity, 0) },
  ];
  const total = slices.reduce((sum, c) => sum + c.total_quantity, 0);
  const share = (value) => `${((value / total) * 100).toFixed(1)}%`;
  drawChart('distribution', {
    hasData: total > 0,
    empty: 'No stock available yet.',
    label: 'Doughnut chart of stock units by category',
    head: ['Category', 'Units', 'Share'],
    rows: slices.map((c) => [c.category, formatNumber(c.total_quantity), share(c.total_quantity)]),
    config: {
      type: 'doughnut',
      data: {
        labels: slices.map((c) => c.category),
        datasets: [{ data: slices.map((c) => c.total_quantity), backgroundColor: SERIES, borderColor: color('--surface'), borderWidth: 2 }],
      },
      options: {
        cutout: '62%',
        plugins: {
          legend: { display: true, position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 14 } },
          tooltip: { callbacks: { label: (point) => ` ${formatNumber(point.raw)} units (${share(point.raw)})` } },
        },
      },
    },
  });
}

function showDashboard(data) {
  showSummary(data.summary);
  showMovement(data.daily_movement);
  showBars('top-products', {
    items: data.top_stock_out_products, name: (p) => p.name, value: (p) => p.units_out,
    format: (units) => `${formatNumber(units)} units`, axisFormat: formatNumber,
    label: 'Bar chart of products with the most units out', empty: 'No stock-out recorded yet.', head: ['Product', 'Units out'],
  });
  showDistribution(data.category_inventory);
  showBars('category-value', {
    items: data.category_inventory, name: (c) => c.category, value: (c) => c.total_value,
    format: formatMoney, axisFormat: formatCompactMoney,
    label: 'Bar chart of inventory value by category', empty: 'No stock value yet.', head: ['Category', 'Value'],
  });
  setHtml($('#alerts'), data.low_stock_products.length
    ? html`<ul class="restock">${data.low_stock_products.map((p) => html`<li>
        <div><strong>${p.name}</strong><small>${p.quantity === 0 ? 'Out of stock' : `${formatNumber(p.quantity)} left`}, minimum ${formatNumber(p.min_stock_level)}</small>${stockMeter(p)}</div>
        <a class="button small" href="/stock?type=IN&product=${p.id}" aria-label="Restock ${p.name}">Restock</a></li>`)}</ul>`
    : emptyState('All stocked up', 'No product is below its minimum level.'));
  setHtml($('#recent'), data.recent_transactions.length ? transactionTable(data.recent_transactions)
    : emptyState('No stock movements yet', 'Add a product or record a stock-in to get started.'));
}

// Poora dashboard ek hi API call se bharta hai.
const load = createLoader($('#status'));
let data;
const loadDashboard = () => load(async () => {
  data = await api.get(`/dashboard/analytics?days=${$('#days').value}`);
  return () => {
    $('#status').replaceChildren();
    $('#dashboard').hidden = false; // chart banne se pehle dikhana zaruri hai, warna uska size 0 aata hai
    showDashboard(data);
  };
});
$('#days').addEventListener('change', loadDashboard);
window.addEventListener('themechange', () => { readColors(); if (data) showDashboard(data); });
loadDashboard();
