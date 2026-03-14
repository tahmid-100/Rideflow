# RideFlow — Production-Ready Real-Time Ride-Sharing Backend

A Node.js backend for an Uber-style ride-sharing platform, built with:
- **Geospatial matching** with MongoDB 2dsphere indexes for driver discovery
- **Socket.IO** for real-time ride tracking and driver location updates
- **Redis** for driver location caching, fare queuing, and session management
- **MongoDB** for persistence with trip history, ratings, and payment records
- **JWT** authentication with refresh token rotation

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT                                  │
│  (Rider App / Driver App)                                       │
│  • Location streaming  • Trip state machine  • Fare display    │
└──────────────────────────┬──────────────────────────────────────┘
                           │ WebSocket (Socket.IO)
┌──────────────────────────▼──────────────────────────────────────┐
│                     SOCKET LAYER (socket.js)                    │
│  request-ride │ accept-ride │ location-update │ cancel │ rate   │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                 RIDE SERVICE (RideService.js)                   │
│  • Driver matching    • Fare calculation    • State transitions │
│  • Surge pricing      • ETA computation     • Trip persistence  │
└──────┬──────────────────────────────────┬───────────────────────┘
       │                                  │
┌──────▼──────────┐             ┌─────────▼──────────┐
│   MongoDB       │             │     Redis           │
│ Users (riders   │             │ • Driver locations  │
│   & drivers)    │             │ • Active ride state │
│ Trips           │             │ • Surge zone cache  │
│ Payments        │             │ • Rate limit keys   │
│ Ratings         │             └────────────────────┘
└─────────────────┘
```

---

## Project Structure

```
rideflow/
├── src/
│   ├── server.js                   # Entry point & graceful shutdown
│   ├── app.js                      # Express app setup
│   ├── socket.js                   # Socket.IO real-time layer
│   ├── config/
│   │   ├── database.js             # MongoDB connection
│   │   └── redis.js                # Redis connection + geo helpers
│   ├── models/
│   │   ├── User.js                 # Rider/driver schema (roles, ratings)
│   │   ├── Trip.js                 # Trip schema (route, state, fare)
│   │   ├── Payment.js              # Payment record schema
│   │   └── Rating.js               # Rating schema (rider ↔ driver)
│   ├── services/
│   │   ├── MatchingService.js      # Geospatial driver discovery & assignment
│   │   ├── FareService.js          # Fare calculation + surge pricing
│   │   ├── RideService.js          # Ride lifecycle state machine
│   │   ├── LocationService.js      # Driver location ingestion & caching
│   │   └── AuthService.js          # JWT auth + token rotation
│   ├── middleware/
│   │   ├── auth.js                 # JWT HTTP middleware
│   │   ├── rateLimiter.js          # HTTP + WebSocket rate limiting
│   │   ├── errorHandler.js         # Global error handler
│   │   └── validation.js           # express-validator rule sets
│   ├── routes/
│   │   ├── auth.js                 # /api/auth/*
│   │   ├── rides.js                # /api/rides/*
│   │   ├── drivers.js              # /api/drivers/*
│   │   └── users.js                # /api/users/*
│   └── utils/
│       ├── logger.js               # Winston rotating logger
│       └── geo.js                  # Haversine, bearing, ETA helpers
├── tests/
│   ├── MatchingService.test.js     # Geo-matching unit tests
│   └── FareService.test.js         # Fare + surge calculation tests
├── scripts/
│   ├── migrate.js                  # DB migration runner
│   └── seed.js                     # Dev seed data (riders, drivers, zones)
├── .env.example
├── docker-compose.yml
├── Dockerfile
└── package.json
```

---

## Quick Start

### 1. Prerequisites
- Node.js 20+
- MongoDB 7.0+
- Redis 7.2+

### 2. Install & Configure

```bash
git clone <repo>
cd rideflow
npm install

