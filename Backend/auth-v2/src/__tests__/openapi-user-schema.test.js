import { openApiSpec } from '../docs/openapi.js';

describe('CreateUserRequest OpenAPI schema', () => {
  const schema = openApiSpec.components.schemas.CreateUserRequest;

  test('requires username, email, password only', () => {
    expect(schema.required).toEqual(['username', 'email', 'password']);
    expect(schema.required).not.toContain('roleIds');
    expect(schema.required).not.toContain('profileIds');
  });

  test('documents optional roleIds and profileIds', () => {
    expect(schema.properties.roleIds.type).toBe('array');
    expect(schema.properties.profileIds.type).toBe('array');
  });

  test('UserDetail includes profiles', () => {
    const detail = openApiSpec.components.schemas.UserDetail;
    expect(detail.allOf[1].properties.profiles).toBeDefined();
    expect(detail.allOf[1].properties.profileIds).toBeDefined();
  });
});
