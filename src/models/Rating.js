const mongoose = require('mongoose');

const ratingSchema = new mongoose.Schema({
  trip:     { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
  from:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  to:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  score:    { type: Number, min: 1, max: 5, required: true },
  comment:  String,
}, { timestamps: true });

module.exports = mongoose.model('Rating', ratingSchema);