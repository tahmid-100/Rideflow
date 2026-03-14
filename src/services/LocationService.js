const redis = require('../config/redis');
const TTL = parseInt(process.env.DRIVER_LOCATION_TTL) || 30;

async function updateDriverLocation(driverId, lat, lng, bearing, speed) {
  const key = `driver:loc:${driverId}`;
  await redis.setex(key, TTL, JSON.stringify({ lat, lng, bearing, speed, ts: Date.now() }));
  await redis.geoadd('drivers:geo', lng, lat, driverId);
}

async function getNearbyDrivers(lat, lng, radiusKm = 5) {
  const results = await redis.georadius('drivers:geo', lng, lat, radiusKm, 'km', 'ASC', 'WITHCOORD', 'WITHDIST');
  return results.map(([id, dist, [dLng, dLat]]) => ({
    driverId: id,
    distanceKm: parseFloat(dist),
    lat: parseFloat(dLat),
    lng: parseFloat(dLng),
  }));
}

async function getDriverLocation(driverId) {
  const raw = await redis.get(`driver:loc:${driverId}`);
  return raw ? JSON.parse(raw) : null;
}

async function removeDriver(driverId) {
  await redis.zrem('drivers:geo', driverId);
  await redis.del(`driver:loc:${driverId}`);
}

module.exports = { updateDriverLocation, getNearbyDrivers, getDriverLocation, removeDriver };