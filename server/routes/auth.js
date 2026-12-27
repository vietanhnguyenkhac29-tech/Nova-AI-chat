'use strict';

const router = require('express').Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { isMongoConnected } = require('../config/db');
const { readDb, writeDb, genId } = require('../config/store');
const { authenticate, getJwtSecret } = require('../middleware/authenticate');

function signToken(id) {
  return jwt.sign({ id }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function stripPassword(user) {
  const { password, ...rest } = user;
  return rest;
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!username || username.length < 2) {
      return res.status(400).json({ error: 'Username must be at least 2 characters' });
    }
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    if (isMongoConnected()) {
      const user = await User.create({ username, email, password });
      return res.status(201).json({ token: signToken(user._id), user });
    }

    const db = readDb();
    if (db.users.some((u) => u.email === email)) {
      return res.status(409).json({ error: 'Email already exists' });
    }
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const now = new Date().toISOString();
    const newUser = {
      _id: genId('usr'),
      username,
      email,
      password: hashedPassword,
      avatar: '',
      bio: '',
      plan: 'free',
      settings: { darkMode: true, nsfwFilter: true, compact: false, showTags: true, language: 'vi' },
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(newUser);
    writeDb(db);
    return res.status(201).json({ token: signToken(newUser._id), user: stripPassword(newUser) });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    if (isMongoConnected()) {
      const user = await User.findOne({ email }).select('+password');
      if (!user || !(await user.comparePassword(password))) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      return res.json({ token: signToken(user._id), user });
    }

    const db = readDb();
    const user = db.users.find((u) => u.email === email);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    return res.json({ token: signToken(user._id), user: stripPassword(user) });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// PATCH /api/auth/settings
router.patch('/settings', authenticate, async (req, res, next) => {
  try {
    const allowed = ['settings', 'avatar', 'username', 'bio'];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    });

    if (isMongoConnected()) {
      const user = await User.findByIdAndUpdate(req.user._id, updates, {
        new: true,
        runValidators: true,
      });
      return res.json({ user });
    }

    const db = readDb();
    const idx = db.users.findIndex((u) => u._id === req.user._id);
    if (idx === -1) return res.status(404).json({ error: 'User not found' });
    db.users[idx] = { ...db.users[idx], ...updates, updatedAt: new Date().toISOString() };
    writeDb(db);
    return res.json({ user: stripPassword(db.users[idx]) });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, (_req, res) => {
  res.json({ message: 'Logged out successfully' });
});

module.exports = router;
