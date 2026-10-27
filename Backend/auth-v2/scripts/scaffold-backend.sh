#!/usr/bin/env bash
# Scaffold CyberSIO IAM backend (Express, single routes file).
# Run from repo root: bash scripts/scaffold-backend.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DIRS=(
  src/config
  src/routes
  src/controllers
  src/services/auth/providers
  src/repositories
  src/middleware
  src/lib
  src/database/migrations
  src/database/seeds
  tests/unit
  tests/integration
  tests/fixtures
)

FILES=(
  src/server.js
  src/app.js
  src/config/env.js
  src/routes/index.js
  src/controllers/auth.controller.js
  src/controllers/tenant.controller.js
  src/controllers/user.controller.js
  src/controllers/role.controller.js
  src/controllers/permission.controller.js
  src/controllers/profile.controller.js
  src/controllers/group.controller.js
  src/controllers/scope.controller.js
  src/controllers/policy.controller.js
  src/controllers/authorization.controller.js
  src/controllers/audit.controller.js
  src/services/auth/auth.service.js
  src/services/auth/session.service.js
  src/services/auth/token.service.js
  src/services/auth/providers/local.provider.js
  src/services/auth/providers/ldap.provider.js
  src/services/auth/providers/oidc.provider.js
  src/services/auth/providers/saml.provider.js
  src/services/tenant.service.js
  src/services/user.service.js
  src/services/role.service.js
  src/services/permission.service.js
  src/services/profile.service.js
  src/services/group.service.js
  src/services/scope.service.js
  src/services/policy.service.js
  src/services/authorization.service.js
  src/services/audit.service.js
  src/repositories/tenant.repository.js
  src/repositories/user.repository.js
  src/repositories/credential.repository.js
  src/repositories/session.repository.js
  src/repositories/refresh-token.repository.js
  src/repositories/role.repository.js
  src/repositories/permission.repository.js
  src/repositories/profile.repository.js
  src/repositories/group.repository.js
  src/repositories/scope.repository.js
  src/repositories/policy.repository.js
  src/repositories/audit.repository.js
  src/middleware/authenticate.js
  src/middleware/tenant-context.js
  src/middleware/error-handler.js
  src/middleware/validate-request.js
  src/lib/app-error.js
  src/lib/async-handler.js
  src/lib/http-response.js
  src/lib/password.js
  src/lib/pagination.js
  src/database/pool.js
  .env.example
)

echo "Scaffolding Express backend under: $ROOT"

for dir in "${DIRS[@]}"; do
  mkdir -p "$dir"
  echo "  dir  $dir"
done

for file in "${FILES[@]}"; do
  if [[ -f "$file" ]]; then
    echo "  skip $file (exists)"
  else
    mkdir -p "$(dirname "$file")"
    touch "$file"
    echo "  file $file"
  fi
done

echo ""
echo "Done."
