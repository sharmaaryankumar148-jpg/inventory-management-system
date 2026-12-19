import * as productService from '../services/productService.js';
import {
  parseId, parseNewProduct, parseOption, parsePaging, parseProductUpdate, parseSearch, parseText,
} from '../utils/validators.js';

export async function list(req, res) {
  res.json(await productService.listProducts(req.user.id, {
    ...parsePaging(req.query),
    search: parseSearch(req.query.search),
    category: parseText(req.query.category),
    status: parseOption(req.query.status, productService.STATUS_VALUES),
  }));
}

export async function categories(req, res) {
  res.json({ categories: await productService.listCategories(req.user.id) });
}

export async function get(req, res) {
  res.json({ product: await productService.getProduct(req.user.id, parseId(req.params.id)) });
}

export async function create(req, res) {
  const product = await productService.createProduct(req.user.id, parseNewProduct(req.body));
  res.status(201).location(`/api/products/${product.id}`).json({ product });
}

export async function update(req, res) {
  const id = parseId(req.params.id);
  res.json({ product: await productService.updateProduct(req.user.id, id, parseProductUpdate(req.body)) });
}

export async function remove(req, res) {
  await productService.deleteProduct(req.user.id, parseId(req.params.id));
  res.status(204).end();
}
