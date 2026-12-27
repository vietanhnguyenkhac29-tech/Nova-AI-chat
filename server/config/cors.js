'use strict';

const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

module.exports = {
  origin(origin, callback) {
    // Same-origin / server-to-server / curl / mobile WebView
    if (!origin) return callback(null, true);
    if (LOCAL_ORIGIN_RE.test(origin)) return callback(null, true);
    if (configuredOrigins.includes(origin)) return callback(null, true);
    // Allow when wildcard explicitly configured
    if (configuredOrigins.includes('*')) return callback(null, true);
    return callback(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
