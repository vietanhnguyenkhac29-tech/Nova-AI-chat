'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
const cors = require('cors');

const { connectDB } = require('./config/db');
const corsOptions = require('./config/cors');
const { apiLimiter } = require('./config/rateLimit');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const characterRoutes = require('./routes/characters');
const chatRoutes = require('./routes/chats');
const aiRoutes = require('./routes/ai');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3000;
const CLIENT_DIR = path.join(__dirname, '..', 'client');

// Security headers tailored for SPA + Google Fonts + data-URL avatars
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https:', 'http://localhost:*', 'http://127.0.0.1:*'],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(cors(corsOptions));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));

// API routes
app.use('/api', apiLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/characters', characterRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/ai', aiRoutes);

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: '3.0.0',
    time: new Date().toISOString(),
  });
});

// Serve static frontend SPA
app.use(express.static(CLIENT_DIR, { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

// Unknown API routes -> JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

// SPA fallback for client routes
app.get('*', (_req, res) => {
  res.sendFile(path.join(CLIENT_DIR, 'index.html'));
});

app.use(errorHandler);

async function start() {
  const dbMode = await connectDB();
  app.listen(PORT, () => {
    console.log(`\n✨ NOVA AI Chat v3.0 running at http://localhost:${PORT}`);
    console.log(`   DB  : ${dbMode === 'mongo' ? 'MongoDB' : 'Local JSON Store (zero-config)'}`);
    console.log(`   AI  : Gemini=${process.env.GEMINI_API_KEY ? 'configured' : 'client-key/demo'} | OpenRouter=${process.env.OPENROUTER_API_KEY ? 'configured' : 'off'} | Groq=${process.env.GROQ_API_KEY ? 'configured' : 'off'}\n`);
  });
}

if (require.main === module) {
  start();
}

module.exports = app;
