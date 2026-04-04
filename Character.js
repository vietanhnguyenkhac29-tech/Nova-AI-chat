'use strict';
const mongoose = require('mongoose');

const characterSchema = new mongoose.Schema(
  {
    owner:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name:     { type: String, required: true, trim: true, maxlength: 60 },
    tagline:  { type: String, default: '', maxlength: 120 },
    tags:     [{ type: String, trim: true }],
    category: { type: String, default: 'general' },
    color:    { type: String, default: '#7c6aff' },
    avatar:   { type: String, default: '' },   /* base64 or URL */
    nsfw:     { type: Boolean, default: false },
    style:    { type: String, enum: ['roleplay', 'chat', 'story'], default: 'roleplay' },

    /* Permanent memory fields */
    systemPrompt: { type: String, default: '' },
    background:   { type: String, default: '' },
    world:        { type: String, default: '' },
    appearance:   { type: String, default: '' },
    likes:        { type: String, default: '' },
    rules:        { type: String, default: '' },
    greeting:     { type: String, default: '' },

    /* Stats */
    likesCount: { type: Number, default: 0 },
    chatsCount: { type: Number, default: 0 },

    isPublic: { type: Boolean, default: false },
  },
  { timestamps: true }
);

characterSchema.index({ owner: 1 });
characterSchema.index({ tags: 1 });
characterSchema.index({ isPublic: 1, likesCount: -1 });

module.exports = mongoose.model('Character', characterSchema);