import { analyzeFilesSchema, ERROR_CODES, LIMITS, shareIdSchema } from '@droply/shared';
import express, { Router } from 'express';
import { AppError, parseOrThrow } from '../../../platform/errors.js';
import { readHostToken } from '../../../platform/host-token.js';
import { limitRequests } from '../../../platform/rate-limit.js';
import { findOpenShareAsHost } from '../../shares/share.model.js';
import { createGemini } from './gemini.js';
import { analyzeFiles } from './handler.js';

// Files are held in memory, and small servers have little of it.
const MAX_AT_ONCE = 3;
// Base64 makes files a third larger. The rest leaves room for names.
const MAX_BODY_BYTES = Math.ceil((LIMITS.aiMaxBytes * 4) / 3) + 16 * 1024;

export function analyzeFilesRoute({ config }) {
  const router = Router();
  const gemini = config.ai.enabled ? createGemini(config.ai) : null;
  let running = 0;

  function requireAi(req, res, next) {
    if (!gemini) {
      throw new AppError(503, ERROR_CODES.aiUnavailable, 'AI is switched off on this server.');
    }
    next();
  }

  async function requireHost(req, res, next) {
    const shareId = parseOrThrow(shareIdSchema, req.params.shareId);
    await findOpenShareAsHost(shareId, readHostToken(req));
    next();
  }

  function takeTurn(req, res, next) {
    if (running >= MAX_AT_ONCE) {
      throw new AppError(503, ERROR_CODES.aiBusy, 'AI is busy. Try again in a minute.');
    }
    running += 1;
    // Runs once, whether the reply was sent or the visitor left.
    res.once('close', () => {
      running -= 1;
    });
    next();
  }

  router.post(
    '/shares/:shareId/ai/analyze',
    limitRequests('analyzeFiles'),
    requireAi,
    requireHost,
    takeTurn,
    // Only now, so nobody but a sender can make the server read a large body.
    express.json({ limit: MAX_BODY_BYTES }),
    async (req, res) => {
      const { files } = parseOrThrow(analyzeFilesSchema, req.body);
      const visitorLeft = new AbortController();
      res.once('close', () => visitorLeft.abort());
      const suggestions = await analyzeFiles(files, {
        gemini,
        dailyLimit: config.ai.dailyLimit,
        signal: visitorLeft.signal,
      });
      res.set('Cache-Control', 'no-store');
      res.json(suggestions);
    },
  );
  return router;
}
