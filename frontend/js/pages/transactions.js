import '../layout.js';
import { api, toQuery } from '../api.js';
import { $, createLoader, debounce, emptyState, renderPagination, setHtml, transactionTable } from '../ui.js';

const filters = $('#filters');
const list = $('#transactions');
const load = createLoader(list);
let page = 1;

const loadTransactions = () => load(async () => {
  const params = { search: filters.search.value.trim(), type: filters.type.value };
  const { items, pagination } = await api.get(`/transactions${toQuery({ ...params, page, limit: 15 })}`);
  return () => {
    setHtml(list, items.length ? transactionTable(items, { showUser: true, byDay: true })
      : params.search || params.type
        ? emptyState('No transactions match', 'Try a different search or clear the filters.')
        : emptyState('No transactions yet', 'Every stock-in and stock-out will be listed here.'));
    renderPagination($('#pagination'), pagination, (next) => { page = next; loadTransactions(); });
  };
});

const applyFilters = () => { page = 1; loadTransactions(); };
filters.addEventListener('submit', (event) => event.preventDefault());
filters.search.addEventListener('input', debounce(applyFilters));
filters.addEventListener('change', (event) => { if (event.target !== filters.search) applyFilters(); });
loadTransactions();
