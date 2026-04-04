/* ════════════════════════════════════════
   NOVA AI — Server entry point (index.js)
   ════════════════════════════════════════ */
'use strict';

require('dotenv').config();
const express  = require('express');
const helmet   = require('helmet');
const morgan   = require('morgan');
const cors     = require('cors');

const connectDB   = require('./config/db');
const corsOptions = require('./config/cors');
const limiter     = require('./config/rateLimit');
const errorHandler = require('./middleware/errorHandler');

const authRoutes      = require('./routes/auth');
const characterRoutes = require('./routes/characters');
const chatRoutes      = require('./routes/chats');
const proxyRoutes     = require('./routes/proxy');

const app  = express();
const PORT = process.env.PORT || 3000;

/* ─── Connect DB ─── */
connectDB();

/* ─── Core middleware ─── */
app.use(helmet());
app.use(cors(corsOptions));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(limiter);

/* ─── Routes ─── */
app.use('/api/auth',       authRoutes);
app.use('/api/characters', characterRoutes);
app.use('/api/chats',      chatRoutes);
app.use('/api/ai',         proxyRoutes);   /* LM Studio proxy */

/* ─── Health check ─── */
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: '1.0.0', time: new Date().toISOString() });
});

/* ─── 404 ─── */
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

/* ─── Global error handler ─── */
app.use(errorHandler);

/* ─── Start ─── */
app.listen(PORT, () => {
  console.log(`\n🚀 NOVA server running on http://localhost:${PORT}`);
  console.log(`   ENV : ${process.env.NODE_ENV}`);
  console.log(`   DB  : ${process.env.MONGO_URI}`);
  console.log(`   AI  : ${process.env.LM_STUDIO_URL}\n`);
});

module.exports = app;