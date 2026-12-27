'use strict';

const router = require('express').Router();
const Chat = require('../models/Chat');
const Character = require('../models/Character');
const { isMongoConnected } = require('../config/db');
const { readDb, writeDb, genId } = require('../config/store');
const { authenticate } = require('../middleware/authenticate');

router.use(authenticate);

// GET /api/chats
router.get('/', async (req, res, next) => {
  try {
    if (isMongoConnected()) {
      const chats = await Chat.find({ owner: req.user._id })
        .populate('character', 'name avatar emoji color tags nsfw')
        .sort({ lastActive: -1 })
        .select('-messages');
      return res.json({ chats });
    }

    const db = readDb();
    const chats = db.chats
      .filter((c) => c.owner === req.user._id)
      .sort((a, b) => new Date(b.lastActive) - new Date(a.lastActive))
      .map((c) => ({ ...c, character: db.characters.find((ch) => ch._id === c.character) || null }));
    return res.json({ chats });
  } catch (err) {
    next(err);
  }
});

// GET /api/chats/:id
router.get('/:id', async (req, res, next) => {
  try {
    if (isMongoConnected()) {
      const chat = await Chat.findOne({ _id: req.params.id, owner: req.user._id }).populate('character');
      if (!chat) return res.status(404).json({ error: 'Chat not found' });
      return res.json({ chat });
    }

    const db = readDb();
    const chat = db.chats.find((c) => c._id === req.params.id && c.owner === req.user._id);
    if (!chat) return res.status(404).json({ error: 'Chat not found' });
    return res.json({ chat });
  } catch (err) {
    next(err);
  }
});

// POST /api/chats
router.post('/', async (req, res, next) => {
  try {
    const { characterId, title, greeting } = req.body;
    if (!characterId) return res.status(400).json({ error: 'characterId is required' });

    const messages = greeting
      ? [{ id: genId('msg'), role: 'assistant', content: String(greeting), alternatives: [String(greeting)], activeAlt: 0 }]
      : [];

    if (isMongoConnected()) {
      const exists = await Character.findOne({
        _id: characterId,
        $or: [{ owner: req.user._id }, { isPublic: true }],
      });
      if (!exists) return res.status(404).json({ error: 'Character not found' });

      const chat = await Chat.create({
        owner: req.user._id,
        character: characterId,
        title: title || exists.name,
        messages,
      });
      await chat.populate('character', 'name avatar emoji color');
      return res.status(201).json({ chat });
    }

    const db = readDb();
    const now = new Date().toISOString();
    const chat = {
      _id: genId('cht'),
      owner: req.user._id,
      character: characterId,
      title: title || 'New Chat',
      messages,
      lastActive: now,
      createdAt: now,
    };
    db.chats.unshift(chat);
    writeDb(db);
    return res.status(201).json({ chat });
  } catch (err) {
    next(err);
  }
});

// POST /api/chats/:id/messages
router.post('/:id/messages', async (req, res, next) => {
  try {
    const { role, content } = req.body;
    if (!['user', 'assistant'].includes(role) || !content) {
      return res.status(400).json({ error: 'Valid role and content are required' });
    }

    const newMsg = {
      id: genId('msg'),
      role,
      content: String(content),
      alternatives: role === 'assistant' ? [String(content)] : [],
      activeAlt: 0,
      createdAt: new Date().toISOString(),
    };

    if (isMongoConnected()) {
      const chat = await Chat.findOneAndUpdate(
        { _id: req.params.id, owner: req.user._id },
        { $push: { messages: newMsg }, lastActive: new Date() },
        { new: true }
      );
      if (!chat) return res.status(404).json({ error: 'Chat not found' });
      return res.json({ message: newMsg });
    }

    const db = readDb();
    const chat = db.chats.find((c) => c._id === req.params.id && c.owner === req.user._id);
    if (!chat) return res.status(404).json({ error: 'Chat not found' });
    chat.messages.push(newMsg);
    chat.lastActive = new Date().toISOString();
    writeDb(db);
    return res.json({ message: newMsg });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/chats/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (isMongoConnected()) {
      const chat = await Chat.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
      if (!chat) return res.status(404).json({ error: 'Chat not found' });
      return res.json({ message: 'Chat deleted' });
    }

    const db = readDb();
    const before = db.chats.length;
    db.chats = db.chats.filter((c) => !(c._id === req.params.id && c.owner === req.user._id));
    if (db.chats.length === before) return res.status(404).json({ error: 'Chat not found' });
    writeDb(db);
    return res.json({ message: 'Chat deleted' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/chats
router.delete('/', async (req, res, next) => {
  try {
    if (isMongoConnected()) {
      const result = await Chat.deleteMany({ owner: req.user._id });
      return res.json({ message: `Deleted ${result.deletedCount} chats` });
    }
    const db = readDb();
    const before = db.chats.length;
    db.chats = db.chats.filter((c) => c.owner !== req.user._id);
    writeDb(db);
    return res.json({ message: `Deleted ${before - db.chats.length} chats` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
