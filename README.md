# Cybersio Backend Knowledge Transfer (KT)

# Cybersio API Gateway

A comprehensive API Gateway for the Cybersio microservices architecture built with Node.js and Express.js. This gateway provides routing, authentication, rate limiting, health monitoring, and circuit breaker functionality for all microservices.

## Features

- 🚀 **High Performance**: Built with Express.js and optimized for production
- 🔐 **Authentication & Authorization**: JWT-based authentication with RBAC integration
- 🛡️ **Security**: Helmet.js security headers, CORS, and rate limiting
- 🔄 **Service Discovery**: Automatic service discovery and health monitoring
- ⚡ **Circuit Breaker**: Fault tolerance with circuit breaker pattern
- 📊 **Health Monitoring**: Comprehensive health checks for all services
- 🎯 **Load Balancing**: Round-robin load balancing strategy
- 📝 **Logging**: Structured logging with Winston
- 🐳 **Docker Ready**: Complete containerization with docker-compose
- 📚 **API Documentation**: Built-in API documentation and health endpoints

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Mobile App    │    │   External API  │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────▼─────────────┐
                    │      API Gateway          │
                    │   (Port 3000)             │
                    └─────────────┬─────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐         ┌─────▼─────┐
    │   RBAC    │         │   Auth    │         │   User    │
    │ Service   │         │ Service   │         │ Service   │
    │ (3002)    │         │ (3003)    │         │ (3004)    │
    └───────────┘         └───────────┘         └───────────┘
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐
    │Notification│         │   File    │
    │ Service    │         │ Service   │
    │ (3005)     │         │ (3006)    │
    └───────────┘         └───────────┘
```

## Quick Start

### 1. Using Docker Compose (Recommended)

```bash
# Clone and navigate to the project
cd api-gateway

# Start all services
docker-compose up -d

# Check gateway health
curl http://localhost:3000/api/v1/health

# View logs
docker-compose logs -f api-gateway
```

### 2. Local Development

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your settings

# Start the gateway
npm run dev

# Or start in production mode
npm start
```

## API Endpoints

### Gateway Management

- `GET /` - Gateway information
- `GET /api/v1/health` - Gateway health check
- `GET /api/v1/stats` - Gateway statistics (requires auth)
- `GET /api/v1/health/:service` - Individual service health check
- `POST /api/v1/cache/clear` - Clear service health cache (requires auth)
- `GET /api/v1/circuit-breakers` - Get circuit breaker status (requires auth)
- `GET /api/docs` - API documentation

### Proxied Routes

The gateway automatically routes requests to the appropriate microservices:

#### RBAC Service (Port 3002)
- `POST /api/v1/auth/check` - Authorization check
- `POST /api/v1/auth/check-bulk` - Bulk authorization checks
- `GET /api/v1/auth/permissions/:userId` - Get user permissions
- `GET /api/v1/rbac/roles` - List all roles
- `POST /api/v1/rbac/roles` - Create new role
- `DELETE /api/v1/rbac/roles/:role` - Delete role

#### Authentication Service (Port 3003)
- `POST /api/v1/login` - User login
- `POST /api/v1/register` - User registration
- `POST /api/v1/logout` - User logout
- `POST /api/v1/refresh` - Refresh token

#### User Service (Port 3004)
- `GET /api/v1/users` - List users
- `GET /api/v1/users/:id` - Get user by ID
- `PUT /api/v1/users/:id` - Update user
- `DELETE /api/v1/users/:id` - Delete user
- `GET /api/v1/profile` - Get user profile

#### Notification Service (Port 3005)
- `GET /api/v1/notifications` - List notifications
- `POST /api/v1/notifications` - Create notification
- `PUT /api/v1/notifications/:id` - Update notification
- `DELETE /api/v1/notifications/:id` - Delete notification

#### File Service (Port 3006)
- `GET /api/v1/files` - List files
- `POST /api/v1/upload` - Upload file
- `GET /api/v1/files/:id` - Get file
- `DELETE /api/v1/files/:id` - Delete file

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Gateway port | 3000 |
| `NODE_ENV` | Environment | development |
| `JWT_SECRET` | JWT secret key | - |
| `JWT_ALGORITHM` | JWT algorithm | HS256 |
| `JWT_EXPIRES_IN` | JWT expiration | 24h |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | 900000 |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | 1000 |
| `LOG_LEVEL` | Logging level | info |
| `CACHE_TTL` | Cache TTL in seconds | 300 |
| `RBAC_SERVICE_URL` | RBAC service URL | http://localhost:3002 |
| `AUTH_SERVICE_URL` | Auth service URL | http://localhost:3003 |
| `USER_SERVICE_URL` | User service URL | http://localhost:3004 |
| `NOTIFICATION_SERVICE_URL` | Notification service URL | http://localhost:3005 |
| `FILE_SERVICE_URL` | File service URL | http://localhost:3006 |

### Service Configuration

Each service can be configured with:

```javascript
{
  name: 'service-name',
  url: 'http://localhost:3002',
  healthEndpoint: '/health',
  timeout: 5000,
  retries: 3
}
```

## Authentication

The gateway uses JWT tokens for authentication. Include the token in the Authorization header:

```bash
curl -H "Authorization: Bearer <your-jwt-token>" \
     http://localhost:3000/api/v1/stats
```

### Authentication Flow

1. Client sends login request to `/api/v1/login`
2. Gateway proxies request to auth service
3. Auth service validates credentials and returns JWT token
4. Client includes JWT token in subsequent requests
5. Gateway validates JWT token and proxies requests to services

## Health Monitoring

### Gateway Health Check

```bash
curl http://localhost:3000/api/v1/health
```

Response:
```json
{
  "service": "cybersio-api-gateway",
  "version": "1.0.0",
  "status": "OK",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "environment": "production",
  "checks": {
    "memory": {
      "used": 45,
      "total": 128,
      "unit": "MB"
    },
    "services": {
      "totalServices": 5,
      "healthyServices": 4,
      "unhealthyServices": 1
    }
  }
}
```

### Service Health Check

```bash
curl http://localhost:3000/api/v1/health/rbac
```

## Circuit Breaker

The gateway implements circuit breaker pattern for fault tolerance:

- **CLOSED**: Normal operation, requests pass through
- **OPEN**: Service is failing, requests are blocked
- **HALF_OPEN**: Testing if service has recovered

### Circuit Breaker Configuration

```javascript
{
  threshold: 5,        // Failures before opening
  timeout: 60000,      // Time to wait before half-open
  resetTimeout: 30000  // Time to wait before retry
}
```

## Rate Limiting

The gateway implements rate limiting to prevent abuse:

- **Window**: 15 minutes (configurable)
- **Max Requests**: 1000 per window (configurable)
- **Headers**: Includes retry-after information

## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged

### Log Levels

- `error`: Error conditions
- `warn`: Warning conditions
- `info`: Informational messages
- `debug`: Debug-level messages

## Development

### Running Tests

```bash
npm test
```

### Linting

```bash
npm run lint
```

### Development Mode

```bash
npm run dev
```

## Production Deployment

### 1. Environment Setup

- Set strong JWT secrets
- Configure proper CORS origins
- Set appropriate log levels
- Configure service URLs

### 2. Security Considerations

- Use HTTPS in production
- Implement proper firewall rules
- Monitor for suspicious activity
- Regular security updates

### 3. Scaling

- Use load balancers for high availability
- Implement Redis for distributed caching
- Use container orchestration (Kubernetes)
- Monitor performance metrics

## Monitoring and Operations

### Health Checks

```bash
# Gateway health
curl http://localhost:3000/api/v1/health

# Service health
curl http://localhost:3000/api/v1/health/rbac

# Circuit breaker status
curl -H "Authorization: Bearer <token>" \
     http://localhost:3000/api/v1/circuit-breakers
```

### Statistics

```bash
curl -H "Authorization: Bearer <token>" \
     http://localhost:3000/api/v1/stats
```

### Clear Cache

```bash
curl -X POST \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"service": "rbac"}' \
     http://localhost:3000/api/v1/cache/clear
```

## Troubleshooting

### Common Issues

1. **Service Unavailable**: Check if microservices are running
2. **Authentication Failed**: Verify JWT secret configuration
3. **Rate Limit Exceeded**: Check rate limiting configuration
4. **Circuit Breaker Open**: Check service health and logs

### Logs

```bash
# Docker logs
docker-compose logs -f api-gateway

# Local logs
tail -f logs/combined.log
tail -f logs/error.log
```

