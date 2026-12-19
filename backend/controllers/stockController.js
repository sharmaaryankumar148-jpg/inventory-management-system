import * as stockService from '../services/stockService.js';
import { parseId, parseMovement, parseOption, parsePaging, parseSearch } from '../utils/validators.js';

// Stock-in aur stock-out ka code same hai, sirf type alag hai. Isliye ek function dono handle karta hai.
const move = (type) => async (req, res) => {
  const id = parseId(req.params.id);
  res.status(201).json(await stockService.moveStock(req.user.id, id, type, parseMovement(req.body)));
};
export const stockIn = move('IN');
export const stockOut = move('OUT');

const filters = (query) => ({
  ...parsePaging(query),
  search: parseSearch(query.search),
  type: parseOption(query.type, ['IN', 'OUT']),
});

export async function listAll(req, res) {
  res.json(await stockService.listTransactions(req.user.id, filters(req.query)));
}

export async function listForProduct(req, res) {
  const productId = parseId(req.params.id);
  res.json(await stockService.listTransactions(req.user.id, { ...filters(req.query), productId }));
}
