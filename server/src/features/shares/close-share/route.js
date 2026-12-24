import { shareIdSchema } from '@droply/shared';
import { Router } from 'express';
import { parseOrThrow } from '../../../platform/errors.js';
import { readHostToken } from '../../../platform/host-token.js';
import { closeShare } from './handler.js';

export function closeShareRoute({ rooms }) {
  const router = Router();
  router.delete('/shares/:shareId', async (req, res) => {
    const shareId = parseOrThrow(shareIdSchema, req.params.shareId);
    await closeShare({ shareId, hostToken: readHostToken(req) }, { rooms });
    res.status(204).end();
  });
  return router;
}
