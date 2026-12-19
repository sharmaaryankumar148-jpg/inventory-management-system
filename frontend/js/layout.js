// Har andar wale page par sidebar banata hai aur check karta hai ki user logged in hai.
import { session } from './api.js';
import { $, html, setHtml } from './ui.js';

const icon = (path) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const LINKS = [
  ['dashboard', 'Dashboard', 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z'],
  ['products', 'Products', 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9'],
  ['stock', 'Stock management', 'M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4'],
  ['transactions', 'Transactions', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'],
  ['reports', 'Reports', 'M6 3h9l4 4v14H6zM9 17v-4M12.5 17v-7M16 17v-2'],
];

if (!session.token) window.location.replace('/');

const current = document.body.dataset.page;
setHtml($('#sidebar'), html`
  <div class="brand"><span>Inventory</span>
    <button class="menu-button" type="button" aria-expanded="false" aria-controls="nav">Menu</button></div>
  <nav id="nav" aria-label="Main">
    ${LINKS.map(([page, label, path]) => html`<a href="/${page}" ${page === current && 'aria-current=page'}>${icon(path)}${label}</a>`)}
    <div class="account"><span title="${session.username}">${session.username}</span>
      <button type="button" id="logout">Log out</button></div>
  </nav>`);

$('.menu-button').addEventListener('click', (event) => {
  const open = $('#sidebar').classList.toggle('open');
  event.currentTarget.setAttribute('aria-expanded', String(open));
});

// Logout: token browser se hata do. Token ke bina koi bhi API data nahi deti.
$('#logout').addEventListener('click', () => {
  session.clear();
  window.location.replace('/');
});
