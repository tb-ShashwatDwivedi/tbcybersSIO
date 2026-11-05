import https from 'node:https';
import { URL } from 'node:url';
import { env } from '../config/env.js';
import { AppError } from './app-error.js';
import { xFrameOptions } from 'helmet';

let insecureHttpsAgent;

function baseUrl() {
  const url = env.notificationEngineBaseUrl?.replace(/\/$/, '');
  if (!url) {
    throw new AppError('Notification engine is not configured', 503, 'SERVICE_UNAVAILABLE');
  }
  return url;
}

function apiKey() {
  const key = env.notificationEngineApiKey;
  if (!key) {
    throw new AppError('Notification engine API key is not configured', 503, 'SERVICE_UNAVAILABLE');
  }
  return key;
}

function defaultHeaders(extra = {}) {
  return {
    'X-API-Key': apiKey(),
    ...extra,
  };
}

function insecureAgent() {
  if (!insecureHttpsAgent) {
    insecureHttpsAgent = new https.Agent({ rejectUnauthorized: false });
  }
  return insecureHttpsAgent;
}

async function prepareRequestBody(body, headers) {
  if (body === undefined || body === null) {
    return { body: undefined, headers };
  }
  if (typeof body === 'string') {
    return { body, headers };
  }
  if (body instanceof URLSearchParams) {
    return { body: body.toString(), headers };
  }
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const wrapped = new Response(body);
    const contentType = wrapped.headers.get('content-type');
    const nextHeaders = { ...headers };
    if (contentType) {
      nextHeaders['Content-Type'] = contentType;
    }
    return {
      body: Buffer.from(await wrapped.arrayBuffer()),
      headers: nextHeaders,
    };
  }
  return { body, headers };
}

function engineFetch(urlString, init = {}) {
  const url = new URL(urlString);
  
  const useInsecureTls =
    url.protocol === 'https:' && env.notificationEngineTlsRejectUnauthorized === true;
   
  if (!useInsecureTls) {
    return fetch(urlString, init);
  }

  return new Promise((resolve, reject) => {
    (async () => {
      try {
        const method = init.method || 'GET';
        const headers = { ...(init.headers || {}) };
        const { body, headers: requestHeaders } = await prepareRequestBody(init.body, headers);
        
        const req = https.request(
          {
            hostname: url.hostname,
            port: url.port || 443,
            path: `${url.pathname}${url.search}`,
            method,
            headers: requestHeaders,
            agent: insecureAgent(),
          },
          (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
              const text = Buffer.concat(chunks).toString('utf8');
              resolve({
                ok: res.statusCode >= 200 && res.statusCode < 300,
                status: res.statusCode,
                statusText: res.statusMessage || '',
                text: async () => text,
              });
            });
          },
        );
        req.on('error', reject);
        if (body !== undefined) {
          req.write(body);
        }
        req.end();
      } catch (err) {
       
        reject(err);
      }
    })();
  });
}

async function parseJsonResponse(response) {
  const text = await response.text();
  if (!text) {
    return { success: response.ok, message: response.statusText };
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError('Invalid response from notification engine', 502, 'BAD_GATEWAY');
  }
}

export async function notificationEngineGet(path) {

  console.log(`${baseUrl()}${path}`);

  const response = await engineFetch(`${baseUrl()}${path}`, {
    method: 'GET',
    headers: defaultHeaders(),
  });
  const body = await parseJsonResponse(response);
  return { status: response.status, body };
}

export async function notificationEnginePostJson(path, payload) {
  const response = await engineFetch(`${baseUrl()}${path}`, {
    method: 'POST',
    headers: defaultHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const body = await parseJsonResponse(response);
  return { status: response.status, body };
}

export async function notificationEnginePostForm(path, fields) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'object' && !Array.isArray(value)) {
      params.set(key, JSON.stringify(value));
    } else {
      params.set(key, String(value));
    }
  }
  const response = await engineFetch(`${baseUrl()}${path}`, {
    method: 'POST',
    headers: defaultHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
    body: params.toString(),
  });
  const body = await parseJsonResponse(response);
  return { status: response.status, body };
}

export async function notificationEnginePostMultipart(path, fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        form.append(key, item);
      }
    } else {
      form.append(key, String(value));
    }
  }
  const response = await engineFetch(`${baseUrl()}${path}`, {
    method: 'POST',
    headers: defaultHeaders(),
    body: form,
  });
  const body = await parseJsonResponse(response);
  return { status: response.status, body };
}

export async function sendPasswordResetEmail({ to, resetUrl, ttlMinutes }) {
  const subject = 'Reset your password';
  const body = `<p>Use the link below to reset your password. It expires in ${ttlMinutes} minutes.</p><p><a href="${resetUrl}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`;
  const { status, body: responseBody } = await notificationEnginePostMultipart('/notifications/emails', {
    to,
    subject,
    body,
    priority: 'high',
  });
  if (status >= 400 || responseBody?.success === false) {
    const message = responseBody?.message || 'Failed to send password reset email';
    throw new AppError(message, status >= 400 && status < 600 ? status : 502, 'NOTIFICATION_FAILED');
  }
  return responseBody;
}

export async function sendLoginOtpEmail({ to, code, ttlMinutes }) {
  const subject = 'Your login code';
  const body = `<p>Your one-time login code is <strong>${code}</strong>.</p><p>It expires in ${ttlMinutes} minutes.</p><p>If you did not request this, ignore this email.</p>`;
  const { status, body: responseBody } = await notificationEnginePostMultipart('/notifications/emails', {
    to,
    subject,
    body,
    priority: 'high',
  });
  if (status >= 400 || responseBody?.success === false) {
    const message = responseBody?.message || 'Failed to send login code email';
    throw new AppError(message, status >= 400 && status < 600 ? status : 502, 'NOTIFICATION_FAILED');
  }
  return responseBody;
}
