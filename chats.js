'use strict';
const router = require('express').Router();
const Chat   = require('../models/Chat');
const auth   = require('../middleware/authenticate');

router.use(auth);

/* GET /api/chats — list all chats for current user */
router.get('/', async (req, res, next) => {
  try {
    const chats = await Chat.find({ owner: req.user._id })
      .populate('character', 'name avatar color tags nsfw')
      .sort({ lastActive: -1 })
      .select('-messages');
    res.json({ chats });
  } catch (err) {
    next(err);
  }
});

/* GET /api/chats/:id — single chat with messages */
router.get('/:id', async (req, res, next) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.id, owner: req.user._id })
      .populate('character');
    if (!chat) return res.status(404).json({ error: 'Chat not found' });
    res.json({ chat });
  } catch (err) {
    next(err);
  }
});

/* POST /api/chats — start a new chat */
router.post('/', async (req, res, next) => {
  try {
    const { characterId, title, greeting } = req.body;
    if (!characterId) return res.status(400).json({ error: 'characterId is required' });

    const messages = greeting
      ? [{ role: 'assistant', content: greeting }]
      : [];

    const chat = await Chat.create({
      owner: req.user._id,
      character: characterId,
      title: title || 'New Chat',
      messages,
    });

    await chat.populate('character', 'name avatar color');
    res.status(201).json({ chat });
  } catch (err) {
    next(err);
  }
});

/* POST /api/chats/:id/messages — append a message */
router.post('/:id/messages', async (req, res, next) => {
  try {
    const { role, content } = req.body;
    if (!role || !content) return res.status(400).json({ error: 'role and content are required' });

    const chat = await Chat.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { $push: { messages: { role, content } }, lastActive: new Date() },
      { new: true }
    );
    if (!chat) return res.status(404).json({ error: 'Chat not found' });

    const newMsg = chat.messages[chat.messages.length - 1];
    res.json({ message: newMsg });
  } catch (err) {
    next(err);
  }
});

/* PATCH /api/chats/:id — rename chat */
router.patch('/:id', async (req, res, next) => {
  try {
    const { title } = req.body;
    const chat = await Chat.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { title },
      { new: true, runValidators: true }
    ).select('-messages');
    if (!chat) return res.status(404).json({ error: 'Chat not found' });
    res.json({ chat });
  } catch (err) {
    next(err);
  }
});

/* DELETE /api/chats/:id */
router.delete('/:id', async (req, res, next) => {
  try {
    const chat = await Chat.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!chat) return res.status(404).json({ error: 'Chat not found' });
    res.json({ message: 'Chat deleted' });
  } catch (err) {
    next(err);
  }
});

/* DELETE /api/chats — delete ALL chats for user */
router.delete('/', async (req, res, next) => {
  try {
    const result = await Chat.deleteMany({ owner: req.user._id });
    res.json({ message: `Deleted ${result.deletedCount} chats` });
  } catch (err) {
    next(err);
  }
});

module.exports = router;