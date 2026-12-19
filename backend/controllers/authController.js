import * as authService from '../services/authService.js';
import { parseLogin, parseNewUser } from '../utils/validators.js';

// Controller ka kaam: input check karo, service ko bulao, response bhejo. Business logic service me hai.
export const register = async (req, res) => res.status(201).json(await authService.register(parseNewUser(req.body)));
export const login = async (req, res) => res.json(await authService.login(parseLogin(req.body)));
export const me = async (req, res) => res.json({ user: await authService.getUser(req.user.id) });
