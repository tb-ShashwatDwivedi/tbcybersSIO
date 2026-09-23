jest.mock('../database/db', () => ({
  query: jest.fn(),
}));

const { query } = require('../database/db');
const {
  touchUserSession,
  resetSessionTouchCache,
  getSessionTouchIntervalSeconds,
} = require('./userSessionValidation');

describe('touchUserSession', () => {
  const userId = '6a1638d9-4152-47b4-97b3-c9ceafa089e5';
  const sessionId = '6628c25c-7ac2-4d7c-8966-8192ea86e8e4';

  beforeEach(() => {
    jest.clearAllMocks();
    resetSessionTouchCache();
    delete process.env.SESSION_TOUCH_INTERVAL_SECONDS;
    query.mockResolvedValue({ rowCount: 1 });
  });

  it('skips writes when the session was touched recently in-process', async () => {
    await touchUserSession(userId, sessionId, 'local');
    await touchUserSession(userId, sessionId, 'local');

    expect(query).toHaveBeenCalledTimes(1);
  });

  it('updates by session_id with a conditional last_seen interval', async () => {
    await touchUserSession(userId, sessionId, 'sso');

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE sso_user_sessions'),
      [sessionId, getSessionTouchIntervalSeconds()],
      { isWrite: true }
    );
    expect(query.mock.calls[0][0]).toContain('WHERE session_id = $1::uuid');
    expect(query.mock.calls[0][0]).not.toContain('user_id =');
  });

  it('does not write when SESSION_TOUCH_INTERVAL_SECONDS is 0', async () => {
    process.env.SESSION_TOUCH_INTERVAL_SECONDS = '0';

    await touchUserSession(userId, sessionId, 'local');

    expect(query).not.toHaveBeenCalled();
  });
});
