'use strict';

module.exports = function errorHandler(err, _req, res, _next) {
  const status = err.status || err.statusCode || 500;

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({ error: messages.join(', ') || 'Validation failed' });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return res.status(409).json({ error: `${field} already exists` });
  }

  if (err.message?.startsWith('CORS blocked')) {
    return res.status(403).json({ error: err.message });
  }

  if (process.env.NODE_ENV !== 'production') {
    console.error('[NOVA Error]', err.message);
  }

  res.status(status).json({
    error: status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message || 'Internal server error',
  });
};