## Contributing

1. Fork the repository
2. Create feature branch
3. Add tests for new functionality
4. Submit pull request

## License

This project is licensed under the ISC License.

## Support

For support and questions, please contact the Cybersio development team.


# Cybersio API Gateway

A comprehensive API Gateway for the Cybersio microservices architecture built with Node.js and Express.js. This gateway provides routing, authentication, rate limiting, health monitoring, and circuit breaker functionality for all microservices.

## Features

- 🚀 **High Performance**: Built with Express.js and optimized for production
- 🔐 **Authentication & Authorization**: JWT-based authentication with RBAC integration
- 🛡️ **Security**: Helmet.js security headers, CORS, and rate limiting
- 🔄 **Service Discovery**: Automatic service discovery and health monitoring
- ⚡ **Circuit Breaker**: Fault tolerance with circuit breaker pattern
- 📊 **Health Monitoring**: Comprehensive health checks for all services
- 🎯 **Load Balancing**: Round-robin load balancing strategy
- 📝 **Logging**: Structured logging with Winston
- 🐳 **Docker Ready**: Complete containerization with docker-compose
- 📚 **API Documentation**: Built-in API documentation and health endpoints

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Mobile App    │    │   External API  │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────▼─────────────┐
                    │      API Gateway          │
                    │   (Port 3000)             │
                    └─────────────┬─────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐         ┌─────▼─────┐
    │   RBAC    │         │   Auth    │         │   User    │
    │ Service   │         │ Service   │         │ Service   │
    │ (3002)    │         │ (3003)    │         │ (3004)    │
    └───────────┘         └───────────┘         └───────────┘
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐
    │Notification│         │   File    │
    │ Service    │         │ Service   │
    │ (3005)     │         │ (3006)    │
    └───────────┘         └───────────┘
```

## Quick Start

### 1. Using Docker Compose (Recommended)

```bash
# Clone and navigate to the project
cd api-gateway

# Start all services
docker-compose up -d

# Check gateway health
curl http://localhost:3000/api/v1/health

# View logs
docker-compose logs -f api-gateway
```

### 2. Local Development

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your settings

# Start the gateway
npm run dev

# Or start in production mode
npm start
```

## API Endpoints

### Gateway Management

- `GET /` - Gateway information
- `GET /api/v1/health` - Gateway health check
- `GET /api/v1/stats` - Gateway statistics (requires auth)
- `GET /api/v1/health/:service` - Individual service health check
- `POST /api/v1/cache/clear` - Clear service health cache (requires auth)
- `GET /api/v1/circuit-breakers` - Get circuit breaker status (requires auth)
- `GET /api/docs` - API documentation

### Proxied Routes

The gateway automatically routes requests to the appropriate microservices:

#### RBAC Service (Port 3002)
- `POST /api/v1/auth/check` - Authorization check
- `POST /api/v1/auth/check-bulk` - Bulk authorization checks
- `GET /api/v1/auth/permissions/:userId` - Get user permissions
- `GET /api/v1/rbac/roles` - List all roles
- `POST /api/v1/rbac/roles` - Create new role
- `DELETE /api/v1/rbac/roles/:role` - Delete role

#### Authentication Service (Port 3003)
- `POST /api/v1/login` - User login
- `POST /api/v1/register` - User registration
- `POST /api/v1/logout` - User logout
- `POST /api/v1/refresh` - Refresh token

#### User Service (Port 3004)
- `GET /api/v1/users` - List users
- `GET /api/v1/users/:id` - Get user by ID
- `PUT /api/v1/users/:id` - Update user
- `DELETE /api/v1/users/:id` - Delete user
- `GET /api/v1/profile` - Get user profile

#### Notification Service (Port 3005)
- `GET /api/v1/notifications` - List notifications
- `POST /api/v1/notifications` - Create notification
- `PUT /api/v1/notifications/:id` - Update notification
- `DELETE /api/v1/notifications/:id` - Delete notification

#### File Service (Port 3006)
- `GET /api/v1/files` - List files
- `POST /api/v1/upload` - Upload file
- `GET /api/v1/files/:id` - Get file
- `DELETE /api/v1/files/:id` - Delete file

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Gateway port | 3000 |
| `NODE_ENV` | Environment | development |
| `JWT_SECRET` | JWT secret key | - |
| `JWT_ALGORITHM` | JWT algorithm | HS256 |
| `JWT_EXPIRES_IN` | JWT expiration | 24h |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | 900000 |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | 1000 |
| `LOG_LEVEL` | Logging level | info |
| `CACHE_TTL` | Cache TTL in seconds | 300 |
| `RBAC_SERVICE_URL` | RBAC service URL | http://localhost:3002 |
| `AUTH_SERVICE_URL` | Auth service URL | http://localhost:3003 |
| `USER_SERVICE_URL` | User service URL | http://localhost:3004 |
| `NOTIFICATION_SERVICE_URL` | Notification service URL | http://localhost:3005 |
| `FILE_SERVICE_URL` | File service URL | http://localhost:3006 |

### Service Configuration

Each service can be configured with:

```javascript
{
  name: 'service-name',
  url: 'http://localhost:3002',
  healthEndpoint: '/health',
  timeout: 5000,
  retries: 3
}
```

## Authentication

The gateway uses JWT tokens for authentication. Include the token in the Authorization header:

```bash
curl -H "Authorization: Bearer <your-jwt-token>" \
     http://localhost:3000/api/v1/stats
```

### Authentication Flow

1. Client sends login request to `/api/v1/login`
2. Gateway proxies request to auth service
3. Auth service validates credentials and returns JWT token
4. Client includes JWT token in subsequent requests
5. Gateway validates JWT token and proxies requests to services

## Health Monitoring

### Gateway Health Check

```bash
curl http://localhost:3000/api/v1/health
```

Response:
```json
{
  "service": "cybersio-api-gateway",
  "version": "1.0.0",
  "status": "OK",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "environment": "production",
  "checks": {
    "memory": {
      "used": 45,
      "total": 128,
      "unit": "MB"
    },
    "services": {
      "totalServices": 5,
      "healthyServices": 4,
      "unhealthyServices": 1
    }
  }
}
```

### Service Health Check

```bash
curl http://localhost:3000/api/v1/health/rbac
```

## Circuit Breaker

The gateway implements circuit breaker pattern for fault tolerance:

- **CLOSED**: Normal operation, requests pass through
- **OPEN**: Service is failing, requests are blocked
- **HALF_OPEN**: Testing if service has recovered

### Circuit Breaker Configuration

```javascript
{
  threshold: 5,        // Failures before opening
  timeout: 60000,      // Time to wait before half-open
  resetTimeout: 30000  // Time to wait before retry
}
```

## Rate Limiting

The gateway implements rate limiting to prevent abuse:

- **Window**: 15 minutes (configurable)
- **Max Requests**: 1000 per window (configurable)
- **Headers**: Includes retry-after information

## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged

### Log Levels

- `error`: Error conditions
- `warn`: Warning conditions
- `info`: Informational messages
- `debug`: Debug-level messages

## Development

### Running Tests

```bash
npm test
```

### Linting

```bash
npm run lint
```

### Development Mode

```bash
npm run dev
```

## Production Deployment

### 1. Environment Setup

- Set strong JWT secrets
- Configure proper CORS origins
- Set appropriate log levels
- Configure service URLs

### 2. Security Considerations

- Use HTTPS in production
- Implement proper firewall rules
- Monitor for suspicious activity
- Regular security updates

### 3. Scaling

- Use load balancers for high availability
- Implement Redis for distributed caching
- Use container orchestration (Kubernetes)
- Monitor performance metrics

## Monitoring and Operations

### Health Checks

```bash
# Gateway health
curl http://localhost:3000/api/v1/health

# Service health
curl http://localhost:3000/api/v1/health/rbac

# Circuit breaker status
curl -H "Authorization: Bearer <token>" \
     http://localhost:3000/api/v1/circuit-breakers
```

### Statistics

```bash
curl -H "Authorization: Bearer <token>" \
     http://localhost:3000/api/v1/stats
```

### Clear Cache

```bash
curl -X POST \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"service": "rbac"}' \
     http://localhost:3000/api/v1/cache/clear
```

## Troubleshooting

### Common Issues

1. **Service Unavailable**: Check if microservices are running
2. **Authentication Failed**: Verify JWT secret configuration
3. **Rate Limit Exceeded**: Check rate limiting configuration
4. **Circuit Breaker Open**: Check service health and logs

