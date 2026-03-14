const jwt = require('jsonwebtoken');
const User = require('../models/User');

function signAccess(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function signRefresh(userId) {
  return jwt.sign({ sub: userId, type: 'refresh' }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
}

async function register({ name, email, password, role, phone, vehicleType, vehiclePlate }) {
  const existing = await User.findOne({ email });
  if (existing) throw Object.assign(new Error('Email in use'), { status: 409 });

  const user = await User.create({
    name, email, phone, role,
    passwordHash: password,   // hashed in pre-save hook
    vehicleType, vehiclePlate,
  });

  const accessToken  = signAccess(user._id);
  const refreshToken = signRefresh(user._id);
  user.refreshTokens.push(refreshToken);
  await user.save();

  return { accessToken, refreshToken, user };
}

async function login({ emailOrPhone, password }) {
  const user = await User.findOne({
    $or: [{ email: emailOrPhone }, { phone: emailOrPhone }],
  });
  if (!user || !(await user.comparePassword(password))) {
    throw Object.assign(new Error('Invalid credentials'), { status: 401 });
  }

  const accessToken  = signAccess(user._id);
  const refreshToken = signRefresh(user._id);
  user.refreshTokens.push(refreshToken);
  await user.save();

  return { accessToken, refreshToken, user };
}

async function refresh(token) {
  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); }
  catch { throw Object.assign(new Error('Invalid token'), { status: 401 }); }

  const user = await User.findById(payload.sub);
  if (!user || !user.refreshTokens.includes(token)) {
    throw Object.assign(new Error('Token reuse detected'), { status: 401 });
  }

  user.refreshTokens = user.refreshTokens.filter(t => t !== token);
  const newAccess  = signAccess(user._id);
  const newRefresh = signRefresh(user._id);
  user.refreshTokens.push(newRefresh);
  await user.save();

  return { accessToken: newAccess, refreshToken: newRefresh };
}

async function logout(userId, token) {
  await User.findByIdAndUpdate(userId, { $pull: { refreshTokens: token } });
}

module.exports = { register, login, refresh, logout };