'use strict';
const router    = require('express').Router();
const Character = require('../models/Character');
const auth      = require('../middleware/authenticate');

/* All routes require auth */
router.use(auth);

/* GET /api/characters — list user's characters */
router.get('/', async (req, res, next) => {
  try {
    const { category, nsfw, q, page = 1, limit = 20 } = req.query;
    const filter = { owner: req.user._id };

    if (category && category !== 'all') filter.category = category;
    if (nsfw !== undefined) filter.nsfw = nsfw === 'true';
    if (q) filter.name = { $regex: q, $options: 'i' };

    const skip  = (parseInt(page) - 1) * parseInt(limit);
    const [characters, total] = await Promise.all([
      Character.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      Character.countDocuments(filter),
    ]);

    res.json({ characters, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    next(err);
  }
});

/* GET /api/characters/public — public discovery grid */
router.get('/public', async (req, res, next) => {
  try {
    const { category, q, page = 1, limit = 20 } = req.query;
    const filter = { isPublic: true };

    if (category && category !== 'all') {
      filter.tags = { $in: [category] };
    }
    if (q) filter.name = { $regex: q, $options: 'i' };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const characters = await Character.find(filter)
      .select('-systemPrompt -background -world -appearance -likes -rules')
      .sort({ likesCount: -1, createdAt: -1 })
      .skip(skip).limit(parseInt(limit));

    res.json({ characters });
  } catch (err) {
    next(err);
  }
});

/* GET /api/characters/:id */
router.get('/:id', async (req, res, next) => {
  try {
    const char = await Character.findOne({
      _id: req.params.id,
      $or: [{ owner: req.user._id }, { isPublic: true }],
    });
    if (!char) return res.status(404).json({ error: 'Character not found' });
    res.json({ character: char });
  } catch (err) {
    next(err);
  }
});

/* POST /api/characters — create */
router.post('/', async (req, res, next) => {
  try {
    const fields = [
      'name','tagline','tags','category','color','avatar','nsfw',
      'style','systemPrompt','background','world','appearance',
      'likes','rules','greeting','isPublic',
    ];
    const data = {};
    fields.forEach((f) => { if (req.body[f] !== undefined) data[f] = req.body[f]; });
    data.owner = req.user._id;

    const character = await Character.create(data);
    res.status(201).json({ character });
  } catch (err) {
    next(err);
  }
});

/* PUT /api/characters/:id — full update */
router.put('/:id', async (req, res, next) => {
  try {
    const character = await Character.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      req.body,
      { new: true, runValidators: true }
    );
    if (!character) return res.status(404).json({ error: 'Character not found' });
    res.json({ character });
  } catch (err) {
    next(err);
  }
});

/* DELETE /api/characters/:id */
router.delete('/:id', async (req, res, next) => {
  try {
    const character = await Character.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!character) return res.status(404).json({ error: 'Character not found' });
    res.json({ message: 'Character deleted' });
  } catch (err) {
    next(err);
  }
});

/* POST /api/characters/:id/like */
router.post('/:id/like', async (req, res, next) => {
  try {
    const character = await Character.findByIdAndUpdate(
      req.params.id,
      { $inc: { likesCount: 1 } },
      { new: true }
    );
    if (!character) return res.status(404).json({ error: 'Character not found' });
    res.json({ likesCount: character.likesCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;