### Logs

```bash
# Docker logs
docker-compose logs -f api-gateway

# Local logs
tail -f logs/combined.log
tail -f logs/error.log
```

## Contributing

1. Fork the repository
2. Create feature branch
3. Add tests for new functionality
4. Submit pull request

## License

This project is licensed under the ISC License.

## Support

For support and questions, please contact the Cybersio development team.
# Cybersio API Gateway

A comprehensive API Gateway for the Cybersio microservices architecture built with Node.js and Express.js. This gateway provides routing, authentication, rate limiting, health monitoring, and circuit breaker functionality for all microservices.

## Features

- 🚀 **High Performance**: Built with Express.js and optimized for production
- 🔐 **Authentication & Authorization**: JWT-based authentication with RBAC integration
- 🛡️ **Security**: Helmet.js security headers, CORS, and rate limiting
- 🔄 **Service Discovery**: Automatic service discovery and health monitoring
- ⚡ **Circuit Breaker**: Fault tolerance with circuit breaker pattern
- 📊 **Health Monitoring**: Comprehensive health checks for all services
- 🎯 **Load Balancing**: Round-robin load balancing strategy
- 📝 **Logging**: Structured logging with Winston
- 🐳 **Docker Ready**: Complete containerization with docker-compose
- 📚 **API Documentation**: Built-in API documentation and health endpoints

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Mobile App    │    │   External API  │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────▼─────────────┐
                    │      API Gateway          │
                    │   (Port 3000)             │
                    └─────────────┬─────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐         ┌─────▼─────┐
    │   RBAC    │         │   Auth    │         │   User    │
    │ Service   │         │ Service   │         │ Service   │
    │ (3002)    │         │ (3003)    │         │ (3004)    │
    └───────────┘         └───────────┘         └───────────┘
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐
    │Notification│         │   File    │
    │ Service    │         │ Service   │
    │ (3005)     │         │ (3006)    │
    └───────────┘         └───────────┘
```

## Quick Start

### 1. Using Docker Compose (Recommended)

```bash
# Clone and navigate to the project
cd api-gateway

# Start all services
docker-compose up -d

# Check gateway health
curl http://localhost:3000/api/v1/health

# View logs
docker-compose logs -f api-gateway
```

### 2. Local Development

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your settings

# Start the gateway
npm run dev

# Or start in production mode
npm start
```

## API Endpoints

### Gateway Management

- `GET /` - Gateway information
- `GET /api/v1/health` - Gateway health check
- `GET /api/v1/stats` - Gateway statistics (requires auth)
- `GET /api/v1/health/:service` - Individual service health check
- `POST /api/v1/cache/clear` - Clear service health cache (requires auth)
- `GET /api/v1/circuit-breakers` - Get circuit breaker status (requires auth)
- `GET /api/docs` - API documentation

### Proxied Routes

The gateway automatically routes requests to the appropriate microservices:

#### RBAC Service (Port 3002)
- `POST /api/v1/auth/check` - Authorization check
- `POST /api/v1/auth/check-bulk` - Bulk authorization checks
- `GET /api/v1/auth/permissions/:userId` - Get user permissions
- `GET /api/v1/rbac/roles` - List all roles
- `POST /api/v1/rbac/roles` - Create new role
- `DELETE /api/v1/rbac/roles/:role` - Delete role

#### Authentication Service (Port 3003)
- `POST /api/v1/login` - User login
- `POST /api/v1/register` - User registration
- `POST /api/v1/logout` - User logout
- `POST /api/v1/refresh` - Refresh token

#### User Service (Port 3004)
- `GET /api/v1/users` - List users
- `GET /api/v1/users/:id` - Get user by ID
- `PUT /api/v1/users/:id` - Update user
- `DELETE /api/v1/users/:id` - Delete user
- `GET /api/v1/profile` - Get user profile

#### Notification Service (Port 3005)
- `GET /api/v1/notifications` - List notifications
- `POST /api/v1/notifications` - Create notification
- `PUT /api/v1/notifications/:id` - Update notification
- `DELETE /api/v1/notifications/:id` - Delete notification

#### File Service (Port 3006)
- `GET /api/v1/files` - List files
- `POST /api/v1/upload` - Upload file
- `GET /api/v1/files/:id` - Get file
- `DELETE /api/v1/files/:id` - Delete file

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Gateway port | 3000 |
| `NODE_ENV` | Environment | development |
| `JWT_SECRET` | JWT secret key | - |
| `JWT_ALGORITHM` | JWT algorithm | HS256 |
| `JWT_EXPIRES_IN` | JWT expiration | 24h |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | 900000 |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | 1000 |
| `LOG_LEVEL` | Logging level | info |
| `CACHE_TTL` | Cache TTL in seconds | 300 |
| `RBAC_SERVICE_URL` | RBAC service URL | http://localhost:3002 |
| `AUTH_SERVICE_URL` | Auth service URL | http://localhost:3003 |
| `USER_SERVICE_URL` | User service URL | http://localhost:3004 |
| `NOTIFICATION_SERVICE_URL` | Notification service URL | http://localhost:3005 |
| `FILE_SERVICE_URL` | File service URL | http://localhost:3006 |

### Service Configuration

Each service can be configured with:

```javascript
{
  name: 'service-name',
  url: 'http://localhost:3002',
  healthEndpoint: '/health',
  timeout: 5000,
  retries: 3
}
```

## Authentication

The gateway uses JWT tokens for authentication. Include the token in the Authorization header:

```bash
curl -H "Authorization: Bearer <your-jwt-token>" \
     http://localhost:3000/api/v1/stats
```

### Authentication Flow

1. Client sends login request to `/api/v1/login`
2. Gateway proxies request to auth service
3. Auth service validates credentials and returns JWT token
4. Client includes JWT token in subsequent requests
5. Gateway validates JWT token and proxies requests to services

## Health Monitoring

### Gateway Health Check

```bash
curl http://localhost:3000/api/v1/health
```

Response:
```json
{
  "service": "cybersio-api-gateway",
  "version": "1.0.0",
  "status": "OK",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "environment": "production",
  "checks": {
    "memory": {
      "used": 45,
      "total": 128,
      "unit": "MB"
    },
    "services": {
      "totalServices": 5,
      "healthyServices": 4,
      "unhealthyServices": 1
    }
  }
}
```

### Service Health Check

```bash
curl http://localhost:3000/api/v1/health/rbac
```

## Circuit Breaker

The gateway implements circuit breaker pattern for fault tolerance:

- **CLOSED**: Normal operation, requests pass through
- **OPEN**: Service is failing, requests are blocked
- **HALF_OPEN**: Testing if service has recovered

### Circuit Breaker Configuration

```javascript
{
  threshold: 5,        // Failures before opening
  timeout: 60000,      // Time to wait before half-open
  resetTimeout: 30000  // Time to wait before retry
}
```

## Rate Limiting

The gateway implements rate limiting to prevent abuse:

- **Window**: 15 minutes (configurable)
- **Max Requests**: 1000 per window (configurable)
- **Headers**: Includes retry-after information

## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged
- ## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged
- ## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged
## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged## Logging

Structured logging with Winston:

- **Console**: Colored output for development
- **Files**: Separate files for errors and combined logs
- **Request Logging**: All HTTP requests are logged
- **Service Health**: Health check results are logged

### Log Levels

- `error`: Error conditions
- `warn`: Warning conditions
- `info`: Informational messages
- `debug`: Debug-level messages

## Development

### Running Tests

```bash
npm test
```

### Linting

```bash
npm run lint
```

### Development Mode

```bash
npm run dev
```

## Production Deployment

### 1. Environment Setup

- Set strong JWT secrets
- Configure proper CORS origins
- Set appropriate log levels
- Configure service URLs

### 2. Security Considerations

- Use HTTPS in production
- Implement proper firewall rules
- Monitor for suspicious activity
- Regular security updates

### 3. Scaling

- Use load balancers for high availability
- Implement Redis for distributed caching
- Use container orchestration (Kubernetes)
- Monitor performance metrics

## Monitoring and Operations

### Health Checks

```bash
# Gateway health
curl http://localhost:3000/api/v1/health

# Service health
curl http://localhost:3000/api/v1/health/rbac

# Circuit breaker status
curl -H "Authorization: Bearer <token>" \
     http://localhost:3000/api/v1/circuit-breakers
```

### Statistics

