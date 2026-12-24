import { Router } from 'express';
import { getStats } from './handler.js';

export const getStatsRoute = Router();

getStatsRoute.get('/stats', async (req, res) => {
  const stats = await getStats();
  res.set('Cache-Control', 'public, max-age=60');
  res.json(stats);
});
