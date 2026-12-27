'use strict';

const mongoose = require('mongoose');

const characterSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    tagline: { type: String, default: '', maxlength: 140 },
    tags: [{ type: String, trim: true }],
    category: { type: String, default: 'anime' },
    color: { type: String, default: '#E84855' },
    avatar: { type: String, default: '' },
    emoji: { type: String, default: '✨' },
    nsfw: { type: Boolean, default: false },
    style: { type: String, enum: ['roleplay', 'chat', 'story'], default: 'roleplay' },

    // Permanent memory fields
    persona: { type: String, default: '' },
    background: { type: String, default: '' },
    world: { type: String, default: '' },
    appearance: { type: String, default: '' },
    likesText: { type: String, default: '' },
    rules: { type: String, default: '' },
    greeting: { type: String, default: '' },

    // Stats (numeric likes kept separate from likesText to prevent type collision)
    likesCount: { type: Number, default: 0 },
    chatsCount: { type: Number, default: 0 },
    likedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

    isPublic: { type: Boolean, default: true },
  },
  { timestamps: true }
);

characterSchema.index({ owner: 1 });
characterSchema.index({ tags: 1 });
characterSchema.index({ isPublic: 1, likesCount: -1 });

module.exports = mongoose.model('Character', characterSchema);