```bash
curl -H "Authorization: Bearer <token>" \
     http://localhost:3000/api/v1/stats
```

### Clear Cache

```bash
curl -X POST \
     -H "Authorization: Bearer <token>" \
     -H "Content-Type: application/json" \
     -d '{"service": "rbac"}' \
     http://localhost:3000/api/v1/cache/clear
```

## Troubleshooting

### Common Issues

1. **Service Unavailable**: Check if microservices are running
2. **Authentication Failed**: Verify JWT secret configuration
3. **Rate Limit Exceeded**: Check rate limiting configuration
4. **Circuit Breaker Open**: Check service health and logs

### Logs

```bash
# Docker logs
docker-compose logs -f api-gateway

# Local logs
tail -f logs/combined.log
tail -f logs/error.log
```

## Contributing

1. Fork the repository
2. Create feature branch
3. Add tests for new functionality
4. Submit pull request

## License

This project is licensed under the ISC License.

## Support

For support and questions, please contact the Cybersio development team.

Navigation Menu
cybersio-microbackend

Code
Issues
Pull requests
cybersio-microbackend
/README.md
tb-ShashwatDwivedi
tb-ShashwatDwivedi
last month
372 lines (281 loc) · 10.4 KB

Preview

Code

Blame
Cybersio API Gateway
A comprehensive API Gateway for the Cybersio microservices architecture built with Node.js and Express.js. This gateway provides routing, authentication, rate limiting, health monitoring, and circuit breaker functionality for all microservices.

Features
🚀 High Performance: Built with Express.js and optimized for production
🔐 Authentication & Authorization: JWT-based authentication with RBAC integration
🛡️ Security: Helmet.js security headers, CORS, and rate limiting
🔄 Service Discovery: Automatic service discovery and health monitoring
⚡ Circuit Breaker: Fault tolerance with circuit breaker pattern
📊 Health Monitoring: Comprehensive health checks for all services
🎯 Load Balancing: Round-robin load balancing strategy
📝 Logging: Structured logging with Winston
🐳 Docker Ready: Complete containerization with docker-compose
📚 API Documentation: Built-in API documentation and health endpoints
Architecture
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Mobile App    │    │   External API  │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                    ┌─────────────▼─────────────┐
                    │      API Gateway          │
                    │   (Port 3000)             │
                    └─────────────┬─────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐         ┌─────▼─────┐
    │   RBAC    │         │   Auth    │         │   User    │
    │ Service   │         │ Service   │         │ Service   │
    │ (3002)    │         │ (3003)    │         │ (3004)    │
    └───────────┘         └───────────┘         └───────────┘
          │                       │                       │
    ┌─────▼─────┐         ┌─────▼─────┐
    │Notification│         │   File    │
    │ Service    │         │ Service   │
    │ (3005)     │         │ (3006)    │
    └───────────┘         └───────────┘
Quick Start
1. Using Docker Compose (Recommended)
# Clone and navigate to the project
cd api-gateway

# Start all services
docker-compose up -d

# Check gateway health
curl http://localhost:3000/api/v1/health

# View logs
docker-compose logs -f api-gateway
2. Local Development
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your settings

# Start the gateway
npm run dev

# Or start in production mode
npm start
API Endpoints
Gateway Management
GET / - Gateway information
GET /api/v1/health - Gateway health check
GET /api/v1/stats - Gateway statistics (requires auth)
GET /api/v1/health/:service - Individual service health check
POST /api/v1/cache/clear - Clear service health cache (requires auth)
GET /api/v1/circuit-breakers - Get circuit breaker status (requires auth)
GET /api/docs - API documentation
Proxied Routes
The gateway automatically routes requests to the appropriate microservices:

RBAC Service (Port 3002)
POST /api/v1/auth/check - Authorization check
POST /api/v1/auth/check-bulk - Bulk authorization checks
GET /api/v1/auth/permissions/:userId - Get user permissions
GET /api/v1/rbac/roles - List all roles
POST /api/v1/rbac/roles - Create new role
DELETE /api/v1/rbac/roles/:role - Delete role


# Cybersio Frontend Knowledge Transfer (KT)

This repository implements a Single-SPA micro-frontend platform. This KT provides a practical, end-to-end guide: architecture, key files, how it boots, how to run in dev, how to build/deploy to prod, and how to troubleshoot typical issues (import maps, MIME types, scheduler, etc.).

## 1) Architecture Overview

- **Root Config (`@tb/root-config`)**: Orchestrates the platform. Injects the runtime Import Map, wires Single-SPA layout, and bootstraps MFE modules.
- **Root Container (`@tb/root-container-cybersio`)**: App shell with routing and global UI. Runs as a micro-frontend.
- **Shared Library (`@tb/shared`)**: Common UI components, utilities, hooks, state. Built as a micro-frontend and consumed by others.
- **MFEs**: `tb-pam-ui`, `tb-rbac`, `tb-siem-ui`, `tb-nac-ui`, `tb-iam-ui`, `tb-soar-ui`, `tb-ueba-ui`, `tb-va-ui` – domain apps, each independently buildable/runnable.

Runtime dependency strategy:

- Import Map is injected at runtime by `root-config/src/index.ejs` from `public/microfrontends.json`.
- Core libs (React, JSX runtime, ReactDOM client, scheduler) can be self-hosted under `root-config/public/` and referenced via the Import Map.
- Each MFE optionally externalizes shared deps (React, JSX runtime, ReactDOM client) to avoid duplicates.

## 2) Boot Flow (high level)

1. Browser requests `root-config` index.html generated from `src/index.ejs`.
2. `index.ejs` fetches `public/microfrontends.json`, builds an Import Map (React/ReactDOM paths + MFE URLs), injects it into `<head>`.
3. `import('@tb/root-config')` loads `src/tb-root-config.js`, which:
   - loads `src/microfrontend-layout.html` with Single-SPA-Layout
   - `constructApplications` creates per-route apps that load via dynamic import using the specifiers from the Import Map
   - registers and starts Single-SPA

## 3) Key Files and What They Do

### Root Config (`root-config/`)

- `root-config/src/index.ejs`

  - Injects production Import Map at runtime from `public/microfrontends.json`.
  - Maps self-hosted React artifacts (e.g., `/react@18.3.1/es2022/react.mjs`, `/react-dom@18.3.1/es2022/client.mjs`) and `scheduler` when self-hosting.
  - Finally imports `@tb/root-config` to start the platform.

- `root-config/src/tb-root-config.js`

  - Creates Single-SPA routes and registers MFEs.
  - Uses `constructApplications` and dynamic `import(name)` where `name` is resolved by the Import Map.

- `root-config/src/microfrontend-layout.html`

  - Declarative layout for Single-SPA (routes, placeholders, application names).

- `root-config/public/microfrontends.json`

  - Runtime-configurable URLs of MFEs (shared, container, pam-ui, rbac, siem-ui, nac-ui, iam-ui, soar-ui, ueba-ui, va-ui, root-config itself).

- `root-config/scripts/build-vendors.mjs`

  - Self-host vendor ESM for React/JSX runtime/ReactDOM client by downloading from `esm.sh`.
  - Mirrors nested paths (e.g., `/react@18.3.1/es2022/react.mjs`) into `public/` so absolute imports inside those bundles resolve locally.
  - Bundles `single-spa` and `single-spa-layout` with esbuild to `/public/vendor/`.
  - Explicitly pulls `scheduler` and aliases scheduler specifiers in the Import Map.

- `root-config/webpack.config.js`

  - Copies `public/` assets into prod `dist/`, including `react@18.3.1/`, `react-dom@18.3.1/`, `scheduler@0.23.2/`, `vendor/`, icons, and configs.
  - Dev server headers/CSP and MIME fix for `.mjs` during development.

- `root-config/root-config.sh`
  - Nginx provisioning for production: TLS, MIME types (`text/javascript` for `mjs`), SPA fallback for HTML, strict 404 for assets.

### Shared Library (`shared-lib/`)

- `shared-lib/src/tb-shared.js`

  - Main entry point for the shared microfrontend. Exports Single-SPA lifecycle functions (`bootstrap`, `mount`, `unmount`).
  - Central export hub for all shared components, hooks, utilities, contexts, and services.
  - Exports 270+ items including form components, data tables, charts, API helpers, validation utilities, and theme providers.

- `shared-lib/src/index.js`

  - Simple App component for standalone shared library testing/demo.

