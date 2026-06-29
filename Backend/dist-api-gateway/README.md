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
- 🔑 **IAM Realm Settings**: Database-backed Keycloak realm config — see [docs/IAM_REALM_SETTINGS.md](docs/IAM_REALM_SETTINGS.md)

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
- 🔑 **IAM Realm Settings**: Database-backed Keycloak realm config — see [docs/IAM_REALM_SETTINGS.md](docs/IAM_REALM_SETTINGS.md)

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
- 🔑 **IAM Realm Settings**: Database-backed Keycloak realm config — see [docs/IAM_REALM_SETTINGS.md](docs/IAM_REALM_SETTINGS.md)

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
