import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import './db.js'; // initializes schema + seeds domains
import { api } from './api/router.js';
import { apiLimiter, errorHandler } from './api/middleware.js';
import { startSmtpServer } from './smtp/receiver.js';
import { startCleanupWorker } from './jobs/cleanup.js';

const app = express();

app.set('trust proxy', 1); // respect X-Forwarded-For from a single reverse proxy (rate limiting per real IP)
app.disable('x-powered-by');

// Deliberately NO request-URL logging: SSE auth tokens travel in query
// strings (EventSource can't set headers), and logging URLs would leak them.

app.use(cors({ origin: config.corsOrigin.split(',').map((s) => s.trim()), credentials: false }));
app.use(express.json({ limit: '64kb' }));

app.use('/api', apiLimiter, api);
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`[api] listening on http://localhost:${config.port}`);
});

startSmtpServer();
startCleanupWorker();
