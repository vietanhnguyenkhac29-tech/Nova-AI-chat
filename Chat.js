'use strict';
const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    role:    { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
  },
  { _id: false, timestamps: { createdAt: true, updatedAt: false } }
);

const chatSchema = new mongoose.Schema(
  {
    owner:     { type: mongoose.Schema.Types.ObjectId, ref: 'User',      required: true },
    character: { type: mongoose.Schema.Types.ObjectId, ref: 'Character', required: true },
    title:     { type: String, default: 'New Chat' },
    messages:  [messageSchema],
    lastActive:{ type: Date, default: Date.now },
  },
  { timestamps: true }
);

chatSchema.index({ owner: 1, lastActive: -1 });
chatSchema.index({ character: 1 });

/* Update lastActive on every save */
chatSchema.pre('save', function (next) {
  this.lastActive = new Date();
  next();
});

module.exports = mongoose.model('Chat', chatSchema);