- `shared-lib/src/helper/apiInterceptor.js`

  - Centralized HTTP client with automatic token refresh, request/response interceptors.
  - Handles authentication, error handling, timeout management, and request queuing.
  - Provides `get`, `post`, `put`, `del`, `patch`, `downloadFile`, `uploadFile` methods.

- `shared-lib/src/components/Common/`

  - Form components: `FormInput.jsx`, `FormSelect.jsx`, `FormMultiSelect.jsx`, `FormRadio.jsx`, `FormTextarea.jsx`, `FormDateTime.jsx`
  - Data components: `DataTable.jsx`, `VirtualizedTable.jsx`, `StatusBadge.jsx`, `Card.jsx`
  - Navigation: `Pagination.jsx`, `LinearAccordion.jsx`, `Modal.jsx`, `ProtectedRoute.jsx`
  - Interactive: `SearchInput.jsx`, `DebouncedSearchBox.jsx`, `DateRangeFilter.jsx`, `ConfirmDialog.jsx`
  - Utilities: `LoadingSpinner.jsx`, `ThemeToggle.jsx`, `CommandPalette.jsx`, `Toast.jsx`

- `shared-lib/src/hooks/`

  - `useCommandPalette.js`: Global command search with keyboard shortcuts (Ctrl+K, ESC)
  - `useLocalStorage.js`: Local storage state management with persistence
  - `usePaginationKeyboard.js`: Keyboard navigation for paginated content

- `shared-lib/src/context/`

  - `UserContext.jsx`: User authentication and profile management
  - `DarkModeContext.jsx`: Theme switching (dark/light mode)
  - `LayoutContext.jsx`: Sidebar and layout state management
  - `IAMRealmContext.jsx`: IAM realm configuration

- `shared-lib/src/config/`

  - `Config.js`: Environment and API configuration
  - `getBackendAPI.js`: Dynamic API endpoint resolution
  - Menu configurations for different modules (PAM, SIEM, RBAC, etc.)

- `shared-lib/webpack.config.js`

  - Configures externals (`react`, `react-dom/client`, `react/jsx-runtime`) to consume shared Import Map deps.
  - HTTPS dev server with CSP and asset handling.

- `shared-lib/shared-lib.sh`
  - Nginx provisioning for production deployment with correct MIME types and caching.

### Root Container (`root-container/`)

- `root-container/src/tb-root-container-cybersio.js`

  - Single-SPA lifecycle entry point for the root container microfrontend.
  - Exports `bootstrap`, `mount`, `unmount` functions with error boundary.

- `root-container/src/root.component.js`

  - Root component wrapper that provides shared context providers (`SharedUserProvider`, `DarkModeProvider`).
  - Renders the main `App` component with shared context.

- `root-container/src/App.js`

  - Main application shell with React Router setup.
  - Handles authentication state and feature-based routing.
  - Fetches configuration and determines redirect paths based on enabled features.
  - Routes: `/login`, `/signup`, and catch-all redirects.

- `root-container/src/pages/`

  - `login/Login.jsx`: Authentication login page
  - `login/Signup.jsx`: User registration page

- `root-container/webpack.config.js`

  - Configures externals (`react`, `react-dom/client`, `react/jsx-runtime`) to consume shared Import Map deps.
  - HTTPS dev server with CSP and asset handling.

- `root-container/root-container.sh`
  - Nginx provisioning for production deployment.

### PAM UI (`tb-pam-ui/`)

- `tb-pam-ui/src/tb-pam-ui.js`

  - Single-SPA lifecycle entry point for PAM (Privileged Access Management) microfrontend.
  - Exports lifecycle functions with error boundary.

- `tb-pam-ui/src/App.jsx`

  - Main PAM application with React Router and shared context providers.
  - Uses `CommonLayout` from shared library with PAM-specific navigation.
  - Implements lazy loading for routes and role-based access control.

- `tb-pam-ui/src/constants/pam_navigation.js`

  - Defines PAM navigation structure and routes with role-based access.
  - Maps routes to lazy-loaded components (Dashboard, Users, Groups, Assets, etc.).
  - Includes role constants and protected route configuration.

- `tb-pam-ui/src/components/`

  - `Dashboard.jsx`: Main dashboard with LinearAccordion layout
  - `Users/`: User management components
  - `Groups/`: Group and role management
  - `Assets/`: Asset discovery and management
  - `Permissions/`: Permission assignment interfaces
  - `Audits/`: Audit trail and logging
  - `WorkBench/`: Administrative workbench
  - `ConsoleDashboard/`: Console management dashboard
  - `AuditDashboard/`: Audit and compliance dashboard

- `tb-pam-ui/webpack.config.js`

  - Vite-based build configuration for PAM UI.
  - Configures externals and development server settings.

- `tb-pam-ui/tb-pam-ui.sh`
  - Nginx provisioning for PAM UI production deployment.

### RBAC UI (`tb-rbac/`)

- `tb-rbac/src/tb-rbac.js`

  - Single-SPA lifecycle entry point for RBAC (Role-Based Access Control) microfrontend.
  - Exports lifecycle functions with error boundary.

- `tb-rbac/src/App.jsx`

  - Main RBAC application with routing and context providers.
  - Implements role-based access control interfaces.

- `tb-rbac/src/components/`

  - Role management interfaces
  - Permission assignment tools
  - User-role mapping components
  - Access policy configuration

- `tb-rbac/webpack.config.js`

  - Vite-based build configuration for RBAC UI.

- `tb-rbac/tb-rbac.sh`

  - Nginx provisioning for RBAC UI production deployment.

- `tb-rbac/rbac microservice.postman_collection.json`
  - Postman collection for RBAC microservice API testing.

### SIEM UI (`tb-siem-ui/`)

- `tb-siem-ui/src/tb-siem-ui.js`

  - Single-SPA lifecycle entry point for SIEM (Security Information and Event Management) microfrontend.
  - Exports lifecycle functions with error boundary.

- `tb-siem-ui/src/App.jsx`

  - Main SIEM application with routing and context providers.
  - Implements security monitoring and incident response interfaces.

- `tb-siem-ui/src/components/`

  - Security dashboard and monitoring components
  - Log analysis and correlation tools
  - Alert management interfaces
  - Incident response workflows
  - Threat detection and investigation tools

- `tb-siem-ui/webpack.config.js`

  - Vite-based build configuration for SIEM UI.

- `tb-siem-ui/tb-siem-ui.sh`
  - Nginx provisioning for SIEM UI production deployment.

### NAC UI (`tb-nac-ui/`)

- `tb-nac-ui/src/tb-nac-ui.js`

  - Single-SPA lifecycle entry point for NAC (Network Access Control) microfrontend.
  - Exports lifecycle functions (`bootstrap`, `mount`, `unmount`) with error boundary.

- `tb-nac-ui/src/App.jsx`

  - Main NAC application with React Router and shared context providers.
  - Uses `CommonLayout` from shared library with NAC-specific navigation.
  - Implements lazy loading for routes and role-based access control.
  - Integrates `SharedThemeProvider`, `SharedUserProvider`, and `SharedConfigProvider`.

- `tb-nac-ui/src/constants/nac_navigation.js`

  - Defines NAC navigation structure and routes with role-based access.
  - Maps routes to lazy-loaded components (Dashboard, Nodes, Switches, Switch Groups, Roles, Realms, etc.).
  - Includes role constants and protected route configuration.

- `tb-nac-ui/src/constants/nac_api.js`

  - Centralized API endpoint definitions for NAC backend services.
  - Defines endpoints for dashboard, nodes, users, switches, switch groups, roles, realms, authentication sources, integrations, network settings, and configuration.

- `tb-nac-ui/src/utils/api.js`

  - API utility functions for HTTP operations (GET, POST, PUT, PATCH, DELETE).
  - Uses shared API client from `@tb/cybersio-platform-shared` with automatic token refresh.

- `tb-nac-ui/src/components/`

  - `Dashboard/`: Main dashboard with network access control metrics and status
  - `Node/`: Node management and device tracking (Nodes.jsx, NodeDetails.jsx)
  - `Switches/`: Switch management with create/edit functionality (Switches.jsx, CreateEditSwitchModal.jsx)
  - `SwitchGroups/`: Switch group management with create/edit functionality (SwitchGroups.jsx)
  - `Users/`: User management interface
  - `Roles/`: Role management and configuration
  - `Realms/`: Realm management for authentication
  - `ActiveDirectory/`: Active Directory integration
  - `AuthenticationSources/`: Authentication source configuration
  - `Compliance/`: Compliance monitoring and reporting
  - `PolicyAndAccess/`: Access policy management
  - `Integration/`: Integration management (SyslogForwarding, EventLog)
  - `Network/`: Network settings and configuration
  - `Configuration/`: General configuration management
  - `Reports/`: Reporting and audit logs

