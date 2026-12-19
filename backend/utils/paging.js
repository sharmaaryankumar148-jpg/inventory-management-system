/** Har paginated list ka response isi shape me jata hai. */
export const toPage = (items, total, page, limit) => ({
  items,
  pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
});
