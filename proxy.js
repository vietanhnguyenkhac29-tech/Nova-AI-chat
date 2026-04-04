'use strict';
const router = require('express').Router();
const auth   = require('../middleware/authenticate');

/*
  LM Studio Proxy — /api/ai/*
  Forwards requests to the local LM Studio server so the frontend
  never needs to know the internal IP (172.16.0.2).
  Auth is required to prevent open proxy abuse.
*/

router.use(auth);

/* POST /api/ai/chat — proxies to LM Studio /v1/chat/completions */
router.post('/chat', async (req, res, next) => {
  const lmUrl = `${process.env.LM_STUDIO_URL}/v1/chat/completions`;

  /* Build the forwarded body — only pass safe fields */
  const { model, messages, max_tokens, temperature, stream } = req.body;

  const body = {
    model:       model       || 'lmstudio',
    messages:    messages    || [],
    max_tokens:  max_tokens  || 500,
    temperature: temperature ?? 0.8,
    stream:      stream      ?? false,
  };

  try {
    /* ── Streaming mode ── */
    if (body.stream) {
      const upstream = await fetch(lmUrl, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(body),
        signal:  AbortSignal.timeout(120_000),
      });

      if (!upstream.ok) {
        const txt = await upstream.text();
        return res.status(upstream.status).json({ error: txt });
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Accel-Buffering', 'no');

      for await (const chunk of upstream.body) {
        if (res.writableEnded) break;
        res.write(chunk);
      }
      res.end();
      return;
    }

    /* ── Non-streaming mode ── */
    const upstream = await fetch(lmUrl, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body),
      signal:  AbortSignal.timeout(120_000),
    });

    const data = await upstream.json();
    res.status(upstream.status).json(data);

  } catch (err) {
    if (err.name === 'TimeoutError') {
      return res.status(504).json({ error: 'LM Studio request timed out' });
    }
    if (err.cause?.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'LM Studio is not reachable. Is it running?' });
    }
    next(err);
  }
});

/* GET /api/ai/models — list available models from LM Studio */
router.get('/models', async (req, res, next) => {
  try {
    const upstream = await fetch(`${process.env.LM_STUDIO_URL}/v1/models`, {
      signal: AbortSignal.timeout(10_000),
    });
    const data = await upstream.json();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

/* GET /api/ai/health — check if LM Studio is alive */
router.get('/health', async (_req, res) => {
  try {
    const upstream = await fetch(`${process.env.LM_STUDIO_URL}/v1/models`, {
      signal: AbortSignal.timeout(5_000),
    });
    res.json({ online: upstream.ok, status: upstream.status });
  } catch {
    res.json({ online: false, error: 'LM Studio not reachable' });
  }
});

module.exports = router;