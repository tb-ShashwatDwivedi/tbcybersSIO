import { AppError, NotFoundError } from '../lib/app-error.js';

describe('AppError', () => {
  test('NotFoundError has 404 status', () => {
    const err = new NotFoundError();
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
  });
});
