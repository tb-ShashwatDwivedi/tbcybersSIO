/** Run: node Service/aisoc2/redisUrl.test.js */
const assert = require('assert');
const { redisUrl } = require('./redis');

const saved = { ...process.env };

function withEnv(patch, fn) {
  for (const k of Object.keys(patch)) {
    if (patch[k] === undefined) delete process.env[k];
    else process.env[k] = patch[k];
  }
  try {
    fn();
  } finally {
    for (const k of ['REDIS_URL', 'REDIS_HOST', 'REDIS_PORT', 'REDIS_PASSWORD']) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

withEnv({ REDIS_URL: 'redis://127.0.0.1:6379', REDIS_PASSWORD: undefined, REDIS_HOST: undefined }, () => {
  assert.strictEqual(redisUrl(), 'redis://127.0.0.1:6379');
});

withEnv({ REDIS_URL: 'redis://127.0.0.1:6379', REDIS_PASSWORD: 's3cret', REDIS_HOST: undefined }, () => {
  const u = new URL(redisUrl());
  assert.strictEqual(u.password, 's3cret');
  assert.strictEqual(u.hostname, '127.0.0.1');
});

withEnv(
  { REDIS_URL: undefined, REDIS_HOST: 'r', REDIS_PORT: '6380', REDIS_PASSWORD: 'p@ss' },
  () => {
    assert.ok(redisUrl().includes(encodeURIComponent('p@ss')));
  }
);

withEnv(
  { REDIS_URL: 'redis://:old@127.0.0.1:6379', REDIS_PASSWORD: 'new', REDIS_HOST: undefined },
  () => {
    assert.strictEqual(new URL(redisUrl()).password, 'new');
  }
);

console.log('redisUrl.test.js ok');