- `tb-nac-ui/vite.config.js`

  - Vite-based build configuration for NAC UI.
  - Configures development server on port 8089 with CORS and CSP headers.
  - Externalizes shared dependencies (React, ReactDOM, JSX runtime) to consume shared Import Map deps.

- `tb-nac-ui/tb-nac-ui.sh`
  - Nginx provisioning for NAC UI production deployment.

### IAM UI (`tb-iam-ui/`)

- `tb-iam-ui/src/tb-iam-ui.js`

  - Single-SPA lifecycle entry point for IAM (Identity and Access Management) microfrontend.
  - Exports lifecycle functions with error boundary.

- `tb-iam-ui/src/App.jsx`

  - Main IAM application with React Router and shared context providers.
  - Implements identity and access management interfaces.

- `tb-iam-ui/src/components/`

  - Identity management interfaces
  - User provisioning and deprovisioning tools
  - Access control configuration
  - Authentication and authorization management

- `tb-iam-ui/webpack.config.js`

  - Vite-based build configuration for IAM UI.
  - Configures externals and development server settings.

- `tb-iam-ui/tb-iam-ui.sh`
  - Nginx provisioning for IAM UI production deployment.

### SOAR UI (`tb-soar-ui/`)

- `tb-soar-ui/src/tb-soar-ui.js`

  - Single-SPA lifecycle entry point for SOAR (Security Orchestration, Automation and Response) microfrontend.
  - Exports lifecycle functions with error boundary.

- `tb-soar-ui/src/App.jsx`

  - Main SOAR application with React Router and shared context providers.
  - Implements security orchestration and automation interfaces.

- `tb-soar-ui/src/components/`

  - Security orchestration workflows
  - Automation playbook management
  - Incident response automation
  - Threat intelligence integration

- `tb-soar-ui/webpack.config.js`

  - Vite-based build configuration for SOAR UI.
  - Configures externals and development server settings.

- `tb-soar-ui/tb-soar-ui.sh`
  - Nginx provisioning for SOAR UI production deployment.

### UEBA UI (`tb-ueba-ui/`)

- `tb-ueba-ui/src/tb-ueba-ui.js`

  - Single-SPA lifecycle entry point for UEBA (User and Entity Behavior Analytics) microfrontend.
  - Exports lifecycle functions with error boundary.

- `tb-ueba-ui/src/App.jsx`

  - Main UEBA application with React Router and shared context providers.
  - Implements user and entity behavior analytics interfaces.

- `tb-ueba-ui/src/components/`

  - Behavior analytics dashboards
  - Anomaly detection interfaces
  - User activity monitoring
  - Risk scoring and threat detection

- `tb-ueba-ui/webpack.config.js`

  - Vite-based build configuration for UEBA UI.
  - Configures externals and development server settings.

- `tb-ueba-ui/tb-ueba-ui.sh`
  - Nginx provisioning for UEBA UI production deployment.

### VA UI (`tb-va-ui/`)

- `tb-va-ui/src/tb-va-ui.js`

  - Single-SPA lifecycle entry point for VA (Vulnerability Assessment) microfrontend.
  - Exports lifecycle functions with error boundary.

- `tb-va-ui/src/App.jsx`

  - Main VA application with React Router and shared context providers.
  - Implements vulnerability assessment and management interfaces.

- `tb-va-ui/src/components/`

  - Vulnerability scanning interfaces
  - Risk assessment dashboards
  - Vulnerability management workflows
  - Reporting and compliance tools

- `tb-va-ui/webpack.config.js`

  - Vite-based build configuration for VA UI.
  - Configures externals and development server settings.

- `tb-va-ui/tb-va-ui.sh`
  - Nginx provisioning for VA UI production deployment.

## 4) Important Functions (by responsibility)

### Single-SPA Orchestration (`root-config/`)

- **Route Construction and Application Registration**
  - `constructRoutes(layoutHtml)` in `tb-root-config.js`: Parses `microfrontend-layout.html` to a route tree.
  - `constructApplications({ routes, loadApp })`: Creates application descriptors. `loadApp({ name })` uses dynamic `import(name)` so names must exist in the Import Map.
  - `registerApplication(app)` and `start()`: Activates apps based on route activity functions.

### Import Map and Module Resolution (`root-config/`)

- **Runtime Import Map Injection**
  - `injectImportMap(imports)` in `index.ejs`: Writes a `<script type="importmap">` with computed `imports`.
  - `loadJson(url)` in `index.ejs`: Loads `microfrontends.json` with `no-store` to prevent stale URLs.

### Vendor ESM Management (`root-config/scripts/`)

- **ESM Mirroring and Bundling**
  - `fetchToLocal(url, localPath)` in `build-vendors.mjs`: Downloads remote ESM (from esm.sh) and stores it under `public/` mirroring path structure.
  - Regex discovery for nested absolute esm.sh imports, then local mirroring to avoid runtime network calls and 404s.
  - `esbuild.bundle()`: Bundles single-spa and single-spa-layout with React externals to avoid duplicate React instances.

### Webpack Build Configuration

- **Development and Production Builds**
  - Dev server MIME override for `.mjs` in `root-config/webpack.config.js` so ESM loads in the browser.
  - CopyWebpackPlugin patterns ensure all mirrored folders and vendor bundles are present in `dist/`.
  - External configuration prevents bundling of shared dependencies (React, ReactDOM, JSX runtime).

### Shared Library Core Functions (`shared-lib/`)

- **HTTP Client and API Management** (`shared-lib/src/helper/apiInterceptor.js`)

  - `api.get/post/put/del/patch()`: Centralized HTTP methods with automatic token refresh.
  - `processQueue()`: Handles request queuing during token refresh to prevent race conditions.
  - `getAccessTokenLocal()`: Retrieves stored authentication tokens from localStorage.
  - `downloadFile()`, `uploadFile()`: File transfer utilities with progress tracking.

- **Authentication and User Management** (`shared-lib/src/context/UserContext.jsx`)

  - `loginUser()`: Handles user authentication with JWT token management.
  - `signOut()`: Clears user session and redirects to login.
  - `useUser()`: Hook for accessing user state and authentication status.

- **Theme and Layout Management** (`shared-lib/src/context/`)

  - `useDarkMode()`: Hook for dark/light theme switching with localStorage persistence.
  - `useLayoutState()`, `useLayoutDispatch()`: Sidebar and layout state management.
  - `toggleSidebar()`: Controls sidebar visibility and state.

- **Form Validation and Utilities** (`shared-lib/src/errorHandler/validators/`)

  - `validateEmail()`, `validateMobileNumber()`, `validatePassword()`: Input validation functions.
  - `passwordValidator()`: Comprehensive password strength validation.
  - `validateText()`, `validateNumber()`: Generic text and number validation.

- **Data Processing and UI Utilities** (`shared-lib/src/helper/`)
  - `formatDate()`: Date formatting and manipulation utilities.
  - `handleCSVDownload()`: CSV export functionality with proper formatting.
  - `getRowsData()`: Data transformation for table components.
  - `getCombinedResult()`: API response processing and error code handling.

### Root Container Functions (`root-container/`)

- **Authentication Flow** (`root-container/src/App.js`)

  - `fetchDashboardRedirect()`: Determines initial route based on user authentication and feature configuration.
  - `useSharedUser()`: Accesses shared user context for authentication state.
  - Route protection with `isAuthenticated` checks and automatic redirects.

- **Single-SPA Lifecycle** (`root-container/src/tb-root-container-cybersio.js`)
  - `bootstrap()`, `mount()`, `unmount()`: Single-SPA lifecycle functions with error boundaries.
  - Context provider wrapping for shared state management.

### PAM UI Functions (`tb-pam-ui/`)

- **Navigation and Routing** (`tb-pam-ui/src/constants/pam_navigation.js`)

  - `pamNavigationRoutes`: Defines PAM-specific routes with role-based access control.
  - `ProtectedRoute`: Wrapper component for route-level permission checking.
  - Lazy loading of components with `React.lazy()` for performance optimization.

