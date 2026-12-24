import { aiResultSchema, shareIdSchema } from '@droply/shared';
import { Router } from 'express';
import { parseOrThrow } from '../../../platform/errors.js';
import { readHostToken } from '../../../platform/host-token.js';
import { limitRequests } from '../../../platform/rate-limit.js';
import { saveResult } from './handler.js';

export function saveResultRoute({ rooms }) {
  const router = Router();
  router.put('/shares/:shareId/ai/result', limitRequests('saveResult'), async (req, res) => {
    const shareId = parseOrThrow(shareIdSchema, req.params.shareId);
    const hostToken = readHostToken(req);
    const { data } = parseOrThrow(aiResultSchema, req.body);
    await saveResult({ shareId, hostToken, data }, { rooms });
    res.status(204).end();
  });
  return router;
}
