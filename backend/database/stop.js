import { stopLocalPostgres } from './localPostgres.js';

await stopLocalPostgres();
console.log('Local PostgreSQL stopped.');
