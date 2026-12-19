import { registerUser, toPublicUser, verifyCredentials } from '../services/authService.js';
import { endSession, startSession } from '../services/sessionService.js';

export const authController = (config) => ({
  async register(req, res) {
    const user = await registerUser(req.validated);
    startSession(res, user._id, config);
    res.status(201).json({ data: toPublicUser(user) });
  },
  async login(req, res) {
    const user = await verifyCredentials(req.validated);
    startSession(res, user._id, config);
    res.json({ data: toPublicUser(user) });
  },
  logout(_req, res) {
    endSession(res, config);
    res.status(204).end();
  },
  me(req, res) {
    res.json({ data: toPublicUser(req.user) });
  },
});