- **Layout and Context Integration** (`tb-pam-ui/src/App.jsx`)
  - `LayoutWithContext`: Integrates shared CommonLayout with PAM-specific navigation.
  - `handleNavigate()`: Programmatic navigation with route state management.
  - Context provider composition: `SharedThemeProvider`, `SharedUserProvider`, `SharedConfigProvider`.

### RBAC UI Functions (`tb-rbac/`)

- **Role-Based Access Control**
  - Role management interfaces for creating, updating, and deleting user roles.
  - Permission assignment tools for granular access control.
  - User-role mapping components for bulk role assignments.
  - Access policy configuration interfaces.

### SIEM UI Functions (`tb-siem-ui/`)

- **Security Monitoring and Incident Response**
  - Real-time security dashboard with threat detection.
  - Log analysis and correlation tools for security events.
  - Alert management interfaces with severity classification.
  - Incident response workflows with automated remediation.
  - Threat intelligence integration and investigation tools.

### NAC UI Functions (`tb-nac-ui/`)

- **Network Access Control Management** (`tb-nac-ui/src/constants/nac_navigation.js`)

  - `nacNavigation`: Defines NAC-specific routes with role-based access control.
  - Lazy loading of components with `React.lazy()` for performance optimization.
  - Routes include Dashboard, Nodes, Switches, Switch Groups, Roles, Realms, Users, Compliance, Policy & Access, Integrations, Network, Configuration, and Reports.

- **Layout and Context Integration** (`tb-nac-ui/src/App.jsx`)

  - `LayoutWithContext`: Integrates shared CommonLayout with NAC-specific navigation.
  - `handleNavigate()`: Programmatic navigation with route state management.
  - Context provider composition: `SharedThemeProvider`, `SharedUserProvider`, `SharedConfigProvider`.
  - User role resolution from IAM roles or legacy roles.

- **Switch and Switch Group Management** (`tb-nac-ui/src/components/Switches/`, `tb-nac-ui/src/components/SwitchGroups/`)

  - Switch management with create/edit modal functionality.
  - Switch group management with tabbed create/edit interface (Definition, Roles, RADIUS, SNMP, CLI, Web Services tabs).
  - Table-based interfaces with search, pagination, and CSV export.
  - Integration with backend APIs for CRUD operations.

- **API Integration** (`tb-nac-ui/src/utils/api.js`, `tb-nac-ui/src/constants/nac_api.js`)
  - Centralized API endpoint definitions and HTTP utility functions.
  - Integration with shared API client for authentication and error handling.
  - Support for dashboard, nodes, switches, switch groups, roles, realms, and configuration endpoints.

### IAM UI Functions (`tb-iam-ui/`)

- **Identity and Access Management**
  - Identity management interfaces for user lifecycle management.
  - User provisioning and deprovisioning workflows.
  - Access control configuration and policy management.
  - Authentication and authorization management interfaces.

### SOAR UI Functions (`tb-soar-ui/`)

- **Security Orchestration and Automation**
  - Security orchestration workflows for incident response.
  - Automation playbook management and execution.
  - Incident response automation with workflow engines.
  - Threat intelligence integration and correlation.

### UEBA UI Functions (`tb-ueba-ui/`)

- **User and Entity Behavior Analytics**
  - Behavior analytics dashboards with real-time monitoring.
  - Anomaly detection interfaces with machine learning models.
  - User activity monitoring and risk scoring.
  - Threat detection based on behavioral patterns.

### VA UI Functions (`tb-va-ui/`)

- **Vulnerability Assessment and Management**
  - Vulnerability scanning interfaces with asset discovery.
  - Risk assessment dashboards with prioritization.
  - Vulnerability management workflows and remediation tracking.
  - Reporting and compliance tools for security audits.

### Configuration Management

- **Dynamic Configuration** (`shared-lib/src/config/`)
  - `fetchConfig()`: Retrieves runtime configuration from backend.
  - `getBackendAPI()`: Dynamic API endpoint resolution based on environment.
  - Menu configuration management for different modules (PAM, SIEM, RBAC, NAC).

### Error Handling and Validation

- **Centralized Error Management** (`shared-lib/src/errorHandler/`)
  - `handler()`: Centralized error processing and user notification.
  - `ErrorDisplay` component: User-friendly error message display.
  - Error type classification: `ERROR_TYPES`, `SUCCESS_TYPES`, `WARNING_TYPES`.

### Performance and Optimization

- **Component Optimization**
  - Lazy loading with `React.Suspense` for route-level code splitting.
  - Virtualized tables for large dataset rendering.
  - Debounced search inputs to reduce API calls.
  - Memoized components and hooks for performance optimization.

## 5) Development: Run Locally

Prereqs:

- Node.js 18+

Install deps per package:

```bash
cd root-config && npm i && cd ..
cd root-container && npm i && cd ..
cd shared-lib && npm i && cd ..
cd tb-pam-ui && npm i && cd ..
cd tb-rbac && npm i && cd ..
cd tb-siem-ui && npm i && cd ..
cd tb-nac-ui && npm i && cd ..
cd tb-iam-ui && npm i && cd ..
cd tb-soar-ui && npm i && cd ..
cd tb-ueba-ui && npm i && cd ..
cd tb-va-ui && npm i && cd ..
```

Run services (separate terminals):

```bash
# Root Config
cd root-config
npm start

# Shared Library
cd shared-lib
npm start

# Root Container
cd root-container
npm start

# PAM / RBAC / SIEM / NAC / IAM / SOAR / UEBA / VA UIs
cd tb-pam-ui && npm start
cd tb-rbac && npm start
cd tb-siem-ui && npm start
cd tb-nac-ui && npm start
cd tb-iam-ui && npm start
cd tb-soar-ui && npm start
cd tb-ueba-ui && npm start
cd tb-va-ui && npm start
```

Open the main app at https://<HOST_IP>:9000

Notes:

- `root-config` start will prebuild vendor ESM (React/JSX runtime/ReactDOM client) into `public/` and copy on serve.
- Ensure `public/microfrontends.json` host/ports match local dev servers.

## 6) Build for Production

Per service:

```bash
cd root-config && npm run build && cd ..
cd root-container && npm run build && cd ..
cd shared-lib && npm run build && cd ..
cd tb-pam-ui && npm run build && cd ..
cd tb-rbac && npm run build && cd ..
cd tb-siem-ui && npm run build && cd ..
cd tb-nac-ui && npm run build && cd ..
cd tb-iam-ui && npm run build && cd ..
cd tb-soar-ui && npm run build && cd ..
cd tb-ueba-ui && npm run build && cd ..
cd tb-va-ui && npm run build && cd ..
```

Artifacts:

- `root-config/dist/` contains:
  - `index.html`, `tb-root-config.js`, `microfrontends.json`, `config.json`, icons
  - Self-hosted libraries: `react@18.3.1/`, `react-dom@18.3.1/`, `scheduler@0.23.2/`, `vendor/`

## 7) Production Deployment (Nginx)

Each package includes a helper `*.sh` script to configure Nginx for HTTPS static hosting:

- `root-config/root-config.sh` → serves `root-config/dist` on 9000
- `root-container/root-container.sh` → serves `root-container/dist` on 8081
- `shared-lib/shared-lib.sh` → serves `shared-lib/dist` on 8080
- Similar for other MFEs (PAM, RBAC, SIEM, NAC, IAM, SOAR, UEBA, VA)

**Quick Deployment Script:**

- `run-all.sh` → Deploys all microfrontends with Nginx configuration. Requires TLS certificates at `/opt/certificate.pem` and `/opt/key.pem`. Prompts for server IP address.

Key Nginx settings in scripts:

- `include /etc/nginx/mime.types;` and `types { text/javascript js mjs; }` to serve ESM properly
- SPA fallback for app HTML, strict 404 for asset files (to avoid returning HTML for module URLs)

Deploy flow example (root-config):

```bash
cd root-config
npm run build
sudo bash root-config.sh
```

## 8) Troubleshooting

- Failed to resolve module specifier 'react' / 'react-dom' / 'react-dom/client'

  - Ensure Import Map entries exist in `index.ejs` and URLs are reachable.
  - For prod, verify `dist/` contains mirrored React/ReactDOM paths configured in Import Map.

- 404 for `/react@18.3.1/es2022/react.mjs` (or similar)

  - Verify `root-config/dist/react@18.3.1/es2022/react.mjs` exists.
  - Re-run `root-config` vendor build (triggered by `npm start`/`npm run prebuild`).

- MIME error (application/octet-stream) for `.mjs`

  - Nginx must include proper types: `types { text/javascript js mjs; }`.