cp .env.example .env
# Edit .env — set JWT_SECRET, MONGODB_URI, and MAPS_API_KEY at minimum
```

### 3. Run with Docker (recommended)

```bash
docker-compose up -d
# App:      http://localhost:3000
# Mongo UI: http://localhost:8081 (admin/admin)
```

### 4. Run locally

```bash
# Ensure MongoDB and Redis are running
npm run migrate        # Create indexes (including 2dsphere)
npm run seed           # Add test riders, drivers, and surge zones
npm run dev            # Start with nodemon
```

### 5. Run tests

```bash
npm test
npm run test:coverage
```

---

## REST API Reference

### Auth
| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | `{name, email, password, role}` | Register rider or driver |
| POST | `/api/auth/login` | `{emailOrPhone, password}` | Login |
| POST | `/api/auth/refresh` | `{refreshToken}` | Refresh access token |
| POST | `/api/auth/logout` | — | Revoke refresh token |
| GET | `/api/auth/me` | — | Get current user |

### Rides
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/rides/estimate` | Get fare estimate for a route |
| POST | `/api/rides` | Request a new ride |
| GET | `/api/rides/:id` | Get ride details |
| PATCH | `/api/rides/:id/cancel` | Cancel a ride (rider or driver) |
| GET | `/api/rides/history` | List user's past trips |
| POST | `/api/rides/:id/rate` | Submit a rating after trip completion |

### Drivers
| Method | Endpoint | Description |
|--------|----------|-------------|
| PATCH | `/api/drivers/availability` | Toggle online / offline status |
| GET | `/api/drivers/nearby` | List online drivers near a coordinate |
| GET | `/api/drivers/:id/stats` | Earnings, ratings, trip count |

---

## WebSocket Events

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `request-ride` | `{ pickup, dropoff, rideType }` | Rider requests a trip |
| `accept-ride` | `{ rideId }` | Driver accepts a matched request |
| `reject-ride` | `{ rideId }` | Driver rejects (re-queues matching) |
| `location-update` | `{ lat, lng, bearing, speed }` | Driver streams GPS position |
| `arrived-pickup` | `{ rideId }` | Driver marks arrival at pickup |
| `start-trip` | `{ rideId }` | Driver starts the trip |
| `end-trip` | `{ rideId, finalLocation }` | Driver ends the trip |
| `cancel-ride` | `{ rideId, reason }` | Either party cancels |
| `rate-driver` | `{ rideId, rating, comment }` | Rider submits rating |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `ride-matched` | `{ rideId, driver, eta }` | Driver found for rider |
| `no-drivers` | `{ reason }` | No available drivers nearby |
| `driver-location` | `{ lat, lng, bearing, eta }` | Live driver position update |
| `driver-arrived` | `{ rideId }` | Driver has reached pickup |
| `trip-started` | `{ rideId, startTime }` | Trip is underway |
| `trip-ended` | `{ rideId, fare, duration, distance }` | Trip completed |
| `ride-cancelled` | `{ rideId, cancelledBy, reason }` | Ride was cancelled |
| `fare-updated` | `{ rideId, estimate }` | Dynamic fare recalculation |

### Location Update Schema

```js
// Driver → Server
{ lat: 23.8103, lng: 90.4125, bearing: 47.5, speed: 32.4 }

// Server → Rider (transformed)
{ lat: 23.8103, lng: 90.4125, bearing: 47.5, eta: 180 }
```

---

## Client-Side Integration Example

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', {
  auth: { token: localStorage.getItem('accessToken') },
});

// Rider: request a ride
socket.emit('request-ride', {
  pickup:   { lat: 23.8103, lng: 90.4125, address: 'Dhaka University' },
  dropoff:  { lat: 23.7461, lng: 90.3742, address: 'Uttara Sector 7' },
  rideType: 'standard',
}, (res) => {
  if (res.error) return console.error(res.error);
  console.log('Ride requested:', res.rideId);
});

// Rider: receive matched driver
socket.on('ride-matched', ({ rideId, driver, eta }) => {
  console.log(`Driver ${driver.name} is ${eta}s away`);
  showDriverOnMap(driver.location);
});

