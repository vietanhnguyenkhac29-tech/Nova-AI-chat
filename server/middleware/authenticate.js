'use strict';

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isMongoConnected } = require('../config/db');
const { readDb } = require('../config/store');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'nova-dev-only-secret-change-in-production';
}

async function resolveUser(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  const payload = jwt.verify(token, getJwtSecret());
  if (isMongoConnected()) {
    return User.findById(payload.id).select('-password');
  }
  const db = readDb();
  const found = db.users.find((u) => u._id === payload.id);
  if (!found) return null;
  const { password, ...safeUser } = found;
  return safeUser;
}

async function authenticate(req, res, next) {
  try {
    const user = await resolveUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = user;
    next();
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    res.status(401).json({ error: msg });
  }
}

async function optionalAuth(req, _res, next) {
  try {
    req.user = await resolveUser(req);
  } catch {
    req.user = null;
  }
  next();
}

module.exports = { authenticate, optionalAuth, getJwtSecret };
