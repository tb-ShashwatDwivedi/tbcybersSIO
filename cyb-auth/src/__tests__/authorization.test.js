const authorizationService = require('../services/authorization.service');

describe('authorizationService.buildPermissionKey', () => {
  it('joins product, resource, and action with dots', () => {
    expect(
      authorizationService.buildPermissionKey('tbsoar', 'playbook', 'execute')
    ).toBe('tbsoar.playbook.execute');
  });
});
