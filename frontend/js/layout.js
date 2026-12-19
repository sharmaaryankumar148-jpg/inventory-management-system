// Har andar wale page par side menu banata hai aur check karta hai ki user logged in hai.
// Mobile par yahi menu CSS se upar ki patti aur neeche ke tabs ban jata hai.
import { session } from './api.js';
import { openQuickSearch } from './quickSearch.js';
import { $, html, setHtml } from './ui.js';

const icon = (path) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const BOX = 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9';
const LINKS = [
  ['dashboard', 'Dashboard', 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z'],
  ['products', 'Products', 'M4 4h16v5H4zM5 9v11h14V9M10 13h4'],
  ['stock', 'Stock', 'M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4'],
  ['transactions', 'Transactions', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'],
  ['reports', 'Reports', 'M6 3h9l4 4v14H6zM9 17v-4M12.5 17v-7M16 17v-2'],
];

const SEARCH = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5';
const MOON = 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z';
const SUN = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4';

if (!session.token) window.location.replace('/');

const current = document.body.dataset.page;
setHtml($('#sidebar'), html`
  <a class="brand" href="/dashboard"><i>${icon(BOX)}</i><span>Inventory</span></a>
  <button type="button" id="quick" aria-label="Quick search" title="Quick search (Ctrl+K)">${icon(SEARCH)}<kbd>Ctrl K</kbd></button>
  <nav id="nav" aria-label="Main">
    ${LINKS.map(([page, label, path]) => html`<a href="/${page}" ${page === current && 'aria-current=page'}>${icon(path)}${label}</a>`)}
  </nav>
  <div class="account"><button type="button" id="theme"></button><span title="${session.username}">${session.username}</span>
    <button type="button" id="logout">Log out</button></div>`);

$('#quick').addEventListener('click', openQuickSearch);

function showThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  setHtml($('#theme'), icon(dark ? SUN : MOON));
  $('#theme').title = label;
  $('#theme').setAttribute('aria-label', label);
}
showThemeButton();
$('#theme').addEventListener('click', () => {
  const { dataset } = document.documentElement;
  dataset.theme = dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('inventory.theme', dataset.theme);
  showThemeButton();
  window.dispatchEvent(new Event('themechange')); // dashboard ke charts naye colours me dobara bante hain
});

// Logout: token browser se hata do. Token ke bina koi bhi API data nahi deti.
$('#logout').addEventListener('click', () => {
  session.clear();
  window.location.replace('/');
});
