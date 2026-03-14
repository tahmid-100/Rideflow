# 🔐 RideFlow Authentication System

A production-ready JWT authentication system with refresh token rotation for ride-sharing platforms.

---

## 📚 Table of Contents

- [Overview](#overview)
- [Core Concepts](#core-concepts)
- [Two-Token Strategy](#two-token-strategy)
- [Token Rotation Security](#token-rotation-security)
- [API Endpoints](#api-endpoints)
- [Code Structure](#code-structure)
- [Detailed Function Documentation](#detailed-function-documentation)
- [Authentication Flow](#authentication-flow)
- [Security Features](#security-features)
- [Client Integration](#client-integration)
- [Environment Variables](#environment-variables)

---

## 🎯 Overview

The RideFlow authentication system implements **JWT (JSON Web Token)** authentication with **refresh token rotation** — a security pattern that issues short-lived access tokens and longer-lived refresh tokens that can be rotated (exchanged for new ones).

---

## 📖 Core Concepts

### What is Authentication?

Authentication is verifying *"who you are"* — like showing your ID at airport security.

### What is JWT (JSON Web Token)?

Think of JWT like a **digital passport**:

- 🔑 Proves your identity
- 📝 Contains user information (user ID)
- 🔒 Digitally signed (can't be tampered with)
- ⏰ Can expire after a certain time

---

## 🔑 Two-Token Strategy

```
┌─────────────────────────┐      ┌─────────────────────────┐
│    ACCESS TOKEN         │      │    REFRESH TOKEN        │
│    (Short-lived)        │      │    (Long-lived)         │
├─────────────────────────┤      ├─────────────────────────┤
│ 🏨 Like a hotel room key│      │ 🛂 Like your passport   │
│ 📅 Valid for 7 days     │      │ 📅 Valid for 30 days    │
│ 📱 Used for API calls   │      │ 🔄 Used ONLY for refresh│
│ ⚠️  If stolen, limited  │      │ 🛡️  Can be revoked      │
│    damage               │      │    server-side          │
│ 💾 Stored in memory     │      │ 🍪 Stored in HTTP-only  │
│                         │      │    cookie               │
└─────────────────────────┘      └─────────────────────────┘
```

---

## 🔄 Token Rotation Security

```
Normal Flow:
┌─────────┐     ┌─────────┐     ┌─────────┐     ┌─────────┐
│  Have   │────▶│ Use for │────▶│  Old    │────▶│ Get NEW │
│ Refresh │     │ Refresh │     │  Token  │     │ Refresh │
│  Token  │     │Endpoint │     │ Invalid │     │  Token  │
└─────────┘     └─────────┘     └─────────┘     └─────────┘
```

> **Why rotation?** If someone steals your token, they can only use it once! The real user will get an error and know something's wrong.

---

## 🚀 API Endpoints

| Method | Endpoint | Description | Request Body |
|--------|----------|-------------|--------------|
| `POST` | `/api/auth/register` | Register new user | `{ name, email, password, role, phone, vehicleType, vehiclePlate }` |
| `POST` | `/api/auth/login` | Login user | `{ emailOrPhone, password }` |
| `POST` | `/api/auth/refresh` | Get new tokens | *(refresh token from cookie)* |
| `POST` | `/api/auth/logout` | Logout user | *(refresh token from cookie)* |

All successful auth responses return `{ accessToken, user }` + a `Set-Cookie` header with the refresh token.

---

## 📁 Code Structure

```
src/
├── services/
│   └── AuthService.js      # Core authentication logic
├── models/
│   └── User.js             # User schema with password methods
├── middleware/
│   └── auth.js             # JWT verification middleware
└── routes/
    └── auth.js             # Auth API routes
```

---

## 🔧 Detailed Function Documentation

### 1. Token Generation

#### `signAccess(userId)`

```js
function signAccess(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}
```

- **Purpose:** Creates a short-lived access token
- **Returns:** JWT string (e.g. `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`)

#### `signRefresh(userId)`

```js
function signRefresh(userId) {
  return jwt.sign({ sub: userId, type: 'refresh' }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
}
```

- **Purpose:** Creates a long-lived refresh token
- **Note:** Includes `type: 'refresh'` to distinguish from access tokens

---

### 2. Registration

```js
async function register(userData)
```

**Flow:**

```
Client Request → Register
    │
    ├─→ Check if email exists
    │       ├─→ Yes → Throw 409 Error
    │       └─→ No  → Continue
    │
    ├─→ Create user in database
    │       └─→ Password auto-hashed (pre-save hook)
    │
    ├─→ Generate access + refresh tokens
    │
    ├─→ Store refresh token in user document
    │
    └─→ Return tokens + user data
```

**Request body example:**

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "secure123",
  "role": "driver",
  "phone": "+1234567890",
  "vehicleType": "standard",
  "vehiclePlate": "ABC123"
}
```

---

### 3. Login

```js
async function login({ emailOrPhone, password })
```

**Flow:**

```
Login Request
    │
    ├─→ Find user by email OR phone
    │       ├─→ Not found → Throw 401
    │       └─→ Found → Continue
    │
    ├─→ Verify password (bcrypt comparison)
    │       ├─→ Invalid → Throw 401
    │       └─→ Valid → Continue
    │
    ├─→ Generate new tokens
    │
    ├─→ Store refresh token
    │
    └─→ Return tokens + user data
```

**Password verification (User model method):**

```js
userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};
```

---

### 4. Token Refresh *(Most Critical)*

```js
async function refresh(token)
```

**Token rotation visualization:**

```
BEFORE REFRESH:
┌─────────────────────────────────┐
│ User's refreshTokens array:     │
│ [ "token123", "token456" ]      │
│                   ↑             │
│     Client sends "token123"     │
└─────────────────────────────────┘

DURING REFRESH:
┌─────────────────────────────────┐
│ 1. Verify "token123" signature  │
│ 2. Check if exists in array ✅  │
│ 3. Remove "token123" from array │
│ 4. Generate "token789" (NEW)    │
│ 5. Add "token789" to array      │
└─────────────────────────────────┘

AFTER REFRESH:
┌─────────────────────────────────┐
│ User's refreshTokens array:     │
│ [ "token456", "token789" ]      │
│                   ↑             │
│     Client gets "token789"      │
└─────────────────────────────────┘

🚫 "token123" can NEVER be used again!
```

**Security check:**

```js
if (!user || !user.refreshTokens.includes(token)) {
  throw new Error('Token reuse detected'); // Possible theft!
}
```

---

### 5. Logout

```js
async function logout(userId, token)
```

- **Purpose:** Invalidates the refresh token
- **How:** Removes the specific token from the user's `refreshTokens` array using MongoDB `$pull`

---

## 🔄 Complete Authentication Flow

```
┌────────┐     ┌────────┐     ┌────────┐     ┌────────┐
│ Client │     │ Server │     │  Auth  │     │   DB   │
│        │     │ Routes │     │Service │     │        │
└───┬────┘     └───┬────┘     └───┬────┘     └───┬────┘
    │               │               │               │
    │ POST /register│               │               │
    ├──────────────▶│               │               │
    │               │ register()    │               │
    │               ├──────────────▶│               │
    │               │               │ findOne(email)│
    │               │               ├──────────────▶│
    │               │               │◀──────────────┤
    │               │               │ create(user)  │
    │               │               ├──────────────▶│
    │               │               │◀──────────────┤
    │               │◀──────────────┤               │
    │◀──────────────┤               │               │
    │ tokens+cookie │               │               │
    │               │               │               │
    │ POST /login   │               │               │
    ├──────────────▶│               │               │
    │               │ login()       │               │
    │               ├──────────────▶│               │
    │               │               │ findOne+verify│
    │               │               ├──────────────▶│
    │               │               │◀──────────────┤
    │               │◀──────────────┤               │
    │◀──────────────┤               │               │
    │               │               │               │
    │ API Request   │               │               │
    ├──────────────▶│               │               │
    │               │ auth middleware               │
    │               │──┐ verify token               │
    │               │◀─┘            │               │
    │◀──────────────┤               │               │
    │               │               │               │
    │ Token Expired │               │               │
    ├──────────────▶│ (401)         │               │
    │◀──────────────┤               │               │
    │               │               │               │
    │ POST /refresh │               │               │
    ├──────────────▶│               │               │
    │               │ refresh()     │               │
    │               ├──────────────▶│               │
    │               │               │ verify+rotate │
    │               │               ├──────────────▶│
    │               │               │◀──────────────┤
    │               │◀──────────────┤               │
    │◀──────────────┤               │               │
    │ (new tokens)  │               │               │
```

---

## 🛡️ Security Features

| Feature | Protection Against | Implementation |
|---|---|---|
| Short-lived access tokens | Limited damage if stolen | 7-day expiry |
| Refresh token rotation | Replay attacks | One-time use tokens |
| Token storage in DB | Server-side revocation | `refreshTokens` array in User model |
| HTTP-only cookies | XSS (Cross-Site Scripting) | Cannot be accessed by JavaScript |
| Token type separation | Refresh token used as access token | `type: 'refresh'` claim |
| Password hashing | Password leaks | bcrypt with 12 salt rounds |
| Email uniqueness | Duplicate accounts | MongoDB unique index |

---

## 💻 Client Integration

### Registration

```js
async function register(userData) {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(userData),
    credentials: 'include', // Important for cookies!
  });

  const { accessToken, user } = await response.json();

  // Store in memory only — not localStorage!
  sessionStorage.setItem('accessToken', accessToken);

  return { accessToken, user };
}
```

### Authenticated API Request

```js
async function apiRequest(url, options = {}) {
  const token = sessionStorage.getItem('accessToken');

  const response = await fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token}`,
    },
    credentials: 'include', // Sends refresh token cookie
  });

  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiRequest(url, options); // Retry original request
    }
  }

  return response;
}
```

### Token Refresh

```js
async function refreshAccessToken() {
  try {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include', // Send refresh token cookie
    });

    if (response.ok) {
      const { accessToken } = await response.json();
      sessionStorage.setItem('accessToken', accessToken);
      return accessToken;
    }
  } catch (error) {
    window.location.href = '/login';
  }
}
```

### Logout

```js
async function logout() {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });

  sessionStorage.removeItem('accessToken');
  window.location.href = '/login';
}
```

---

## ⚙️ Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `JWT_SECRET` | *(required)* | Secret key for signing JWTs |
| `JWT_EXPIRES_IN` | `7d` | Access token expiration |
| `REFRESH_TOKEN_EXPIRY` | `30d` | Refresh token expiration |
| `NODE_ENV` | `development` | Environment (affects cookie security) |

**`.env` example:**

```env
JWT_SECRET=your_super_secret_key_here
JWT_EXPIRES_IN=7d
REFRESH_TOKEN_EXPIRY=30d
NODE_ENV=production
```

---

## ✅ Best Practices Implemented

- [x] Password hashing with bcrypt
- [x] Email uniqueness validation
- [x] Refresh token rotation
- [x] HTTP-only cookies for refresh tokens
- [x] Short-lived access tokens
- [x] Server-side token revocation
- [x] Proper error handling
- [x] Token type separation (`type: 'refresh'` claim)
- [x] Database storage of valid tokens