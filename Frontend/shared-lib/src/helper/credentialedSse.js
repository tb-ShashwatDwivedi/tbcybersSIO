import { getAuthHeaders } from './authFetch';

const dispatchSseBlock = (block, handlers) => {
  if (!block.trim()) return;
  let eventType = 'message';
  const dataLines = [];
  block.split('\n').forEach((line) => {
    if (line.startsWith('event:')) {
      eventType = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  });
  const data = dataLines.join('\n');
  if (!data) return;
  const payload = { data, type: eventType };
  const handler = handlers[eventType] || handlers.message;
  if (handler) handler(payload);
};

const consumeSseBuffer = (buffer, handlers) => {
  const parts = buffer.split('\n\n');
  const remainder = parts.pop() ?? '';
  parts.forEach((block) => dispatchSseBlock(block, handlers));
  return remainder;
};

/**
 * Cookie + optional Bearer SSE (fetch stream). API matches EventSource enough for .close() / addEventListener.
 */
export function openCredentialedSse(url, { onEvent = {}, onError } = {}) {
  const handlers = { ...onEvent };
  const controller = new AbortController();
  let closed = false;

  const run = async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'text/event-stream',
          ...getAuthHeaders(),
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`SSE failed: ${res.status}`);
      }
      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('SSE body missing');
      }
      const decoder = new TextDecoder();
      let buffer = '';
      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        buffer = consumeSseBuffer(buffer, handlers);
      }
    } catch (err) {
      if (!closed && err?.name !== 'AbortError') {
        onError?.(err);
      }
    }
  };

  run();

  return {
    close() {
      closed = true;
      controller.abort();
    },
    addEventListener(name, fn) {
      handlers[name] = fn;
    },
    removeEventListener(name) {
      delete handlers[name];
    },
    get onmessage() {
      return handlers.message;
    },
    set onmessage(fn) {
      handlers.message = fn;
    },
    get onerror() {
      return handlers.error;
    },
    set onerror(fn) {
      handlers.error = fn;
    },
  };
}
