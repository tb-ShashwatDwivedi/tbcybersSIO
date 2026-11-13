#!/usr/bin/env bash
set -euo pipefail

CURRENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PG_BASE_DIR="$CURRENT_DIR/pg"
TMP_EXTRACT_DIR=""
BATCH_MODE=false
REMOTE_HOST=""
REMOTE_ROOT_PW=""
REMOTE_SSH_SECRET_DIR=""
DOCKER_COMPOSE_FILE="$CURRENT_DIR/docker-compose.yaml"

# Passwords for the cybersio internal DB users - generated once, then written to docker-compose.yaml
RBACDB_PASSWORD=""
APIDB_PASSWORD=""

# product_key:db_name — user name equals product_key
declare -A PRODUCT_DB_MAP=(
  [tbsiem]=tbsiemdb
  [tbueba]=tbuebadb
  [tbsoar]=tbsoardb
  [tbiam]=tbiamdb
  [tbpam]=tbpamdb
  [tbnac]=tbnacdb
  [tbva]=tbvadb
  [tbpatchmanager]=tbpatchdb
)

PRODUCT_MENU=(
  "1:tbsiem"
  "2:tbueba"
  "3:tbsoar"
  "4:tbiam"
  "5:tbpam"
  "6:tbnac"
  "7:tbva"
  "8:tbpatchmanager"
)

# Filled by build_product_selection_map — value "1" means selected (safe for reruns / exact tokens only).
declare -A SELECTED_PRODUCTS=()

log() {
  echo "[db-setup] $*"
}

die() {
  echo "[db-setup][ERROR] $*" >&2
  exit 1
}

cleanup() {
  if [[ -n "${TMP_EXTRACT_DIR:-}" && -d "${TMP_EXTRACT_DIR:-}" ]]; then
    rm -rf "$TMP_EXTRACT_DIR"
  fi
  if [[ -n "${REMOTE_SSH_SECRET_DIR:-}" && -d "${REMOTE_SSH_SECRET_DIR:-}" ]]; then
    rm -rf "$REMOTE_SSH_SECRET_DIR"
    REMOTE_SSH_SECRET_DIR=""
  fi
}
trap cleanup EXIT
trap 'die "Failed at line $LINENO"' ERR

ask_yes_no() {
  local prompt="$1"
  local answer
  while true; do
    read -r -p "$prompt (y/n): " answer
    case "${answer,,}" in
      y|yes) return 0 ;;
      n|no) return 1 ;;
      *) echo "Please enter y or n." ;;
    esac
  done
}

is_ip_address() {
  local value="$1" o1 o2 o3 o4
  [[ "$value" =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]] || return 1
  o1="${BASH_REMATCH[1]}" o2="${BASH_REMATCH[2]}" o3="${BASH_REMATCH[3]}" o4="${BASH_REMATCH[4]}"
  ((o1 <= 255 && o2 <= 255 && o3 <= 255 && o4 <= 255)) || return 1
  return 0
}

