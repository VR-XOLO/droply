import { createShareSchema } from '@droply/shared';
import { Router } from 'express';
import { parseOrThrow } from '../../../platform/errors.js';
import { limitRequests } from '../../../platform/rate-limit.js';
import { createShare } from './handler.js';

export function createShareRoute({ config }) {
  const router = Router();
  router.post('/shares', limitRequests('createShare'), async (req, res) => {
    const input = parseOrThrow(createShareSchema, req.body);
    res.set('Cache-Control', 'no-store');
    res.status(201).json({ ...(await createShare(input)), aiAvailable: config.ai.enabled });
  });
  return router;
}
