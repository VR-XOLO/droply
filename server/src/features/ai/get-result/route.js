import { shareIdSchema } from '@droply/shared';
import { Router } from 'express';
import { parseOrThrow } from '../../../platform/errors.js';
import { getResult } from './handler.js';

export const getResultRoute = Router();

getResultRoute.get('/shares/:shareId/ai/result', async (req, res) => {
  const shareId = parseOrThrow(shareIdSchema, req.params.shareId);
  res.set('Cache-Control', 'no-store');
  res.json(await getResult(shareId));
});
