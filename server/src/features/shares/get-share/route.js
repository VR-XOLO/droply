import { shareIdSchema } from '@droply/shared';
import { Router } from 'express';
import { parseOrThrow } from '../../../platform/errors.js';
import { getShare } from './handler.js';

export const getShareRoute = Router();

getShareRoute.get('/shares/:shareId', async (req, res) => {
  const shareId = parseOrThrow(shareIdSchema, req.params.shareId);
  res.set('Cache-Control', 'no-store');
  res.json(await getShare(shareId));
});
