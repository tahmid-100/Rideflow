const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name:           { type: String, required: true },
  email:          { type: String, required: true, unique: true },
  phone:          { type: String },
  passwordHash:   { type: String, required: true },
  role:           { type: String, enum: ['rider', 'driver'], required: true },
  rating:         { type: Number, default: 5.0 },
  totalTrips:     { type: Number, default: 0 },
  refreshTokens:  [String],

  // Driver-only fields
  isOnline:       { type: Boolean, default: false },
  vehicleType:    { type: String, enum: ['standard', 'xl', 'premium'] },
  vehiclePlate:   { type: String },
}, { timestamps: true });

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.pre('save', async function () {
  if (this.isModified('passwordHash')) {
    this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  }
});

module.exports = mongoose.model('User', userSchema);