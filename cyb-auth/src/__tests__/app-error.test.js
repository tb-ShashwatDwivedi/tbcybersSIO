const AppError = require('../lib/app-error');

describe('AppError', () => {
  it('creates operational errors with code and status', () => {
    const err = AppError.notFound('User not found');
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
    expect(err.isOperational).toBe(true);
  });
});
