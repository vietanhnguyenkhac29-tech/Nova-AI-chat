'use strict';

const router = require('express').Router();
const Character = require('../models/Character');
const { isMongoConnected } = require('../config/db');
const { readDb, writeDb, genId } = require('../config/store');
const { authenticate } = require('../middleware/authenticate');

const ALLOWED_FIELDS = [
  'name', 'tagline', 'tags', 'category', 'color', 'avatar', 'emoji', 'nsfw',
  'style', 'persona', 'background', 'world', 'appearance', 'likesText', 'rules',
  'greeting', 'isPublic',
];

function pickAllowed(body) {
  const data = {};
  ALLOWED_FIELDS.forEach((f) => {
    if (body[f] !== undefined) data[f] = body[f];
  });
  return data;
}

router.use(authenticate);

// GET /api/characters
router.get('/', async (req, res, next) => {
  try {
    const { category, nsfw, q, page = 1, limit = 50 } = req.query;
    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    if (isMongoConnected()) {
      const filter = { owner: req.user._id };
      if (category && category !== 'all') filter.category = category;
      if (nsfw !== undefined) filter.nsfw = nsfw === 'true';
      if (q) filter.name = { $regex: String(q), $options: 'i' };

      const [characters, total] = await Promise.all([
        Character.find(filter).sort({ createdAt: -1 }).skip((p - 1) * l).limit(l),
        Character.countDocuments(filter),
      ]);
      return res.json({ characters, total, page: p, pages: Math.ceil(total / l) });
    }

    const db = readDb();
    let list = db.characters.filter((c) => c.owner === req.user._id);
    if (category && category !== 'all') list = list.filter((c) => c.category === category);
    if (nsfw !== undefined) list = list.filter((c) => Boolean(c.nsfw) === (nsfw === 'true'));
    if (q) {
      const needle = String(q).toLowerCase();
      list = list.filter((c) => c.name.toLowerCase().includes(needle));
    }
    const total = list.length;
    const characters = list.slice((p - 1) * l, p * l);
    return res.json({ characters, total, page: p, pages: Math.ceil(total / l) });
  } catch (err) {
    next(err);
  }
});

// POST /api/characters
router.post('/', async (req, res, next) => {
  try {
    const data = pickAllowed(req.body);
    if (!data.name || !String(data.name).trim()) {
      return res.status(400).json({ error: 'Character name is required' });
    }
    data.name = String(data.name).trim().slice(0, 60);
    data.owner = req.user._id;

    if (isMongoConnected()) {
      const character = await Character.create(data);
      return res.status(201).json({ character });
    }

    const db = readDb();
    const now = new Date().toISOString();
    const character = {
      _id: genId('chr'),
      likesCount: 0,
      chatsCount: 0,
      likedBy: [],
      isPublic: true,
      ...data,
      createdAt: now,
      updatedAt: now,
    };
    db.characters.unshift(character);
    writeDb(db);
    return res.status(201).json({ character });
  } catch (err) {
    next(err);
  }
});

// PUT /api/characters/:id — safe allowlist update (prevents mass assignment)
router.put('/:id', async (req, res, next) => {
  try {
    const updates = pickAllowed(req.body);

    if (isMongoConnected()) {
      const character = await Character.findOneAndUpdate(
        { _id: req.params.id, owner: req.user._id },
        updates,
        { new: true, runValidators: true }
      );
      if (!character) return res.status(404).json({ error: 'Character not found' });
      return res.json({ character });
    }

    const db = readDb();
    const idx = db.characters.findIndex((c) => c._id === req.params.id && c.owner === req.user._id);
    if (idx === -1) return res.status(404).json({ error: 'Character not found' });
    db.characters[idx] = { ...db.characters[idx], ...updates, updatedAt: new Date().toISOString() };
    writeDb(db);
    return res.json({ character: db.characters[idx] });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/characters/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (isMongoConnected()) {
      const character = await Character.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
      if (!character) return res.status(404).json({ error: 'Character not found' });
      return res.json({ message: 'Character deleted' });
    }

    const db = readDb();
    const before = db.characters.length;
    db.characters = db.characters.filter((c) => !(c._id === req.params.id && c.owner === req.user._id));
    if (db.characters.length === before) return res.status(404).json({ error: 'Character not found' });
    db.chats = db.chats.filter((ch) => ch.character !== req.params.id);
    writeDb(db);
    return res.json({ message: 'Character deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
