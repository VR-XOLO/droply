import { recordTransferSchema, shareIdSchema } from '@droply/shared';
import { Router } from 'express';
import { parseOrThrow } from '../../../platform/errors.js';
import { readHostToken } from '../../../platform/host-token.js';
import { limitRequests } from '../../../platform/rate-limit.js';
import { recordTransfer } from './handler.js';

export const recordTransferRoute = Router();

recordTransferRoute.post(
  '/shares/:shareId/transfers',
  limitRequests('recordTransfer'),
  async (req, res) => {
    const shareId = parseOrThrow(shareIdSchema, req.params.shareId);
    const hostToken = readHostToken(req);
    const { bytes } = parseOrThrow(recordTransferSchema, req.body);
    await recordTransfer({ shareId, hostToken, bytes });
    res.status(204).end();
  },
);
