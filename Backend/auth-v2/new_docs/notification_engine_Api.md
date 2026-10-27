# Notification Engine — Brief API Reference

Service root: `notification-engine` (Express). Default port: **9443** (HTTPS when `certs/server.key` and `certs/server.cert` exist; otherwise HTTP).

## Common

### Authentication

All routes under `/notifications` require header:

```http
X-API-Key: <key from API_KEYS env>
```

| Status | Body |
|--------|------|
| 401 | `{ "success": false, "message": "Unauthorized" }` |
| 503 | `{ "success": false, "message": "API keys are not configured" }` |

### Response envelope

**Success**

```json
{
  "success": true,
  "message": "…",
  "data": { }
}
```

**Error**

```json
{
  "success": false,
  "message": "…",
  "error": [ ]
}
```

`error` is optional (e.g. validation details: `{ "path": "field", "message": "…" }`).

---

## Health (no API key)

### `GET /health`

**Response 200**

```json
{
  "status": "OK",
  "timestamp": "2026-10-14T06:00:00.000Z"
}
```

---

## Email configuration

### `GET /notifications/emailSetup`

**Response 200**

```json
{
  "success": true,
  "message": "Email configuration retrieved successfully",
  "data": {
    "email": {
      "smtp_provider": "outlook",
      "host": "smtp.office365.com",
      "port": 587,
      "username": "user@example.com",
      "from_address": "user@example.com",
      "from_name": "Alerts",
      "secure": false,
      "tls_mode": "starttls",
      "updated_at": "2026-10-01T07:11:31.199Z"
    }
  }
}
```

Password is never returned.

**Response 404**

```json
{
  "success": false,
  "message": "Email configuration not found"
}
```

### `POST /notifications/emailSetup`

**Content-Type:** `multipart/form-data` or `application/x-www-form-urlencoded` (parsed by `multer().none()`).

**Body:** flat fields, or nested `email` as object / JSON string.

**Request example (JSON shape; send as form fields or JSON if your client posts JSON before form middleware — typical clients use form fields):**

```json
{
  "smtp_provider": "custom",
  "host": "smtp.example.com",
  "port": 587,
  "secure": false,
  "tls_mode": "starttls",
  "username": "user@example.com",
  "password": "secret",
  "from_address": "noreply@example.com",
  "from_name": "Notification Engine"
}
```

| Field | Notes |
|-------|--------|
| `smtp_provider` | `gmail` \| `outlook` \| `custom` (default `gmail`) |
| `host` | Required for meaningful `custom` SMTP |
| `port` | 1–65535 (default `587`) |
| `tls_mode` / `tlsMode` | `ssl` \| `starttls` \| `opportunistic` \| `plain` |
| `require_tls` / `requireTls`, `ignore_tls` / `ignoreTls` | boolean |
| `username`, `password` | optional; either or both may be saved |
| `from_address`, `from_name` | optional; `from_address` defaults to `username` when set |

**Response 200**

```json
{
  "success": true,
  "message": "Email configuration saved successfully",
  "data": {
    "smtp_provider": "custom",
    "username": "user@example.com",
    "from_address": "noreply@example.com",
    "port": 587,
    "secure": false,
    "tls_mode": "starttls"
  }
}
```

**Response 400** — Joi validation

```json
{
  "success": false,
  "message": "Validation failed",
  "error": [
    { "path": "smtp_provider", "message": "…" }
  ]
}
```

**Response 400** — invalid `email` JSON string

```json
{
  "success": false,
  "message": "Invalid \"email\" JSON string"
}
```

---

## Send email

### `POST /notifications/emails`

**Content-Type:** `multipart/form-data` (supports file attachments).

**Fields**

| Field | Required | Notes |
|-------|----------|--------|
| `to` | yes | email, comma-separated list, or array (max 50) |
| `subject` | yes | 1–500 chars |
| `body` | yes | HTML; sanitized server-side |
| `cc`, `bcc` | no | same formats as `to` |
| `reply_to` / `replyTo` | no | email |
| `in_reply_to` / `inReplyTo` | no | Message-ID |
| `references` | no | space-separated Message-IDs |
| `message_id` / `messageId` | no | Message-ID |
| `priority` | no | `high` \| `normal` \| `low` |
| `attachments` | no | files (max 5 default; blocked dangerous extensions) |

**Request example (multipart fields)**

```
to=user@example.com
subject=Test
body=<p>Hello</p>
priority=normal
```

**Response 202** (default `EMAIL_SEND_ASYNC=true`)

```json
{
  "success": true,
  "message": "Email sent successfully",
  "data": {
    "mode": "async",
    "messageId": "<…@…>",
    "accepted": ["user@example.com"],
    "rejected": []
  }
}
```

**Response 200** (`EMAIL_SEND_ASYNC=false`)

```json
{
  "success": true,
  "message": "Email sent successfully",
  "data": {
    "messageId": "<…@…>",
    "accepted": ["user@example.com"],
    "rejected": []
  }
}
```

**Response 503** — no stored email config / missing credentials for send

```json
{
  "success": false,
  "message": "Email configuration not found. Please call /notifications/emailSetup first."
}
```

---

## SMS configuration

### `GET /notifications/smsSetup`

**Response 200**

```json
{
  "success": true,
  "message": "SMS configuration retrieved successfully",
  "data": {
    "sender_id": "+919876543210",
    "updated_at": "2026-10-01T07:11:31.199Z",
    "credentials": {
      "account_sid": "ACxxxxxxxx"
    }
  }
}
```

`auth_token` is never returned.

**Response 404**

```json
{
  "success": false,
  "message": "SMS configuration not found"
}
```

### `POST /notifications/smsSetup`

**Content-Type:** `application/json`

**Request**

```json
{
  "credentials": {
    "account_sid": "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    "auth_token": "your_auth_token"
  },
  "sender_id": "+919876543210"
}
```

`sender_id` must be E.164 (e.g. `+919876543210`).

**Response 200**

```json
{
  "success": true,
  "message": "SMS configuration saved successfully",
  "data": {
    "sender_id": "+919876543210"
  }
}
```

---

## Send SMS

### `POST /notifications/sms`

**Content-Type:** `application/json`

**Request**

```json
{
  "to": "+919876543210",
  "message": "Your alert text"
}
```

**Response 202**

```json
{
  "success": true,
  "message": "SMS accepted for delivery",
  "data": {
    "sid": "SMxxxxxxxx",
    "status": "queued"
  }
}
```

---

## Endpoint summary

| Method | Path | Auth | Body |
|--------|------|------|------|
| GET | `/health` | no | — |
| GET | `/notifications/emailSetup` | yes | — |
| POST | `/notifications/emailSetup` | yes | form / urlencoded |
| POST | `/notifications/emails` | yes | multipart |
| GET | `/notifications/smsSetup` | yes | — |
| POST | `/notifications/smsSetup` | yes | JSON |
| POST | `/notifications/sms` | yes | JSON |

Full detail: `notification-engine/docs/API_DOCUMENTATION.md`.