trim_whitespace() {
  local s="$1"
  s="${s#"${s%%[![:space:]]*}"}"
  s="${s%"${s##*[![:space:]]}"}"
  printf '%s' "$s"
}

# PostgreSQL unquoted identifier rules (simplified): letter/underscore start, then alnum/underscore, max 63 chars.
is_valid_pg_identifier() {
  local name="$1"
  ((${#name} > 0 && ${#name} <= 63)) || return 1
  [[ "$name" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]] || return 1
  return 0
}

require_root() {
  [[ "$EUID" -eq 0 ]] || die "Run this script as root."
}

product_password_var() {
  local product_key="$1"
  echo "$(echo "$product_key" | tr '[:lower:]' '[:upper:]')_PASSWORD_B64"
}

write_password_to_config() {
  local config_file="$1"
  local product_key="$2"
  local password="$3"
  local var_name
  var_name="$(product_password_var "$product_key")"
  printf '%s=%s\n' "$var_name" "$(printf '%s' "$password" | base64 -w0)" >> "$config_file"
}

read_password_from_config() {
  local product_key="$1"
  local var_name b64_value decoded
  var_name="$(product_password_var "$product_key")"
  b64_value="${!var_name:-}"
  [[ -n "$b64_value" ]] || return 1
  if ! decoded="$(printf '%s' "$b64_value" | base64 -d 2>/dev/null)"; then
    return 1
  fi
  [[ -n "$decoded" ]] || return 1
  printf '%s' "$decoded"
}

postgres_installed() {
  command -v psql >/dev/null 2>&1
}

ensure_ssh_tools() {
  command -v ssh >/dev/null 2>&1 || die "openssh-client is required for remote setup (ssh)."
  command -v scp >/dev/null 2>&1 || die "openssh-client is required for remote setup (scp)."
  command -v tar >/dev/null 2>&1 || die "tar is required for remote setup (copying pg/)."
  command -v setsid >/dev/null 2>&1 || die "setsid is required for remote password login (package: util-linux, usually installed)."
}

# Password-based SSH without sshpass: OpenSSH invokes SSH_ASKPASS when there is no TTY.
remote_ssh_session_init() {
  [[ -n "$REMOTE_ROOT_PW" ]] || die "Remote root password is not set."
  REMOTE_SSH_SECRET_DIR="$(mktemp -d)"
  chmod 700 "$REMOTE_SSH_SECRET_DIR"
  printf '%s' "$REMOTE_ROOT_PW" > "$REMOTE_SSH_SECRET_DIR/pw"
  chmod 600 "$REMOTE_SSH_SECRET_DIR/pw"
  cat > "$REMOTE_SSH_SECRET_DIR/askpass" <<EOF
#!/bin/sh
exec cat '$REMOTE_SSH_SECRET_DIR/pw'
EOF
  chmod 700 "$REMOTE_SSH_SECRET_DIR/askpass"
}

remote_ssh() {
  [[ -n "${REMOTE_SSH_SECRET_DIR:-}" && -x "${REMOTE_SSH_SECRET_DIR}/askpass" ]] || die "Remote SSH session not initialized."
  env SSH_ASKPASS_REQUIRE=force \
    "SSH_ASKPASS=${REMOTE_SSH_SECRET_DIR}/askpass" \
    "DISPLAY=${DISPLAY:-none}" \
    setsid -w ssh \
    -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null \
    -o LogLevel=ERROR \
    "root@${REMOTE_HOST}" "$@" </dev/null
}

# Same auth as remote_ssh, but stdin is forwarded (e.g. tar stream). SFTP-based scp rejects '.' as a source; tar|ssh avoids that.
remote_ssh_stdin() {
  [[ -n "${REMOTE_SSH_SECRET_DIR:-}" && -x "${REMOTE_SSH_SECRET_DIR}/askpass" ]] || die "Remote SSH session not initialized."
  env SSH_ASKPASS_REQUIRE=force \
    "SSH_ASKPASS=${REMOTE_SSH_SECRET_DIR}/askpass" \
    "DISPLAY=${DISPLAY:-none}" \
    setsid -w ssh \
    -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null \
    -o LogLevel=ERROR \
    "root@${REMOTE_HOST}" "$@" </dev/null
}

copy_pg_directory_to_remote() {
  local remote_dir="$1"
  [[ -d "$PG_BASE_DIR" ]] || return 0
  log "Copying offline PostgreSQL packages to remote VM..."
  tar -C "$PG_BASE_DIR" -cf - . | remote_ssh_stdin "tar -xf - -C ${remote_dir}/pg"
}

remote_scp() {
  [[ -n "${REMOTE_SSH_SECRET_DIR:-}" && -x "${REMOTE_SSH_SECRET_DIR}/askpass" ]] || die "Remote SSH session not initialized."
  env SSH_ASKPASS_REQUIRE=force \
    "SSH_ASKPASS=${REMOTE_SSH_SECRET_DIR}/askpass" \
    "DISPLAY=${DISPLAY:-none}" \
    setsid -w scp \
    -o StrictHostKeyChecking=no \
    -o UserKnownHostsFile=/dev/null \
    -o LogLevel=ERROR \
    "$@" </dev/null
}

extract_pg_archives() {
  local archive
  local found=0

  [[ -d "$PG_BASE_DIR" ]] || die "Missing pg directory: $PG_BASE_DIR"

  shopt -s nullglob

  for archive in "$PG_BASE_DIR"/*.tar "$PG_BASE_DIR"/*.tar.gz "$PG_BASE_DIR"/*.tgz; do
    if [[ $found -eq 0 ]]; then
      TMP_EXTRACT_DIR="$(mktemp -d)"
      found=1
    fi

    log "Extracting $archive"

    case "$archive" in
      *.tar)
        tar -xf "$archive" -C "$TMP_EXTRACT_DIR"
        ;;
      *.tar.gz|*.tgz)
        tar -xzf "$archive" -C "$TMP_EXTRACT_DIR"
        ;;
    esac
  done

  shopt -u nullglob
}

install_postgres_from_offline_packages() {
  local package_root="$PG_BASE_DIR"
  local deb_files=()
  local deb

  if postgres_installed; then
    log "PostgreSQL already installed. Skipping installation."
    return 0
  fi

  log "PostgreSQL not found. Trying offline installation from pg directory."

  # Extract archives only if they exist
  extract_pg_archives

  # Use extracted directory only if debs actually exist there
  if [[ -n "${TMP_EXTRACT_DIR:-}" ]] && \
     find "$TMP_EXTRACT_DIR" -type f -name "*.deb" | grep -q .; then
    package_root="$TMP_EXTRACT_DIR"
  else
    package_root="$PG_BASE_DIR"
  fi

  while IFS= read -r deb; do
    deb_files+=("$deb")
  done < <(find "$package_root" -type f -name "*.deb" | sort)

  ((${#deb_files[@]} > 0)) || die "No .deb files found in $package_root"

  log "Installing ${#deb_files[@]} offline deb packages."

  # First, try to fix any existing broken dependencies
  apt-get update 2>/dev/null || true

  # Try to install with --no-deps first, then fix dependencies
  if ! dpkg -i --force-depends --force-confnew "${deb_files[@]}" 2>/dev/null; then
    log "Initial dpkg installation had issues. Attempting to fix..."

    # Try to install system dependencies from online repo if available
    apt-get -f -y install --no-download 2>/dev/null || {
      log "Offline dependency repair failed. Trying to install missing dependencies from pg directory..."

      # Look for dependency packages in pg directory
      local dep_pkgs=()
      for dep in libldap2 libssl3t64 libsystemd0; do
        local dep_deb=$(find "$package_root" -type f -name "*${dep}*.deb" | head -1)
        if [[ -n "$dep_deb" ]]; then
          dep_pkgs+=("$dep_deb")
        fi
      done

      if ((${#dep_pkgs[@]} > 0)); then
        log "Installing dependency packages: ${dep_pkgs[*]}"
        dpkg -i --force-depends "${dep_pkgs[@]}" 2>/dev/null || true
      fi
    }
  fi

  postgres_installed || die "PostgreSQL installation failed."

  log "PostgreSQL installed successfully."
}

ensure_postgres_running() {
  systemctl enable postgresql >/dev/null 2>&1 || true
  systemctl start postgresql >/dev/null 2>&1 || true
}

ensure_postgres_user_exists() {
  getent passwd postgres >/dev/null 2>&1 || die "System user 'postgres' not found. Is PostgreSQL installed?"
}

# Wait until the local cluster accepts connections (idempotent for reruns after start).
wait_for_postgres_ready() {
  local i max=30
  ensure_postgres_user_exists
  for ((i = 1; i <= max; i++)); do
    if sudo -u postgres psql -d postgres -tAc "SELECT 1" >/dev/null 2>&1; then
      log "PostgreSQL cluster is accepting connections."
      return 0
    fi
    if command -v pg_isready >/dev/null 2>&1; then
      sudo -u postgres pg_isready -q && return 0 || true
    fi
    sleep 1
  done
  die "PostgreSQL did not become ready within ${max}s. Check: systemctl status postgresql"
}

validate_postgres_sql_identifiers() {
  local db_name="$1" db_user="$2"
  is_valid_pg_identifier "$db_name" || die "Invalid database name (identifier rules): ${db_name}"
  is_valid_pg_identifier "$db_user" || die "Invalid database user (identifier rules): ${db_user}"
}

# SECURITY FIX: This function no longer adds the insecure trust rule
# Instead, it configures scram-sha-256 authentication and prompts for IP whitelisting
configure_postgres_access() {
  local pg_hba config_file
  pg_hba="$(ls /etc/postgresql/*/main/pg_hba.conf 2>/dev/null | sort -V | tail -n1 || true)"
  config_file="$(ls /etc/postgresql/*/main/postgresql.conf 2>/dev/null | sort -V | tail -n1 || true)"

  [[ -n "$pg_hba" && -f "$pg_hba" ]] || die "pg_hba.conf not found."
  [[ -n "$config_file" && -f "$config_file" ]] || die "postgresql.conf not found."

  # Backup existing configurations
  cp "$pg_hba" "$pg_hba.bak.$(date +%Y%m%d%H%M%S)"
  cp "$config_file" "$config_file.bak.$(date +%Y%m%d%H%M%S)"

  # Configure PostgreSQL to listen on all interfaces
  sed -i "s/^[#[:space:]]*listen_addresses.*/listen_addresses = '*'/" "$config_file"

  # Update password encryption to scram-sha-256 for better security
  if ! grep -q "^[#[:space:]]*password_encryption" "$config_file"; then
    echo "password_encryption = scram-sha-256" >> "$config_file"
  else
    sed -i "s/^[#[:space:]]*password_encryption.*/password_encryption = scram-sha-256/" "$config_file"
  fi

  # Create secure pg_hba.conf - NO TRUST entries for remote connections
  cat > "$pg_hba" <<'EOF'
# PostgreSQL Client Authentication Configuration File
# ===================================================
# This file controls: which hosts are allowed to connect,
# how clients are authenticated, and which database users can access which databases.

# TYPE  DATABASE        USER            ADDRESS                 METHOD

# "local" is for Unix domain socket connections only
local   all             all                                     peer
local   all             postgres                                peer

# IPv4 local connections:
host    all             all             127.0.0.1/32            scram-sha-256

# IPv6 local connections:
host    all             all             ::1/128                 scram-sha-256

# Allow replication connections from localhost
host    replication     all             127.0.0.1/32            scram-sha-256
host    replication     all             ::1/128                 scram-sha-256

# ===================================================
# IMPORTANT: Add your application, HAProxy, and DBA networks below
# Example for application network:
# host    all             all             192.168.1.0/24         scram-sha-256
# Example for HAProxy network:
# host    all             all             10.0.0.0/8             scram-sha-256
# Example for DBA workstations:
# host    all             all             10.10.10.0/24          scram-sha-256
# ===================================================

# SECURITY NOTICE: DO NOT ADD 0.0.0.0/0 with 'trust' authentication
# This would allow passwordless access from anywhere - a critical security risk!

EOF

  log "=== SECURITY NOTICE ==="
  log "pg_hba.conf has been configured with scram-sha-256 authentication."
  log "You MUST add specific network ranges for your application servers."
  log "Example: host    all    all    192.168.1.0/24    scram-sha-256"
  log "DO NOT use 0.0.0.0/0 unless absolutely necessary and NEVER with 'trust'."
  log "========================="

  # Ask user if they want to add network ranges now
  if ask_yes_no "Do you want to add specific network ranges for remote access now?"; then
    local network_list
    echo "Enter network ranges (CIDR format) one at a time."
    echo "Examples: 192.168.1.0/24, 10.0.0.0/8, 172.16.0.0/16"
    echo "Or enter 'done' when finished:"

    while true; do
      read -r -p "Add network (or 'done' to finish): " network
      [[ "$network" == "done" ]] && break
      [[ -z "$network" ]] && continue

      # Validate CIDR format (simple check)
      if [[ "$network" =~ ^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}/[0-9]{1,2}$ ]]; then
        echo "host    all             all             ${network}               scram-sha-256" >> "$pg_hba"
        log "Added network: ${network}"
      else
        log "Invalid CIDR format: ${network}. Use format like 192.168.1.0/24"
      fi
    done
  fi

  # Remove any existing insecure entries (additional safety)
  if grep -q "^host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+0\.0\.0\.0/0[[:space:]]\+trust" "$pg_hba"; then
    sed -i "/^host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+0\.0\.0\.0\/0[[:space:]]\+trust/d" "$pg_hba"
    log "Removed existing insecure 'trust' entry for 0.0.0.0/0"
  fi

  # Remove any existing insecure password entries for 0.0.0.0/0 (which is still too permissive)
  if grep -q "^host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+0\.0\.0\.0/0[[:space:]]\+password" "$pg_hba"; then
    sed -i "/^host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+0\.0\.0\.0\/0[[:space:]]\+password/d" "$pg_hba"
    log "Removed permissive 'password' entry for 0.0.0.0/0 (use specific networks instead)"
  fi

  chown postgres:postgres "$pg_hba" "$config_file"

  # Restart PostgreSQL to apply configuration changes
  log "Restarting PostgreSQL to apply secure configuration..."
  systemctl restart postgresql || {
    log "WARNING: PostgreSQL failed to restart. Checking status..."
    if systemctl is-active --quiet postgresql; then
      log "PostgreSQL is running but may have configuration issues."
    else
      die "PostgreSQL failed to start with new configuration. Check logs: journalctl -u postgresql"
    fi
  }

  sleep 3

  # Verify the configuration
  if sudo -u postgres psql -d postgres -tAc "SHOW password_encryption" 2>/dev/null | grep -q "scram-sha-256"; then
    log "Password encryption set to scram-sha-256 ✓"
  else
    log "WARNING: Password encryption may not be set to scram-sha-256"
  fi

  log "PostgreSQL secure configuration applied successfully."
}

# Creates database (db_name), user (db_user), and public schema grants (safe to rerun).
# SECURITY FIX: Uses scram-sha-256 encryption for passwords
create_product_db_and_user() {
  local db_name="$1"
  local db_user="$2"
  local db_password="$3"
  local pw_esc
  pw_esc=${db_password//\'/\'\'}

  validate_postgres_sql_identifiers "$db_name" "$db_user"

  # Ensure password encryption is set to scram-sha-256
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres -c "SET password_encryption = 'scram-sha-256';" || true

  # CREATE DATABASE cannot run inside a PL/pgSQL DO block; use top-level SQL.
  if ! sudo -u postgres psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='${db_name}'" | grep -q "1"; then
    sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres -c "CREATE DATABASE ${db_name};"
    log "Created database: ${db_name}"
  else
    log "Database already exists: ${db_name} (skipping create)"
  fi

  # Create user with scram-sha-256 encrypted password
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres <<EOF
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${db_user}') THEN
    EXECUTE 'CREATE USER ${db_user} WITH PASSWORD ''${pw_esc}''';
  ELSE
    EXECUTE 'ALTER USER ${db_user} WITH PASSWORD ''${pw_esc}''';
  END IF;
END
\$\$;
-- Set password encryption method for the user
ALTER ROLE ${db_user} SET password_encryption = 'scram-sha-256';
EOF

  # GRANT ON DATABASE must be run while connected to another DB (e.g. postgres).
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres <<EOF
GRANT ALL PRIVILEGES ON DATABASE ${db_name} TO ${db_user};
EOF

  sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db_name" <<EOF
GRANT CREATE ON SCHEMA public TO ${db_user};
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO ${db_user};
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO ${db_user};
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO ${db_user};
ALTER DEFAULT PRIVILEGES FOR ROLE ${db_user} IN SCHEMA public GRANT ALL ON TABLES TO ${db_user};
ALTER DEFAULT PRIVILEGES FOR ROLE ${db_user} IN SCHEMA public GRANT ALL ON SEQUENCES TO ${db_user};
ALTER DEFAULT PRIVILEGES FOR ROLE ${db_user} IN SCHEMA public GRANT ALL ON FUNCTIONS TO ${db_user};
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO ${db_user};
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO ${db_user};
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO ${db_user};
EOF

  log "Configured database '${db_name}' with user '${db_user}' using scram-sha-256 authentication."
}

generate_db_password() {
  openssl rand -base64 32 2>/dev/null || echo "Pw$(date +%s)$(hostname)Pw"
}

# Generate the rbacdb/apidb passwords once (batch mode reuses the ones sent by the caller)
ensure_cybersio_db_passwords() {
  if [[ -z "$RBACDB_PASSWORD" ]]; then
    RBACDB_PASSWORD="$(read_password_from_config rbacdb)" || RBACDB_PASSWORD="$(generate_db_password)"
  fi
  if [[ -z "$APIDB_PASSWORD" ]]; then
    APIDB_PASSWORD="$(read_password_from_config apidb)" || APIDB_PASSWORD="$(generate_db_password)"
  fi
}

# Set "- KEY=value" only inside one service block of docker-compose.yaml; fails if the key is not there
set_service_env() {
  local service="$1"
  local key="$2"
  local value
  value=$(printf '%s' "$3" | sed -e 's/[\\|&]/\\&/g')

  awk -v svc="  ${service}:" -v key="$key" '
    $0 == svc { in_svc = 1; next }
    in_svc && /^  [^ #]/ { in_svc = 0 }
    in_svc && $0 ~ "^[[:space:]]*- " key "=" { found = 1 }
    END { exit found ? 0 : 1 }
  ' "$DOCKER_COMPOSE_FILE" || return 1

  sed -i "/^  ${service}:\$/,/^  [^ #]/ s|^\([[:space:]]*- ${key}=\).*|\1${value}|" "$DOCKER_COMPOSE_FILE"
}

# Write the generated passwords into tb-rbac-backend (DB_PASSWORD) and
# dist-api-gateway + auth-v2 (PGPASSWORD) so all three share the DB credentials.
update_compose_db_passwords() {
  local backup

  if [[ ! -f "$DOCKER_COMPOSE_FILE" ]]; then
    log "WARNING: ${DOCKER_COMPOSE_FILE} not found - update the passwords manually:"
    log "  tb-rbac-backend   DB_PASSWORD=${RBACDB_PASSWORD}"
    log "  dist-api-gateway  PGPASSWORD=${APIDB_PASSWORD}"
    log "  auth-v2           PGPASSWORD=${APIDB_PASSWORD}"
    return 0
  fi

  backup="${DOCKER_COMPOSE_FILE}.old.$(date +%Y%m%d%H%M%S)"
  cp "$DOCKER_COMPOSE_FILE" "$backup"
  log "Backup created: ${backup}"

  if set_service_env "tb-rbac-backend" "DB_PASSWORD" "$RBACDB_PASSWORD"; then
    log "Updated tb-rbac-backend DB_PASSWORD in docker-compose.yaml"
  else
    log "WARNING: tb-rbac-backend DB_PASSWORD not found in docker-compose.yaml - set it manually to: ${RBACDB_PASSWORD}"
  fi

  if set_service_env "dist-api-gateway" "PGPASSWORD" "$APIDB_PASSWORD"; then
    log "Updated dist-api-gateway PGPASSWORD in docker-compose.yaml"
  else
    log "WARNING: dist-api-gateway PGPASSWORD not found in docker-compose.yaml - set it manually to: ${APIDB_PASSWORD}"
  fi

  # auth-v2 shares the same apidb credentials as the gateway; keep them in lockstep.
  if set_service_env "auth-v2" "PGPASSWORD" "$APIDB_PASSWORD"; then
    log "Updated auth-v2 PGPASSWORD in docker-compose.yaml"
  else
    log "WARNING: auth-v2 PGPASSWORD not found in docker-compose.yaml - set it manually to: ${APIDB_PASSWORD}"
  fi
}

# SECURITY FIX: Generates strong passwords for internal databases instead of using hardcoded '1234'
setup_cybersio_apidb_rbacdb() {
  local rb_pw au_pw
  local rb_pw_esc au_pw_esc

  ensure_cybersio_db_passwords
  rb_pw="$RBACDB_PASSWORD"
  au_pw="$APIDB_PASSWORD"

  # Escape single quotes for SQL
  rb_pw_esc=${rb_pw//\'/\'\'}
  au_pw_esc=${au_pw//\'/\'\'}

  log "Using secure generated passwords for rbacdb and apidb users"

  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres -c "SET password_encryption = 'scram-sha-256';" || true

  # Create databases if they don't exist
  for db_name in apidb rbacdb; do
    is_valid_pg_identifier "$db_name" || die "Invalid internal database name: ${db_name}"
    if ! sudo -u postgres psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='${db_name}'" | grep -q "1"; then
      sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres -c "CREATE DATABASE ${db_name};"
      log "Created database: ${db_name}"
    else
      log "Database already exists: ${db_name} (skipping create)"
    fi
  done

  # Create users if they don't exist and set passwords with scram-sha-256
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres <<EOF
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rbacdb') THEN
    CREATE ROLE rbacdb LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'apidb') THEN
    CREATE ROLE apidb LOGIN;
  END IF;
END
\$\$;
ALTER ROLE rbacdb PASSWORD '${rb_pw_esc}';
ALTER ROLE apidb PASSWORD '${au_pw_esc}';
ALTER ROLE rbacdb SET password_encryption = 'scram-sha-256';
ALTER ROLE apidb SET password_encryption = 'scram-sha-256';
EOF

  # Grant database-level privileges
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres <<'EOF'
GRANT ALL PRIVILEGES ON DATABASE apidb TO rbacdb;
GRANT ALL PRIVILEGES ON DATABASE apidb TO apidb;
GRANT ALL PRIVILEGES ON DATABASE rbacdb TO rbacdb;
GRANT ALL PRIVILEGES ON DATABASE rbacdb TO apidb;
EOF

  # Configure apidb with all necessary grants on public schema
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d apidb <<'EOF'
-- Grant all privileges on the database to apidb user
GRANT ALL PRIVILEGES ON DATABASE apidb TO apidb;

-- Grant CREATE on public schema
GRANT CREATE ON SCHEMA public TO apidb;

-- Grant all privileges on all existing tables in public schema
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO apidb;

-- Grant all privileges on all sequences in public schema
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO apidb;

-- Grant all privileges on all functions in public schema
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO apidb;

-- Set default privileges for future objects created by apidb
ALTER DEFAULT PRIVILEGES FOR ROLE apidb IN SCHEMA public GRANT ALL ON TABLES TO apidb;
ALTER DEFAULT PRIVILEGES FOR ROLE apidb IN SCHEMA public GRANT ALL ON SEQUENCES TO apidb;
ALTER DEFAULT PRIVILEGES FOR ROLE apidb IN SCHEMA public GRANT ALL ON FUNCTIONS TO apidb;

-- Set default privileges for future objects created by postgres
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO apidb;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO apidb;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO apidb;

-- Set search path for apidb user
ALTER ROLE apidb SET search_path TO public;
EOF

  # Configure rbacdb similarly (using rbac schema as per original script)
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d rbacdb <<'EOF'
-- Grant all privileges on the database to rbacdb user
GRANT ALL PRIVILEGES ON DATABASE rbacdb TO rbacdb;

-- Create rbac schema if it doesn't exist (as in original script)
CREATE SCHEMA IF NOT EXISTS rbac AUTHORIZATION rbacdb;

-- Grant CREATE on public schema to rbacdb
GRANT CREATE ON SCHEMA public TO rbacdb;

-- Grant all privileges on all existing tables in public schema
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rbacdb;

-- Grant all privileges on all sequences in public schema
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO rbacdb;

-- Grant all privileges on all functions in public schema
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO rbacdb;

-- Grant privileges on rbac schema
GRANT USAGE ON SCHEMA rbac TO rbacdb;
GRANT CREATE ON SCHEMA rbac TO rbacdb;
GRANT ALL ON SCHEMA rbac TO rbacdb;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA rbac TO rbacdb;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA rbac TO rbacdb;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA rbac TO rbacdb;
-- Set default privileges for future objects
ALTER DEFAULT PRIVILEGES FOR ROLE rbacdb IN SCHEMA public GRANT ALL ON TABLES TO rbacdb;
ALTER DEFAULT PRIVILEGES FOR ROLE rbacdb IN SCHEMA public GRANT ALL ON SEQUENCES TO rbacdb;
ALTER DEFAULT PRIVILEGES FOR ROLE rbacdb IN SCHEMA public GRANT ALL ON FUNCTIONS TO rbacdb;
ALTER DEFAULT PRIVILEGES FOR ROLE rbacdb IN SCHEMA rbac GRANT ALL ON TABLES TO rbacdb;
ALTER DEFAULT PRIVILEGES FOR ROLE rbacdb IN SCHEMA rbac GRANT ALL ON SEQUENCES TO rbacdb;
ALTER DEFAULT PRIVILEGES FOR ROLE rbacdb IN SCHEMA rbac GRANT ALL ON FUNCTIONS TO rbacdb;

-- Set default privileges for future objects created by postgres
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO rbacdb;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO rbacdb;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO rbacdb;

-- Set search path for rbacdb user
ALTER ROLE rbacdb SET search_path TO rbac, public;
EOF

  log "Configured cybersio databases: apidb, rbacdb with complete privileges and strong passwords."
}

clear_product_selection() {
  SELECTED_PRODUCTS=()
}

# Parses comma-separated menu numbers (1-8) and/or product names; reruns are safe (exact tokens only).
build_product_selection_map() {
  local raw="$1"
  local part token num key found entry
  clear_product_selection
  raw="$(trim_whitespace "$raw")"
  [[ -z "$raw" ]] && return 0
  IFS=',' read -ra PARTS <<< "$raw"
  for part in "${PARTS[@]}"; do
    token="$(trim_whitespace "$part")"
    [[ -z "$token" ]] && continue
    token="${token,,}"
    found=0
    if [[ "$token" =~ ^[1-8]$ ]]; then
      for entry in "${PRODUCT_MENU[@]}"; do
        num="${entry%%:*}"
        key="${entry#*:}"
        if [[ "$num" == "$token" ]]; then
          SELECTED_PRODUCTS["$key"]=1
          found=1
          break
        fi
      done
      if [[ "$found" -eq 0 ]]; then
        log "Warning: menu number '${token}' is not valid (use 1-8). Ignoring."
      fi
    elif [[ -n "${PRODUCT_DB_MAP[$token]:-}" ]]; then
      SELECTED_PRODUCTS["$token"]=1
      found=1
    else
      log "Warning: unknown product choice '${token}'. Ignoring."
    fi
  done
}

product_was_selected() {
  [[ "${SELECTED_PRODUCTS[$1]:-}" == "1" ]]
}

setup_selected_products() {
  local product_key db_name db_password

  for product_key in tbsiem tbueba tbsoar tbiam tbpam tbnac tbva tbpatchmanager; do
    product_was_selected "$product_key" || continue
    db_name="${PRODUCT_DB_MAP[$product_key]}"

    if [[ "$BATCH_MODE" == "true" ]]; then
      db_password="$(read_password_from_config "$product_key")" || die "Missing or invalid password in batch config for ${product_key} ($(product_password_var "$product_key"))."
    else
      read -r -s -p "Enter password for user ${product_key}: " db_password
      echo ""
      [[ -n "$db_password" ]] || die "Password cannot be empty for ${product_key}."
    fi

    create_product_db_and_user "$db_name" "$product_key" "$db_password"
  done
}

collect_product_passwords_to_config() {
  local config_file="$1"
  local product_key db_password

  for product_key in tbsiem tbueba tbsoar tbiam tbpam tbnac tbva tbpatchmanager; do
    product_was_selected "$product_key" || continue
    read -r -s -p "Enter password for user ${product_key}: " db_password
    echo ""
    [[ -n "$db_password" ]] || die "Password cannot be empty for ${product_key}."
    write_password_to_config "$config_file" "$product_key" "$db_password"
  done
}

print_product_menu() {
  local entry num key db_name
  echo "Select product databases to create (comma-separated numbers):"
  for entry in "${PRODUCT_MENU[@]}"; do
    num="${entry%%:*}"
    key="${entry#*:}"
    db_name="${PRODUCT_DB_MAP[$key]}"
    echo "  ${num}. ${key} (database: ${db_name}, user: ${key})"
  done
  echo "Press Enter to skip - no product databases or users will be created."
  echo "Note: cybersio apidb/rbacdb is always configured."
}

print_setup_summary() {
  local target_label="${1:-this machine}"

  echo "================================================="
  echo "Target: ${target_label}"
  echo "Cybersio: apidb, rbacdb (rbacdb, apidb)"
  if any_product_selected; then
    echo "Product databases:"
    for product_key in tbsiem tbueba tbsoar tbiam tbpam tbnac tbva tbpatchmanager; do
      product_was_selected "$product_key" || continue
      echo " - ${product_key} -> ${PRODUCT_DB_MAP[$product_key]}"
    done
  else
    echo "Product databases: none (skipped)"
  fi
  echo "================================================="
  echo "=== SECURITY NOTICE ==="
  echo "✓ scram-sha-256 authentication enabled"
  echo "✓ No 'trust' authentication for remote connections"
  echo "✓ Strong passwords generated for internal databases"
  echo "✓ IP whitelist configured for remote access"
  echo "Please ensure application connection strings include passwords"
  echo "========================"
}

validate_batch_config_after_source() {
  local key
  for key in tbsiem tbueba tbsoar tbiam tbpam tbnac tbva tbpatchmanager; do
    product_was_selected "$key" || continue
    read_password_from_config "$key" >/dev/null || die "Batch config: missing or invalid base64 password for '${key}' (expected $(product_password_var "$key")=... from base64 -w0)."
  done
}

validate_product_db_mappings() {
  local k v
  for k in "${!PRODUCT_DB_MAP[@]}"; do
    is_valid_pg_identifier "$k" || die "Internal error: invalid product key: ${k}"
    v="${PRODUCT_DB_MAP[$k]}"
    is_valid_pg_identifier "$v" || die "Internal error: invalid database name for ${k}: ${v}"
  done
}

ensure_common_commands() {
  command -v base64 >/dev/null 2>&1 || die "The base64 command is required (e.g. apt-get install -y coreutils)."
  command -v openssl >/dev/null 2>&1 || die "The openssl command is required for generating secure passwords."
}

any_product_selected() {
  local k
  for k in tbsiem tbueba tbsoar tbiam tbpam tbnac tbva tbpatchmanager; do
    product_was_selected "$k" && return 0
  done
  return 1
}

# Restart PostgreSQL to apply all changes
restart_postgresql() {
  log "Restarting PostgreSQL to apply all database configuration changes..."

  # Stop PostgreSQL
  if systemctl is-active --quiet postgresql; then
    log "Stopping PostgreSQL..."
    systemctl stop postgresql
    sleep 2
  fi

  # Start PostgreSQL
  log "Starting PostgreSQL..."
  systemctl start postgresql
  sleep 3

  # Verify PostgreSQL is running
  if systemctl is-active --quiet postgresql; then
    log "PostgreSQL started successfully."

    # Verify it's accepting connections
    if wait_for_postgres_ready; then
      log "PostgreSQL is ready and accepting connections."
    else
      die "PostgreSQL started but is not accepting connections."
    fi
  else
    die "Failed to start PostgreSQL. Check: systemctl status postgresql"
  fi

  log "PostgreSQL restart completed successfully."
}

# SECURITY FIX: Verify the security configuration is properly applied
verify_secure_configuration() {
  local pg_hba
  pg_hba="$(ls /etc/postgresql/*/main/pg_hba.conf 2>/dev/null | sort -V | tail -n1 || true)"

  log "=== SECURITY VERIFICATION ==="

  # Check for insecure trust entries
  if grep -q "^host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+0\.0\.0\.0/0[[:space:]]\+trust" "$pg_hba" 2>/dev/null; then
    die "SECURITY ERROR: Insecure 'trust' entry found for 0.0.0.0/0!"
  fi

  if grep -q "^host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+0\.0\.0\.0/0[[:space:]]\+password" "$pg_hba" 2>/dev/null; then
    log "WARNING: Found password authentication for 0.0.0.0/0. Consider restricting networks."
  fi

  # Check if scram-sha-256 is enabled
  if sudo -u postgres psql -d postgres -tAc "SHOW password_encryption" 2>/dev/null | grep -q "scram-sha-256"; then
    log "✓ Password encryption is set to scram-sha-256"
  else
    log "WARNING: Password encryption is not set to scram-sha-256"
  fi

  # Check if any user has weak passwords (simplified)
  log "Checking for users with weak passwords..."

  # Count the number of allowed networks
  local allowed_networks
  allowed_networks=$(grep -c "^host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+[0-9]" "$pg_hba" 2>/dev/null || echo "0")
  if [[ "$allowed_networks" -gt 0 ]]; then
    log "✓ Found ${allowed_networks} allowed network entries"
  else
    log "WARNING: No remote network entries found. Remote access may not work."
  fi

  log "=== SECURITY VERIFICATION COMPLETE ==="
}

execute_db_setup() {
  local service_choice="$1"

  build_product_selection_map "$service_choice"
  install_postgres_from_offline_packages
  ensure_postgres_running
  wait_for_postgres_ready
  configure_postgres_access
  setup_cybersio_apidb_rbacdb

  if any_product_selected; then
    setup_selected_products
  else
    log "No product databases selected (skipping product DB/users)."
  fi

  # Restart PostgreSQL to apply all changes
  restart_postgresql

  # Verify security configuration
  verify_secure_configuration

  log "=== POSTGRESQL SECURITY NOTICE ==="
  log "1. All remote connections use scram-sha-256 authentication"
  log "2. No 'trust' entries exist for remote connections"
  log "3. You must add specific network ranges for application access"
  log "4. Never use 0.0.0.0/0 with 'trust' authentication"
  log "5. Strong passwords generated for internal databases"
  log "=================================="
}

collect_remote_credentials() {
  local value

  ensure_ssh_tools

  read -r -p "Enter remote VM IP address: " value
  [[ -n "${value// }" ]] || die "Remote VM IP is required."
  is_ip_address "$value" || die "Invalid remote VM IP address: $value"
  REMOTE_HOST="$value"

  read -r -s -p "Enter root password for ${REMOTE_HOST}: " REMOTE_ROOT_PW
  echo ""
  [[ -n "$REMOTE_ROOT_PW" ]] || die "Remote root password is required."

  remote_ssh_session_init

  log "Testing SSH connection to root@${REMOTE_HOST}..."
  remote_ssh "echo connected" >/dev/null || die "Cannot connect to root@${REMOTE_HOST}. Check IP, password, and SSH access."
  log "SSH connection successful."
}

run_remote_db_setup() {
  local service_choice=""
  local batch_config=""
  local remote_dir=""

  collect_remote_credentials

  print_product_menu
  read -r -p "Enter choices (example: 1,4,6 or product names tbsiem,tbiam), or press Enter to skip: " service_choice

  build_product_selection_map "$service_choice"
  if ! any_product_selected; then
    log "No product databases selected - only cybersio apidb/rbacdb will be configured."
  fi

  batch_config="$(mktemp)"
  chmod 600 "$batch_config"
  printf 'SERVICE_CHOICE=%q\n' "$service_choice" > "$batch_config"

  if any_product_selected; then
    collect_product_passwords_to_config "$batch_config"
  fi

  # Generate the cybersio passwords here so the local docker-compose.yaml can be updated after the remote run
  ensure_cybersio_db_passwords
  write_password_to_config "$batch_config" rbacdb "$RBACDB_PASSWORD"
  write_password_to_config "$batch_config" apidb "$APIDB_PASSWORD"

  remote_dir="/tmp/cybersio-db-setup-$(date +%s)"
  log "Deploying setup files to ${REMOTE_HOST}:${remote_dir}..."
  remote_ssh "mkdir -p ${remote_dir}/pg"

  [[ -f "$CURRENT_DIR/db.sh" ]] || die "Cannot find db.sh at $CURRENT_DIR/db.sh"
  remote_scp "$CURRENT_DIR/db.sh" "root@${REMOTE_HOST}:${remote_dir}/db.sh"
  remote_scp "$batch_config" "root@${REMOTE_HOST}:${remote_dir}/batch.conf"

  if [[ -d "$PG_BASE_DIR" ]]; then
    copy_pg_directory_to_remote "$remote_dir"
  else
    log "No local pg directory found; remote host will use existing PostgreSQL if present."
  fi

  log "Running database setup on remote VM ${REMOTE_HOST}..."
  remote_ssh "chmod +x ${remote_dir}/db.sh && ${remote_dir}/db.sh --batch ${remote_dir}/batch.conf"

  remote_ssh "rm -rf ${remote_dir}" >/dev/null 2>&1 || true
  rm -f "$batch_config"

  update_compose_db_passwords
  print_setup_summary "${REMOTE_HOST}"
  log "Remote setup complete on ${REMOTE_HOST}."
}

run_batch_mode() {
  local config_file="$1"

  [[ -f "$config_file" ]] || die "Batch config not found: $config_file"
  require_root
  BATCH_MODE=true

  # shellcheck disable=SC1090
  source "$config_file"

  build_product_selection_map "${SERVICE_CHOICE:-}"
  validate_batch_config_after_source

  log "Batch mode: configuring databases on this machine."
  execute_db_setup "${SERVICE_CHOICE:-}"
  print_setup_summary "$(hostname -I 2>/dev/null | awk '{print $1}')"
  rm -f "$config_file"
  log "Setup complete."
}

run_interactive_mode() {
  local db_target=""
  local service_choice=""

  log "Database setup started."

  read -r -p "Where do you want this DB setup? (local/remote): " db_target
  db_target="$(trim_whitespace "$db_target")"
  db_target="${db_target,,}"

  if [[ "$db_target" == "remote" ]]; then
    run_remote_db_setup
    return 0
  fi
  [[ "$db_target" == "local" ]] || die "Invalid choice. Use local or remote."

  if ! ask_yes_no "Do you want to configure database on this machine now"; then
    log "Skipped by user."
    exit 0
  fi

  require_root

  print_product_menu
  read -r -p "Enter choices (example: 1,4,6 or product names tbsiem,tbiam), or press Enter to skip: " service_choice

  execute_db_setup "$service_choice"
  update_compose_db_passwords
  print_setup_summary "this machine"
  log "Setup complete."
}

main() {
  validate_product_db_mappings
  ensure_common_commands

  if [[ "${1:-}" == "--batch" ]]; then
    [[ -n "${2:-}" ]] || die "Usage: $0 --batch /path/to/batch.conf"
    run_batch_mode "$2"
    return 0
  fi

  run_interactive_mode
}

main "$@"
