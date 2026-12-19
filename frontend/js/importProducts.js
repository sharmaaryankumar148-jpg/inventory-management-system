// CSV import: Excel ki list se ek saath bahut saare products add karna.
// Har row usi POST /products API se jati hai jo form use karta hai, isliye validation wahi rehti hai.
import { api, getAll, saveFile } from './api.js';
import { parseCsv, toCsv } from './csv.js';
import { $, formatNumber, html, openDialog, toast } from './ui.js';

const MAX_ROWS = 500;
const COLUMNS = ['name', 'category', 'price', 'quantity', 'min_stock_level', 'description'];
// Log apni sheet me alag naam likhte hain, isliye kuch aam naam bhi chalte hain.
const ALIASES = {
  product: 'name', 'product name': 'name', item: 'name', 'unit price': 'price', rate: 'price', mrp: 'price',
  stock: 'quantity', qty: 'quantity', available: 'quantity', 'opening quantity': 'quantity',
  minimum: 'min_stock_level', 'minimum stock': 'min_stock_level', 'min stock': 'min_stock_level', 'min stock level': 'min_stock_level',
};
const NUMBERS = ['price', 'quantity', 'min_stock_level'];

/** CSV text -> [{ line, product }]. Zaruri column na ho to saaf error. */
export function readProducts(text) {
  const [header, ...rows] = parseCsv(text);
  const columns = (header?.cells ?? []).map((title) => {
    const key = title.toLowerCase().replaceAll('_', ' ').replace(/\s+/g, ' ');
    return ALIASES[key] ?? key;
  });
  const missing = COLUMNS.slice(0, 3).filter((column) => !columns.includes(column));
  if (missing.length) throw new Error(`The first row must name the columns. Missing: ${missing.join(', ')}.`);
  if (!rows.length) throw new Error('The file has no products below the first row.');
  if (rows.length > MAX_ROWS) throw new Error(`Import up to ${MAX_ROWS} products at a time. This file has ${formatNumber(rows.length)}.`);
  return rows.map(({ line, cells }) => {
    const product = {};
    columns.forEach((column, i) => {
      if (!COLUMNS.includes(column) || !cells[i]) return;
      product[column] = NUMBERS.includes(column) ? cells[i].replace(/[₹,\s]/g, '') : cells[i]; // "₹1,200" -> "1200"
    });
    return { line, product };
  });
}

const nameKey = (name = '') => name.trim().toLowerCase();

async function importFile(file, onProgress) {
  const rows = readProducts(await file.text());
  // Jo naam pehle se hai use chhod dete hain. Isliye galti sudhar kar wahi file dobara import karna safe hai.
  const known = new Set((await getAll('/products')).map((p) => nameKey(p.name)));
  const result = { added: 0, skipped: 0, failed: [] };
  for (const [i, { line, product }] of rows.entries()) {
    onProgress(i + 1, rows.length);
    if (known.has(nameKey(product.name))) { result.skipped += 1; continue; }
    try {
      await api.post('/products', product);
      known.add(nameKey(product.name));
      result.added += 1;
    } catch (error) {
      if (!error.fields) throw error; // server band hai to baaki rows try karne ka fayda nahi
      result.failed.push(`Row ${line}: ${error.message}`);
    }
  }
  return result;
}

const plural = (count) => `${formatNumber(count)} ${count === 1 ? 'product' : 'products'}`;

export function openImport(onDone) {
  const dialog = openDialog({
    title: 'Import products',
    submitLabel: 'Import',
    body: html`<p>Add many products at once from a spreadsheet. In Excel or Google Sheets, save or download it as CSV.</p>
      <ul class="bullets">
        <li>Required columns: <strong>name</strong>, <strong>category</strong>, <strong>price</strong></li>
        <li>Optional: quantity, min_stock_level, description</li>
        <li>A product whose name you already have is skipped</li>
      </ul>
      <p><button class="link" type="button" id="template">Download a sample file</button></p>
      <label>CSV file <input name="file" type="file" accept=".csv,text/csv" required></label>`,
    onSubmit: async ({ file }) => {
      const button = $('[type=submit]', dialog);
      let result;
      try {
        result = await importFile(file, (done, total) => { button.textContent = `Importing ${done} of ${total}`; });
      } finally {
        button.textContent = 'Import';
        onDone(); // beech me ruk gaya ho tab bhi jo add hue wo dikhne chahiye
      }
      const summary = `Added ${plural(result.added)}.${result.skipped ? ` Skipped ${plural(result.skipped)} you already have.` : ''}`;
      if (result.failed.length) {
        throw new Error([`${summary} Fix these rows and import the same file again:`, ...result.failed.slice(0, 10),
          ...(result.failed.length > 10 ? [`and ${result.failed.length - 10} more`] : [])].join('\n'));
      }
      toast(summary);
    },
  });
  $('#template', dialog).addEventListener('click', () => saveFile(toCsv([
    COLUMNS,
    ['Basmati Rice 1 kg', 'Grocery', 120, 40, 10, 'Long grain'],
    ['Ball Pen Blue', 'Stationery', 10, 200, 50, ''],
  ]), 'products-sample.csv'));
}