// Rider: track live driver position
socket.on('driver-location', ({ lat, lng, bearing, eta }) => {
  updateDriverMarker({ lat, lng, bearing });
  updateEtaDisplay(eta);
});

// Rider: trip complete
socket.on('trip-ended', ({ rideId, fare, duration, distance }) => {
  showReceipt({ fare, duration, distance });
});

// Driver: stream location
function streamLocation() {
  navigator.geolocation.watchPosition(({ coords }) => {
    socket.emit('location-update', {
      lat:     coords.latitude,
      lng:     coords.longitude,
      bearing: computeBearing(prevCoords, coords),
      speed:   coords.speed ?? 0,
    });
  }, null, { enableHighAccuracy: true, maximumAge: 1000 });
}

// Driver: accept a ride
socket.on('ride-request', ({ rideId, pickup, distance }) => {
  showRidePrompt({ rideId, pickup, distance }, (accepted) => {
    socket.emit(accepted ? 'accept-ride' : 'reject-ride', { rideId });
  });
});
```

---

## Key Design Decisions

### Geospatial Driver Matching
Driver locations are stored in **Redis** as `GEO` keys (updated every 2s per active driver) for sub-millisecond nearest-driver queries. MongoDB 2dsphere indexes are used for persistent queries (history, surge zone intersection). The matching pipeline:
1. Find all online drivers within `SEARCH_RADIUS_KM` via Redis `GEORADIUS`
2. Filter by vehicle type and current capacity
3. Score candidates by ETA + acceptance rate
4. Dispatch in order; re-queue if all reject within `MATCH_TIMEOUT_MS`

### Surge Pricing
Surge multiplier is computed per zone every 60 seconds based on the demand/supply ratio (active requests vs. available drivers). Zone polygons are stored in MongoDB and checked via `$geoIntersects`. Multipliers are cached in Redis with a 60-second TTL. Riders see the surge estimate before confirming.

### Trip State Machine
Trips flow through a strict set of states to prevent invalid transitions:

```
PENDING → MATCHED → DRIVER_EN_ROUTE → DRIVER_ARRIVED
       → IN_PROGRESS → COMPLETED
       → CANCELLED (from any pre-IN_PROGRESS state)
```

State transitions are enforced in `RideService.js` and persisted atomically to MongoDB with `findOneAndUpdate` + `$set` to prevent race conditions.

### Driver Location Fanout
A single driver may have multiple riders watching (e.g., carpooling or re-dispatch). Socket.IO rooms are used per `rideId` so location events are fanned out only to the relevant rider(s), not broadcast globally.

### Connection Recovery
Drivers reconnecting mid-trip re-join their active ride room automatically. Riders receive a `driver-location` snapshot on reconnect so the map doesn't appear stale.

### Rate Limiting
- **HTTP**: Global 100 req/15min; Auth routes 10 req/15min
- **WebSocket**: 120 location updates/min per driver socket (one every 500ms)
- Both use Redis for distributed enforcement; fall back to in-memory when Redis is unavailable.

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port |
| `MONGODB_URI` | `mongodb://localhost:27017/rideflow` | MongoDB connection |
| `REDIS_HOST` | `localhost` | Redis host |
| `JWT_SECRET` | — | **Required** — JWT signing secret |
| `JWT_EXPIRES_IN` | `7d` | Access token TTL |
| `MAPS_API_KEY` | — | **Required** — Geocoding + ETA provider |
| `SEARCH_RADIUS_KM` | `5` | Initial driver search radius |
| `MATCH_TIMEOUT_MS` | `15000` | Time before re-queuing unmatched ride |
| `SURGE_INTERVAL_MS` | `60000` | Surge recalculation frequency |
| `DRIVER_LOCATION_TTL` | `30` | Redis TTL (seconds) for driver position |
| `WS_RATE_LIMIT_MAX` | `120` | Max location updates/min per driver |
| `ALLOWED_ORIGINS` | — | Comma-separated CORS origins |
