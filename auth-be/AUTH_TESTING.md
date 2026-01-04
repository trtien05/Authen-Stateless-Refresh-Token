# Authentication System Testing Guide

## System Overview

This authentication system uses:
- **Access Tokens** (JWT, 15 min expiry) - Stored in httpOnly cookies
- **Refresh Tokens** (Random 64-byte hash, 7 days expiry) - Stored in Redis
- **MongoDB** - User data storage
- **Redis** - Refresh token storage with auto-expiration

## Architecture

### Token Flow:
1. **Login** → Returns access + refresh tokens in cookies
2. **Refresh** → Validates refresh token, rotates both tokens
3. **Logout** → Deletes refresh token from Redis, clears cookies
4. **Logout All** → Deletes all user tokens, increments tokenVersion

### Security Features:
- ✅ HttpOnly cookies (prevents XSS)
- ✅ Secure flag for HTTPS
- ✅ SameSite strict (CSRF protection)
- ✅ Token rotation on refresh
- ✅ Token versioning for instant invalidation
- ✅ Hashed refresh tokens in Redis
- ✅ Auto-expiration via Redis TTL

## Prerequisites

1. **MongoDB** running on `localhost:27017`
2. **Redis** running on `localhost:6379`

### Quick Start with Docker:
```bash
# Start MongoDB
docker run -d -p 27017:27017 --name mongodb mongo:latest

# Start Redis
docker run -d -p 6379:6379 --name redis redis:alpine
```

## Setup

1. **Install dependencies:**
```bash
npm install
```

2. **Create .env file:**
```bash
cp .env.example .env
```

3. **Start the server:**
```bash
npm run start:dev
```

Server will run on `http://localhost:3000`

## API Endpoints

### 1. Register
```bash
POST http://localhost:3000/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "securePassword123"
}
```

**Response:**
```json
{
  "message": "User registered successfully",
  "userId": "6789..."
}
```

---

### 2. Login
```bash
POST http://localhost:3000/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "securePassword123"
}
```

**Response:**
- Status: 200 OK
- Sets cookies: `access_token`, `refresh_token`
```json
{
  "message": "Login successful"
}
```

---

### 3. Refresh Token
```bash
POST http://localhost:3000/auth/refresh
Cookie: refresh_token=<token>
```

**Response:**
- Status: 200 OK
- Rotates both cookies
```json
{
  "message": "Token refreshed"
}
```

---

### 4. Logout
```bash
POST http://localhost:3000/auth/logout
Cookie: refresh_token=<token>
```

**Response:**
```json
{
  "message": "Logout successful"
}
```

---

### 5. Logout All Sessions (Protected Route)
```bash
POST http://localhost:3000/auth/logout-all
Cookie: access_token=<token>
```

**Response:**
```json
{
  "message": "All sessions logged out"
}
```

---

## Testing with cURL

### 1. Register a User
```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'
```

### 2. Login
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}' \
  -c cookies.txt
```

### 3. Refresh Token
```bash
curl -X POST http://localhost:3000/auth/refresh \
  -b cookies.txt \
  -c cookies.txt
```

### 4. Logout
```bash
curl -X POST http://localhost:3000/auth/logout \
  -b cookies.txt
```

---

## Testing with Postman/Insomnia

1. **Enable Cookie Jar** - Cookies are managed automatically
2. **Register** → Create a new user
3. **Login** → Cookies are saved automatically
4. **Test Protected Routes** → Use the stored access_token cookie
5. **Refresh** → Get new tokens while logged in
6. **Logout** → Clear session

---

## Redis Data Structure

### Refresh Token Storage:
```
Key: refresh_token:<tokenHash>
Value: <userId>
TTL: 604800 seconds (7 days)
```

### User Token List:
```
Key: user_tokens:<userId>
Value: [tokenHash1, tokenHash2, ...]
TTL: 604800 seconds (7 days)
```

---

## Verify Redis Storage

```bash
# Connect to Redis
redis-cli

# View all refresh tokens
KEYS refresh_token:*

# Check specific token
GET refresh_token:<hash>

# View user token list
GET user_tokens:<userId>

# Check TTL
TTL refresh_token:<hash>
```

---

## MongoDB Data Structure

### Users Collection:
```json
{
  "_id": ObjectId("..."),
  "email": "user@example.com",
  "password": "$2b$10$...",  // bcrypt hashed
  "tokenVersion": 0,
  "createdAt": ISODate("..."),
  "updatedAt": ISODate("...")
}
```

---

## Common Testing Scenarios

### Scenario 1: Normal Login Flow
1. Register user
2. Login → Receives tokens
3. Access protected route with access_token
4. Token expires after 15 min
5. Refresh token → Get new access_token
6. Continue using new token

### Scenario 2: Token Rotation
1. Login → Token A
2. Refresh → Token B (Token A deleted)
3. Try to use Token A → Fails (already used)
4. Use Token B → Success

### Scenario 3: Logout All Sessions
1. Login from Device 1 → Token A
2. Login from Device 2 → Token B
3. Logout All from Device 1
4. Token A & B both invalid
5. Device 2 must login again

### Scenario 4: Stolen Refresh Token
- Refresh tokens can only be used once (rotation)
- After use, old token is immediately deleted
- Limits window for token replay attacks

---

## Error Responses

### 401 Unauthorized
- Invalid credentials
- Missing/expired access token
- Invalid/expired refresh token
- Token already used

```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

---

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 3000 |
| `MONGODB_URI` | MongoDB connection string | mongodb://localhost:27017/authdb |
| `JWT_SECRET` | JWT signing secret | defaultSecret |
| `REDIS_HOST` | Redis host | localhost |
| `REDIS_PORT` | Redis port | 6379 |
| `REDIS_PASSWORD` | Redis password | (empty) |
| `REDIS_DB` | Redis database number | 0 |

---

## Security Considerations

### Production Checklist:
- [ ] Change JWT_SECRET to a strong random value
- [ ] Set `secure: true` for HTTPS only cookies
- [ ] Use environment-based cookie settings
- [ ] Enable Redis password authentication
- [ ] Use MongoDB authentication
- [ ] Implement rate limiting on auth endpoints
- [ ] Add email verification
- [ ] Add password reset flow
- [ ] Monitor failed login attempts
- [ ] Set up Redis persistence/replication

---

## Troubleshooting

### Issue: "Cannot connect to MongoDB"
```bash
# Check MongoDB is running
docker ps | grep mongo

# Or start MongoDB
docker run -d -p 27017:27017 mongo:latest
```

### Issue: "Cannot connect to Redis"
```bash
# Check Redis is running
docker ps | grep redis

# Or start Redis
docker run -d -p 6379:6379 redis:alpine
```

### Issue: "Cookies not being set"
- Check cookie-parser is installed
- Verify CORS settings for cross-origin requests
- Check browser settings (accept cookies)

### Issue: "401 on protected routes"
- Verify access_token cookie is present
- Check JWT_SECRET matches in .env
- Token might be expired (15 min lifetime)
- Try refreshing the token

---

## Next Steps

Consider implementing:
1. **Email verification** - Verify user email addresses
2. **Password reset** - Forgot password flow
3. **2FA** - Two-factor authentication
4. **Rate limiting** - Prevent brute force attacks
5. **Audit logs** - Track authentication events
6. **Device tracking** - Show active sessions to users
7. **Remember me** - Longer refresh token expiry option
