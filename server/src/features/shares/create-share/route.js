import { createShareSchema } from '@droply/shared';
import { Router } from 'express';
import { parseOrThrow } from '../../../platform/errors.js';
import { limitRequests } from '../../../platform/rate-limit.js';
import { createShare } from './handler.js';

export const createShareRoute = Router();

createShareRoute.post('/shares', limitRequests('createShare'), async (req, res) => {
  const input = parseOrThrow(createShareSchema, req.body);
  res.set('Cache-Control', 'no-store');
  res.status(201).json(await createShare(input));
});
