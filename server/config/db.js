'use strict';

const mongoose = require('mongoose');

let dbMode = 'local'; // 'mongo' | 'local'

async function connectDB() {
  const uri = (process.env.MONGO_URI || '').trim();
  if (!uri) {
    dbMode = 'local';
    console.log('ℹ️  MONGO_URI not set — using local JSON store (server/data/nova-db.json)');
    return dbMode;
  }

  try {
    const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    dbMode = 'mongo';
    console.log(`✅ MongoDB connected: ${conn.connection.host}`);
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️  MongoDB disconnected');
    });
  } catch (err) {
    dbMode = 'local';
    console.warn(`⚠️  MongoDB unavailable (${err.message}). Falling back to local JSON store.`);
  }

  return dbMode;
}

function isMongoConnected() {
  return dbMode === 'mongo' && mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isMongoConnected };
