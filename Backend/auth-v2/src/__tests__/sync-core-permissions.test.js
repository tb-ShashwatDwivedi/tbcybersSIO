import { pamServiceBaseUrl } from '../services/auth/sync-core-permissions.js';

describe('pam service url', () => {
  test('uses the first core of a json list and a plain url', () => {
    expect(pamServiceBaseUrl('https://192.168.0.54:4002/')).toBe('https://192.168.0.54:4002');
    expect(pamServiceBaseUrl('["https://192.168.0.19:4002" ,"https://192.168.0.19:4002"]'))
      .toBe('https://192.168.0.19:4002');
    expect(pamServiceBaseUrl('https://a:4002, https://b:4002')).toBe('https://a:4002');
    expect(pamServiceBaseUrl('')).toBe('');
  });
});
