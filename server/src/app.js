import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { analyzeFilesRoute } from './features/ai/analyze-files/route.js';
import { getResultRoute } from './features/ai/get-result/route.js';
import { saveResultRoute } from './features/ai/save-result/route.js';
import { getHealthRoute } from './features/health/get-health/route.js';
import { closeShareRoute } from './features/shares/close-share/route.js';
import { createShareRoute } from './features/shares/create-share/route.js';
import { getShareRoute } from './features/shares/get-share/route.js';
import { getStatsRoute } from './features/stats/get-stats/route.js';
import { recordTransferRoute } from './features/stats/record-transfer/route.js';
import { errorHandler, notFoundHandler } from './platform/errors.js';
import { requestLog } from './platform/log.js';
import { limitRequests } from './platform/rate-limit.js';

export function createApp({ config, rooms }) {
  const app = express();
  app.set('trust proxy', config.trustedProxies);

  if (config.isProduction) app.use(requestLog);
  // The API only returns JSON, so browsers may load nothing on its behalf.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );
  app.use(cors({ origin: config.clientOrigins, maxAge: 600 }));

  // Before the limiter: the hosting platform calls this often to check the server is up.
  app.use('/api', getHealthRoute);
  app.use('/api', limitRequests('api'));
  // Before the JSON parser: this route reads much larger bodies, after its own checks.
  app.use('/api', analyzeFilesRoute({ config }));
  app.use(express.json({ limit: '16kb' }));

  app.use('/api', createShareRoute({ config }));
  app.use('/api', getShareRoute);
  app.use('/api', closeShareRoute({ rooms }));
  app.use('/api', recordTransferRoute);
  app.use('/api', getStatsRoute);
  app.use('/api', saveResultRoute({ rooms }));
  app.use('/api', getResultRoute);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
