'use strict';

module.exports = function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;

  /* Mongoose validation error */
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join(', ') });
  }

  /* Mongoose duplicate key */
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({ error: `${field} already exists` });
  }

  /* CORS error */
  if (err.message?.startsWith('CORS blocked')) {
    return res.status(403).json({ error: err.message });
  }

  if (process.env.NODE_ENV !== 'production') {
    console.error(err);
  }

  res.status(status).json({
    error: err.message || 'Internal server error',
  });
};