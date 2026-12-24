import { Router } from 'express';
import { isDbReady } from '../../../platform/db.js';

export const getHealthRoute = Router();

getHealthRoute.get('/health', (req, res) => {
  const ready = isDbReady();
  res.set('Cache-Control', 'no-store');
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'unavailable',
    database: ready ? 'connected' : 'disconnected',
  });
});