- Dynamic import failed for `@tb/root-container-cybersio`

  - Verify `https://<HOST_IP>:8081/tb-root-container-cybersio.js` exists and serves JS.
  - Check Nginx config: asset routes should use `try_files $uri =404;` not the SPA fallback.

- React hooks error (dispatcher null) or `forwardRef is not a function`
  - Indicates multiple React copies. Ensure all MFEs externalize React to the shared Import Map entries and your Import Map points to a single React instance.

## 9) Conventions and Guidelines

- Follow frontend style rules: TailwindCSS, no MUI, functional components, clear naming.
- Error handling: loading states, graceful fallbacks, and error boundaries.
- Keep components small (≤30 lines when practical) and self-documenting.

## 10) Project Structure (reference)

```
cybersio-microfrontend/
├── root-config/            # Single-SPA root; Import Map & vendor ESM
├── root-container/         # App shell micro-frontend
├── shared-lib/             # Shared components/utilities micro-frontend
├── tb-pam-ui/              # PAM (Privileged Access Management) micro-frontend
├── tb-rbac/                # RBAC (Role-Based Access Control) micro-frontend
├── tb-siem-ui/             # SIEM (Security Information and Event Management) micro-frontend
├── tb-nac-ui/              # NAC (Network Access Control) micro-frontend
├── tb-iam-ui/              # IAM (Identity and Access Management) micro-frontend
├── tb-soar-ui/             # SOAR (Security Orchestration, Automation and Response) micro-frontend
├── tb-ueba-ui/             # UEBA (User and Entity Behavior Analytics) micro-frontend
├── tb-va-ui/               # VA (Vulnerability Assessment) micro-frontend
├── run-all.sh              # Script to deploy all microfrontends with Nginx
└── README.md
```

## 11) Components and Helper Functions

### Shared Library (`@tb/shared`) Components

#### Core UI Components (`shared-lib/src/components/Common/`)

**Form Components:**

- `FormInput.jsx` - Text input with password toggle, icons, validation, sizes (sm/md/lg)
- `FormSelect.jsx` - Dropdown select with search, multi-select support
- `FormMultiSelect.jsx` - Multi-selection dropdown with tags
- `FormRadio.jsx` - Radio button groups with validation
- `FormTextarea.jsx` - Textarea with auto-resize and validation
- `FormDateTime.jsx` - Date/time picker with range support

**Data Display:**

- `DataTable.jsx` - Advanced table with sorting, filtering, pagination, column toggle, search
- `VirtualizedTable.jsx` - High-performance table for large datasets
- `StatusBadge.jsx` - Status indicators with colors and icons
- `Card.jsx` - Flexible card container with header/body/footer

**Navigation & Layout:**

- `Pagination.jsx` - Full-featured pagination with keyboard navigation
- `LinearAccordion.jsx` - Collapsible content sections
- `Modal.jsx` - Accessible modal with overlay and escape handling
- `ProtectedRoute.jsx` - Route protection with authentication checks

**Interactive Elements:**

- `SearchInput.jsx` - Debounced search with clear button
- `DebouncedSearchBox.jsx` - Advanced search with suggestions
- `DateRangeFilter.jsx` - Date range picker for filtering
- `ConfirmDialog.jsx` - Confirmation dialogs with custom actions

**Utility Components:**

- `LoadingSpinner.jsx` - Loading indicators with size variants
- `ThemeToggle.jsx` - Dark/light mode switcher
- `CommandPalette.jsx` - Global command search (Ctrl+K)
- `Toast.jsx` - Notification system with auto-dismiss

#### Specialized Components

**Charts (`shared-lib/src/components/charts/`):**

- Recharts-based chart components for data visualization

**Buttons (`shared-lib/src/components/Buttons/`):**

- Various button variants and states

**Table (`shared-lib/src/components/table/`):**

- Advanced table configurations and utilities

#### Custom Hooks (`shared-lib/src/hooks/`)

- `useCommandPalette.js` - Global command palette with keyboard shortcuts (Ctrl+K, ESC)
- `useLocalStorage.js` - Local storage state management with persistence
- `usePaginationKeyboard.js` - Keyboard navigation for paginated content

#### API & Services (`shared-lib/src/api/`, `shared-lib/src/services/`)

- REST API clients with error handling
- Authentication services
- Data fetching utilities

### Root Container Components

**Main App (`root-container/src/`):**

- `App.js` - Main application shell with routing
- `root.component.js` - Single-SPA lifecycle component
- `pages/` - Route-level page components

### PAM UI Components (`tb-pam-ui/src/components/`)

**Dashboard Components:**

- `Dashboard.jsx` - Main dashboard with LinearAccordion layout
- `ConsoleDashboard/` - Console management dashboard
- `AuditDashboard/` - Audit trail and logging dashboard

**Domain-Specific Components:**

- `Accounts/` - Account management components
- `Assets/` - Asset management and discovery
- `Users/` - User management interface
- `Groups/` - Group and role management
- `Permissions/` - Permission assignment and management
- `Audits/` - Audit log viewing and filtering
- `WorkBench/` - Administrative workbench

**Layout Components:**

- `Layout/` - Shared layout components for PAM UI
- `Common/` - PAM-specific common components

### RBAC UI Components (`tb-rbac/src/components/`)

- Role-based access control interface components
- Permission management tools
- User-role assignment interfaces

### SIEM UI Components (`tb-siem-ui/src/components/`)

- Security information and event management interfaces
- Log analysis and monitoring components
- Alert management and incident response tools

### NAC UI Components (`tb-nac-ui/src/components/`)

**Dashboard Components:**

- `Dashboard/` - Main dashboard with network access control metrics and status

**Network Management Components:**

- `Node/` - Node management and device tracking (Nodes.jsx, NodeDetails.jsx)
- `Switches/` - Switch management with create/edit modal (Switches.jsx, CreateEditSwitchModal.jsx)
- `SwitchGroups/` - Switch group management with tabbed create/edit interface (SwitchGroups.jsx)

**Access Control Components:**

- `Users/` - User management interface
- `Roles/` - Role management and configuration
- `Realms/` - Realm management for authentication
- `ActiveDirectory/` - Active Directory integration
- `AuthenticationSources/` - Authentication source configuration
- `PolicyAndAccess/` - Access policy management

**Monitoring and Compliance:**

- `Compliance/` - Compliance monitoring and reporting
- `Reports/` - Reporting and audit logs

**Integration Components:**

- `Integration/` - Integration management
- `SyslogForwarding/` - Syslog forwarding configuration
- `EventLog/` - Event logging and monitoring

**Configuration Components:**

- `Network/` - Network settings and configuration
- `Configuration/` - General configuration management

### IAM UI Components (`tb-iam-ui/src/components/`)

- Identity and access management interface components
- User lifecycle management tools
- Access control configuration interfaces
- Authentication and authorization management

### SOAR UI Components (`tb-soar-ui/src/components/`)

- Security orchestration workflow interfaces
- Automation playbook management tools
- Incident response automation components
- Threat intelligence integration interfaces

### UEBA UI Components (`tb-ueba-ui/src/components/`)

- Behavior analytics dashboards
- Anomaly detection interfaces
- User activity monitoring components
- Risk scoring and threat detection tools

### VA UI Components (`tb-va-ui/src/components/`)

- Vulnerability scanning interfaces
- Risk assessment dashboards
- Vulnerability management workflows
- Reporting and compliance tools

### Utility Functions and Helpers

#### Configuration (`shared-lib/src/config/`)

- Environment configuration management
- API endpoint configuration
- Feature flags and settings

#### Error Handling (`shared-lib/src/errorHandler/`)

- Global error boundary components
- Error logging and reporting
- User-friendly error messages

#### Performance Utils (`shared-lib/src/utils/`)

- Debouncing and throttling functions
- Performance monitoring utilities
- Memory optimization helpers

## 12) Useful Scripts

- `root-config/scripts/build-vendors.mjs`: Mirrors esm.sh React/ReactDOM/scheduler ESM locally and bundles single-spa libs.
- `root-config/root-config.sh` et al.: Provision Nginx with correct MIME and SPA/asset handling.
- `run-all.sh`: Deploys all microfrontends with Nginx configuration. Requires TLS certificates at `/opt/certificate.pem` and `/opt/key.pem`. Prompts for server IP address.

---

For issues, check troubleshooting first, then verify Import Map URLs, Nginx MIME config, and that each service's `dist/` is deployed to the correct host/port.
