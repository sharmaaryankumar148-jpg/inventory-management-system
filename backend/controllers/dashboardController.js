import { getAnalytics } from '../services/dashboardService.js';
import { parseOption } from '../utils/validators.js';

export async function analytics(req, res) {
  const days = Number(parseOption(req.query.days, ['7', '14', '30']) ?? 30);
  res.json(await getAnalytics(req.user.id, days));
}
