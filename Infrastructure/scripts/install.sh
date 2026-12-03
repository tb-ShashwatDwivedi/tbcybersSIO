#!/usr/bin/env bash
set -Eeuo pipefail

# Pinpoint which line dies if anything fails under `set -e`
trap 'echo "[install.sh] ERROR at line $LINENO (exit $?)" >&2' ERR

CURRENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DOCKER_COMPOSE_FILE="$CURRENT_DIR/docker-compose.yaml"
MICROFRONTENDS_FILE="$CURRENT_DIR/Infra/root-config/microfrontends.json"
IMAGE_DIR="$CURRENT_DIR/images"
DOCKER_DEP_DIR_22="$CURRENT_DIR/docker-offline-dep-22"
DOCKER_DEP_DIR_24="$CURRENT_DIR/docker-offline-dep-24"

# Configuration type
USE_IPS=false

# Hostname defaults (for hostname mode)
declare -A DEFAULT_HOSTNAMES=(
        [cybersio]="cybersio.tech-bridge.biz"
        [tbrbac1]="tbrbac1.tech-bridge.biz"
        [tbrbac2]="tbrbac2.tech-bridge.biz"
        [tbsiem1]="tbsiem1.tech-bridge.biz"
        [tbsiem2]="tbsiem2.tech-bridge.biz"
        [tbpam1]="tbpam1.tech-bridge.biz"
        [tbpam2]="tbpam2.tech-bridge.biz"
        [tbsyslog1]="tbsyslog1.tech-bridge.biz"
        [tbsyslog2]="tbsyslog2.tech-bridge.biz"
        [tbiamcybersio1]="tbiamcybersio1.tech-bridge.biz"
        [tbiamcybersio2]="tbiamcybersio2.tech-bridge.biz"
        [tbueba1]="tbueba1.tech-bridge.biz"
        [tbueba2]="tbueba2.tech-bridge.biz"
        [tbpatch1]="tbpatch1.tech-bridge.biz"
        [tbpatch2]="tbpatch2.tech-bridge.biz"
        [tbva1]="tbva1.tech-bridge.biz"
        [tbva2]="tbva2.tech-bridge.biz"
        [tbnac1]="tbnac1.tech-bridge.biz"
        [tbnac2]="tbnac2.tech-bridge.biz"
        [tbchatbot1]="tbchatbot1.tech-bridge.biz"
        [tbchatbot2]="tbchatbot2.tech-bridge.biz"
        [tbsoar1]="tbsoar1.tech-bridge.biz"
        [tbsoar2]="tbsoar2.tech-bridge.biz"
        [tbconnector1]="tbconnector1.tech-bridge.biz"
        [tbconnector2]="tbconnector2.tech-bridge.biz"
        [iamcore]="tbiamcore.tech-bridge.biz"
        [tbsyslogforwarder]="tbsyslogforwarder.tech-bridge.biz"
)

# IP defaults (for IP mode)
declare -A DEFAULT_IPS=(
        [cybersio]=""
        [tbrbac1]=""
        [tbrbac2]=""
        [tbsiem1]=""
        [tbsiem2]=""
        [tbpam1]=""
        [tbpam2]=""
        [tbsyslog1]=""
        [tbsyslog2]=""
        [tbiamcybersio1]=""
        [tbiamcybersio2]=""
        [tbueba1]=""
        [tbueba2]=""
        [tbpatch1]=""
        [tbpatch2]=""
        [tbva1]=""
        [tbva2]=""
        [tbnac1]=""
        [tbnac2]=""
        [tbchatbot1]=""
        [tbchatbot2]=""
        [tbsoar1]=""
        [tbsoar2]=""
        [tbconnector1]=""
        [tbconnector2]=""
        [iamcore]=""
        [tbsyslogforwarder]=""
)

declare -A HOSTNAMES=()
declare -A IPS=()

# Default configuration values
DEFAULT_DB_NAME="rbacdb"
DEFAULT_DB_USER="rbacdb"
DEFAULT_DB_PASSWORD="1234"
DEFAULT_DB_PORT="5432"
DEFAULT_DB_DIALECT="postgres"
DEFAULT_JWT_SECRET="supersecretkey"

DEFAULT_API_DB_USER="apidb"
DEFAULT_API_DB_PASSWORD="1234"
DEFAULT_API_DB_NAME="apidb"
DEFAULT_API_DB_PORT="5432"

# auth-v2 listens on this port (network_mode: host - keep in sync with docker-compose.yaml)
AUTH_V2_PORT="9011"

# Configuration variables
RBAC_DB_NAME=""
RBAC_DB_USER=""
RBAC_DB_PASSWORD=""
RBAC_DB_PORT=""
RBAC_DB_DIALECT=""
RBAC_JWT_SECRET=""

API_DB_USER=""
API_DB_PASSWORD=""
API_DB_NAME=""
API_DB_PORT=""

IAM_BASE_URL=""

# IAM Realms Configuration variables
declare -a IAM_REALMS=()
declare -A IAM_REALM_LABELS=()
declare -A IAM_REALM_CLIENTS=()

# Default IAM realm configurations
DEFAULT_IAM_REALMS=("master" "hr")

# Service URLs arrays for ALL services
declare -a RBAC_SERVICE_URLS=()
declare -a SIEM_SERVICE_URLS=()
declare -a PAM_SERVICE_URLS=()
declare -a SYSLOG_SERVICE_URLS=()
declare -a IAM_SERVICE_URLS=()
declare -a UEBA_SERVICE_URLS=()
declare -a PATCH_SERVICE_URLS=()
declare -a VA_SERVICE_URLS=()
declare -a NAC_SERVICE_URLS=()
declare -a CHATBOT_SERVICE_URLS=()
declare -a SOAR_SERVICE_URLS=()
declare -a CONNECTOR_SERVICE_URLS=()
declare -a AISOC_SERVICE_URLS=()
declare -a LOG_FORWARDING_SERVICE_URLS=()
declare -a AUTH_V2_SERVICE_URLS=()
declare -a HOUSEKEEPING_SERVICE_URLS=()

# dist-api-gateway feature flags (1 = enabled, 0 = disabled).
# Defaults match the shipped docker-compose.yaml.
SIEM_DASHBOARD="1"
SIEM_SYSLOG="0"
CHATBOT="1"

# SMTP Configuration
SMTP_SERVICE=""
SMTP_SERVICE_PORT=""
SMTP_SENDER_NAME=""
SMTP_PASSWORD=""
SMTP_SENDER_EMAIL=""
ALERT_RECIPIENT_EMAIL=""
LICENSE_EMAIL=""

# ITSM Configuration
ITSM_BASE_URL=""
ITSM_USERNAME=""
ITSM_PASSWORD=""
ITSM_ORG_ID=""
ITSM_SERVICE_ID=""
ITSM_SERVICESUBCATEGORY_ID=""
ITSM_FUNCTIONALCI_ID=""
ITSM_SERVICE_FAMILY_ID=""

# Notification Engine Configuration
NOTIFICATION_ENGINE_BASE_URL=""

# SIEM Indexer Configuration
SIEM_INDEXER_URL=""
SIEM_INDEXER_USERNAME=""
SIEM_INDEXER_PASSWORD=""

DB_HOST_ARRAY=""

# auth-v2 DB hosts - comma-separated, e.g. 10.0.0.5,10.0.0.6
# (auth-v2 reads PGHOST as a plain comma-separated string, NOT a JSON array -
#  unlike dist-api-gateway, whose PGHOST stays ["10.0.0.5","10.0.0.6"])
AUTH_DB_HOSTS=""

# HA / CORS: CyberSIO is a 2-node HA product. Node 1 is the "cybersio" host
# collected above; node 2 is its HA peer. Both nodes' frontend (9000) and
# gateway (9007) URLs must be in ALLOWED_ORIGINS, or the browser is blocked
# as soon as it is served from the other node.
CYBERSIO_PEER_HOST=""
declare -a EXTRA_ALLOWED_ORIGINS=()
ALLOWED_ORIGINS_LOCAL="http://localhost:*,http://localhost:3000,http://localhost:9007,http://localhost:9000"
AISOC_ALLOWED_ORIGINS_LOCAL="http://localhost:*,http://localhost:3000,http://localhost:9010"

# LDAP Configuration variables
declare -a LDAP_CONFIGS=()
LDAP_TIMEOUT=""
LDAP_SSL_VALIDATE=""
LDAP_USE_GROUP_ROLE_MAPPING=""
LDAP_DEFAULT_ROLE=""
LDAP_ROLE_MAPPING=""
LDAP_ROLE_PRIORITY=""
LDAP_SYNC_CRON=""

# AI-SOC Configuration variables
OPENSEARCH_URL=""
OPENSEARCH_USERNAME=""
OPENSEARCH_PASSWORD=""
ACTIVITY_INDEX_NAME=""
BASELINE_INDEX_NAME=""
ANOMALIES_INDEX_NAME=""
INCIDENTS_INDEX_NAME=""
PROCESS_FREQUENCY_INDEX_NAME=""
DETECTORS_INDEX_NAME=""
FIRSTSEEN_INDEX_NAME=""
ENTITY_RISK_INDEX_NAME=""
RARITY_INDEX_NAME=""
FEATURES_INDEX_NAME=""
RISK_INDEX_NAME=""
HOST_BASELINE_INDEX_NAME=""
RARITY_ANALYTICS_INDEX_NAME=""
PROCESS_BASELINE_INDEX_NAME=""
IP_BASELINE_INDEX_NAME=""
DETECTOR_CATALOG_INDEX_NAME=""
CORRELATIONS_INDEX_NAME=""
LOGIN_ATTEMPTS_INDEX_NAME=""

# Helper function to safely get IP value
get_ip_value() {
        local key="$1"
        if [[ -n "${IPS[$key]:-}" ]]; then
                echo "${IPS[$key]}"
        else
                echo ""
        fi
}

check_root_user() {
        if [[ "$EUID" -ne 0 ]]; then
                echo "Error: Run this script as root."
                exit 1
        fi
}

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

ask_with_default() {
        local prompt="$1"
        local default_value="$2"
        local input

        read -r -p "$prompt [$default_value]: " input
        echo "${input:-$default_value}"
}

# Prompt with no default - Enter leaves the value empty
ask_optional() {
        local prompt="$1"
        local input

        read -r -p "$prompt (press Enter to leave empty): " input
        echo "$input"
}

# Prompt for a secret without echoing it - Enter leaves the value empty
ask_secret() {
        local prompt="$1"
        local input

        read -r -s -p "$prompt (press Enter to leave empty): " input
        echo "" >&2
        echo "$input"
}

# Set "- VAR=value" in docker-compose.yaml, escaping sed replacement specials (\, |, &)
set_compose_env() {
        local var="$1"
        local value
        value=$(printf '%s' "$2" | sed -e 's/[\\|&]/\\&/g')
        sed -i "s|\(- \)${var}=.*|\1${var}=${value}|g" "$DOCKER_COMPOSE_FILE"
}

# Set "- VAR=value" inside ONE service block of docker-compose.yaml only.
# Needed where two services share a variable name but must get different values
# (e.g. PGHOST in dist-api-gateway vs auth-v2). The block runs from the
# "  <service>:" line to the next service / top-level key.
# Returns 1 (without touching the file) if the service or variable is missing.
set_service_env() {
        local service="$1"
        local var="$2"
        local value
        value=$(printf '%s' "$3" | sed -e 's/[\\|&]/\\&/g')

        if ! awk -v svc="  ${service}:" -v key="$var" '
                { sub(/\r$/, "") }
                $0 == svc { inside = 1; next }
                inside && (/^  [^ #[:space:]]/ || /^[^ #[:space:]]/) { inside = 0 }
                inside && $0 ~ ("^[[:space:]]*- " key "=") { found = 1 }
                END { exit found ? 0 : 1 }
        ' "$DOCKER_COMPOSE_FILE"; then
                return 1
        fi

        # Block ends at the next service / top-level key; whitespace-only lines
        # (including a lone \r from CRLF files) never end a block.
        sed -i "/^  ${service}:[[:space:]]*\$/,/^  [^ #[:space:]]\|^[^ #[:space:]]/ s|^\([[:space:]]*- ${var}=\).*|\1${value}|" "$DOCKER_COMPOSE_FILE"
}

# =========================================================
# DOCKER INSTALL (OFFLINE) - FIXED VERSION
# =========================================================
install_docker_packages() {
    local dep_dir="$1"

    # Only install these packages
    local packages=(
        "containerd.io"
        "docker-ce-cli"
        "docker-ce"
        "docker-buildx-plugin"
        "docker-compose-plugin"
    )

    local package
    local package_dir
    local deb_file

    for package in "${packages[@]}"; do
        package_dir="$dep_dir/$package"

        if [[ ! -d "$package_dir" ]]; then
            echo "Error: Missing package directory: $package_dir"
            exit 1
        fi

        deb_file=$(find "$package_dir" -maxdepth 1 -type f -name "${package}_*.deb" | sort -V | tail -n1)

        if [[ -z "$deb_file" ]]; then
            echo "Error: ${package} package not found in $package_dir"
            exit 1
        fi

        echo "Installing $(basename "$deb_file")"

        # Try dpkg; on failure, fix deps and retry once
        if ! dpkg -i "$deb_file"; then
            echo "WARN: dpkg reported an error for $(basename "$deb_file"), attempting dependency fix..."
            apt-get install -f -y || true
            if ! dpkg -i "$deb_file"; then
                echo "ERROR: Failed to install $(basename "$deb_file")"
                exit 1
            fi
        fi
    done
}

install_docker_if_requested() {
    if ask_yes_no "Do you want to install Docker from offline packages"; then
        if [[ -f /etc/os-release ]]; then
            # shellcheck disable=SC1091
            . /etc/os-release
            if [[ "$ID" == "ubuntu" && "$VERSION_ID" == "22.04" ]]; then
                echo -e "\n\
╔════════════════════════════════════════════════════════════╗\n\
║                 TB SIEM Platform Installer                 ║\n\
╠════════════════════════════════════════════════════════════╣\n\
║  This installer is officially supported only on            ║\n\
║  Ubuntu 24.04 LTS.                                         ║\n\
║                                                            ║\n\
║  Ubuntu 22.04 LTS and other Ubuntu versions are not        ║\n\
║  part of the Certified Deployment Environment.             ║\n\
║                                                            ║\n\
║  Please use a clean Ubuntu 24.04 LTS system to             ║\n\
║  continue the Installation.                                ║\n\
╚════════════════════════════════════════════════════════════╝\n"
                exit 1
            elif [[ "$ID" == "ubuntu" && "$VERSION_ID" == "24.04" ]]; then
                install_docker_packages "$DOCKER_DEP_DIR_24"

                # --- FIX: Properly handle systemd socket and service ---
                echo ""
                echo "Configuring Docker service..."

                # Temporarily disable errexit: systemctl returns non-zero when
                # a unit is already enabled/active (e.g. on re-install), which
                # would otherwise kill the script under `set -e`.
                set +e

                # Stop any existing Docker services
                systemctl stop docker docker.socket 2>/dev/null

                # Remove stale socket file
                rm -f /var/run/docker.sock

                # Reload systemd to pick up new unit files
                systemctl daemon-reload 2>/dev/null

                # Enable and start Docker socket first
                systemctl enable docker.socket 2>/dev/null
                systemctl start docker.socket 2>/dev/null

                # Wait a moment for socket to initialize
                sleep 2

                # Now start Docker service
                systemctl enable docker 2>/dev/null
                systemctl start docker 2>/dev/null

                # Re-enable errexit for the real verification step
                set -e

                # Verify Docker is running
                if systemctl is-active --quiet docker; then
                    echo "✓ Docker service started successfully"
                else
                    echo "⚠ Warning: Docker service failed to start. Attempting to fix..."
                    # Try to restart with dependency fix
                    systemctl restart docker.socket 2>/dev/null || true
                    sleep 2
                    systemctl restart docker 2>/dev/null || true

                    # Check again
                    if systemctl is-active --quiet docker; then
                        echo "✓ Docker service started successfully after retry"
                    else
                        echo ""
                        echo "ERROR: Docker service still failed to start"
                        echo "Please check the logs:"
                        echo "  journalctl -u docker.socket -u docker"
                        echo ""
                        echo "You can try to fix manually with:"
                        echo "  systemctl daemon-reload"
                        echo "  rm -f /var/run/docker.sock"
                        echo "  systemctl start docker.socket"
                        echo "  systemctl start docker"
                        exit 1
                    fi
                fi

                # Show Docker status
                echo ""
                systemctl status docker --no-pager 2>/dev/null | head -10 || true
                echo ""
            else
                echo -e "\n\
╔════════════════════════════════════════════════════════════╗\n\
║                 TB SIEM Platform Installer                 ║\n\
╠════════════════════════════════════════════════════════════╣\n\
║  This installer is officially supported only on            ║\n\
║  Ubuntu 24.04 LTS.                                         ║\n\
║                                                            ║\n\
║  Other Ubuntu versions are not part of the                 ║\n\
║  Certified Deployment Environment.                         ║\n\
║                                                            ║\n\
║  Please use a clean Ubuntu 24.04 LTS system to             ║\n\
║  continue the Installation.                                ║\n\
╚════════════════════════════════════════════════════════════╝\n"
                exit 1
            fi
        else
            echo "Error: /etc/os-release not found."
            exit 1
        fi
    fi
}

load_images_from_directory() {
        local image_file
        local extract_dir
        local extracted_tar

        echo "Loading images from: $IMAGE_DIR"
        if [[ -d "$IMAGE_DIR" ]]; then
                for image_file in "$IMAGE_DIR"/*.tar "$IMAGE_DIR"/*.tar.gz; do
                        [[ -e "$image_file" ]] || continue
                        if [[ "$image_file" == *.tar.gz ]]; then
                                extract_dir="$(mktemp -d)"
                                tar -xzf "$image_file" -C "$extract_dir"
                                for extracted_tar in "$extract_dir"/*.tar; do
                                        [[ -e "$extracted_tar" ]] || continue
                                        docker load -i "$extracted_tar"
                                done
                                rm -rf "$extract_dir"
                        else
                                docker load -i "$image_file"
                        fi
                done
        fi
}

# -------------------------------
# IP Validation Function
# -------------------------------
validate_ip() {
        local ip="$1"
        if [[ "$ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
                IFS='.' read -r -a octets <<< "$ip"
                for octet in "${octets[@]}"; do
                        if [[ "$octet" -lt 0 ]] || [[ "$octet" -gt 255 ]]; then
                                return 1
                        fi
                done
                return 0
        else
                return 1
        fi
}

get_ip_input() {
        local prompt="$1"
        local default_value="$2"
        local ip=""
        local valid_ip=false

        while [[ "$valid_ip" == false ]]; do
                if [[ -n "$default_value" ]]; then
                        read -r -p "$prompt [$default_value]: " ip
                        ip="${ip:-$default_value}"
                else
                        read -r -p "$prompt (press Enter to skip): " ip
                fi

                ip=$(echo "$ip" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//')

                if [[ -z "$ip" ]]; then
                        echo ""
                        return 0
                fi

                if validate_ip "$ip"; then
                        echo "$ip"
                        return 0
                else
                        echo "Error: Invalid IP format. Please enter a valid IP address (e.g., 192.168.1.10). Press Enter to skip."
                fi
        done
}

# -------------------------------
# Ask user for configuration type
# -------------------------------
ask_configuration_type() {
        echo ""
        echo "=================================================="
        echo "          CONFIGURATION TYPE SELECTION"
        echo "=================================================="
        echo ""
        echo "Select the type of configuration you want to use:"
        echo "  1) Hostnames (e.g., cybersio.tech-bridge.biz)"
        echo "  2) IP Addresses (e.g., 192.168.1.10)"
        echo ""
        read -r -p "Enter your choice (1 or 2): " config_type

        case "$config_type" in
                1)
                        echo ""
                        echo "Using HOSTNAME configuration"
                        USE_IPS=false
                        ;;
                2)
                        echo ""
                        echo "Using IP ADDRESS configuration"
                        USE_IPS=true
                        ;;
                *)
                        echo "Invalid choice. Defaulting to HOSTNAME configuration."
                        USE_IPS=false
                        ;;
        esac

        echo ""
}

collect_hostnames() {
        local input_host
        local host_keys=(
                "cybersio:CyberSIO"
                "tbrbac1:TB-RBAC1"
                "tbrbac2:TB-RBAC2"
                "tbsiem1:TB-SIEM1"
                "tbsiem2:TB-SIEM2"
                "tbpam1:TB-PAM1"
                "tbpam2:TB-PAM2"
                "tbsyslog1:TB-SYSLOG1"
                "tbsyslog2:TB-SYSLOG2"
                "tbiamcybersio1:TB-IAM1"
                "tbiamcybersio2:TB-IAM2"
                "tbueba1:TB-UEBA1"
                "tbueba2:TB-UEBA2"
                "tbpatch1:TB-PATCH1"
                "tbpatch2:TB-PATCH2"
                "tbva1:TB-VA1"
                "tbva2:TB-VA2"
                "tbnac1:TB-NAC1"
                "tbnac2:TB-NAC2"
                "tbchatbot1:TB-CHATBOT1"
                "tbchatbot2:TB-CHATBOT2"
                "tbsoar1:TB-SOAR1"
                "tbsoar2:TB-SOAR2"
                "tbconnector1:TB-CONNECTOR1"
                "tbconnector2:TB-CONNECTOR2"
                "iamcore:IAM-CORE"
                "tbsyslogforwarder:TB-SYSLOG-FORWARDER"
        )

        echo ""
        echo "=================================================="
        echo "          HOSTNAME CONFIGURATION"
        echo "=================================================="
        echo ""

        # Nothing is pre-filled from our own hostnames - only what is entered here is used.
        # CyberSIO is required; every other service can be skipped.
        HOSTNAMES=()
        for entry in "${host_keys[@]}"; do
                key="${entry%%:*}"
                display_name="${entry##*:}"

                echo "--- ${display_name} ---"
                while true; do
                        if [[ "$key" == "cybersio" ]]; then
                                read -r -p "Enter ${display_name} hostname (required): " input_host
                        else
                                read -r -p "Enter ${display_name} hostname (press Enter to skip): " input_host
                        fi
                        input_host=$(echo "$input_host" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//')
                        if [[ -n "$input_host" || "$key" != "cybersio" ]]; then
                                break
                        fi
                        echo "Error: ${display_name} hostname is required."
                done
                if [[ -n "$input_host" ]]; then
                        HOSTNAMES["$key"]="$input_host"
                fi
                echo ""
        done

        # Display collected information
        echo ""
        echo "=================================================="
        echo "          COLLECTED HOSTNAMES"
        echo "=================================================="
        for key in "${!HOSTNAMES[@]}"; do
                printf "%-20s -> %-30s\n" "$key" "${HOSTNAMES[$key]}"
        done
        echo ""
}

collect_ips() {
        local input_ip
        local ip_keys=(
                "cybersio:CyberSIO"
                "tbrbac1:TB-RBAC1"
                "tbrbac2:TB-RBAC2"
                "tbsiem1:TB-SIEM1"
                "tbsiem2:TB-SIEM2"
                "tbpam1:TB-PAM1"
                "tbpam2:TB-PAM2"
                "tbsyslog1:TB-SYSLOG1"
                "tbsyslog2:TB-SYSLOG2"
                "tbiamcybersio1:TB-IAM1"
                "tbiamcybersio2:TB-IAM2"
                "tbueba1:TB-UEBA1"
                "tbueba2:TB-UEBA2"
                "tbpatch1:TB-PATCH1"
                "tbpatch2:TB-PATCH2"
                "tbva1:TB-VA1"
                "tbva2:TB-VA2"
                "tbnac1:TB-NAC1"
                "tbnac2:TB-NAC2"
                "tbchatbot1:TB-CHATBOT1"
                "tbchatbot2:TB-CHATBOT2"
                "tbsoar1:TB-SOAR1"
                "tbsoar2:TB-SOAR2"
                "tbconnector1:TB-CONNECTOR1"
                "tbconnector2:TB-CONNECTOR2"
                "iamcore:IAM-CORE"
                "tbsyslogforwarder:TB-SYSLOG-FORWARDER"
        )

        echo ""
        echo "=================================================="
        echo "          IP ADDRESS CONFIGURATION"
        echo "=================================================="
        echo ""
        echo "Note: Press Enter without typing anything to skip entering an IP."
        echo ""

        for entry in "${ip_keys[@]}"; do
                key="${entry%%:*}"
                display_name="${entry##*:}"

                echo "--- ${display_name} ---"
                input_ip=$(get_ip_input "Enter ${display_name} IP address" "${DEFAULT_IPS[$key]:-}")
                # CyberSIO is required - the platform URLs and certificate are built from it
                while [[ "$key" == "cybersio" && -z "$input_ip" ]]; do
                        echo "Error: ${display_name} IP address is required."
                        input_ip=$(get_ip_input "Enter ${display_name} IP address" "")
                done

                if [[ -n "$input_ip" ]]; then
                        IPS["$key"]="$input_ip"
                        echo "✓ IP set to: $input_ip"
                else
                        echo "ℹ Skipped: No IP provided for ${display_name}"
                fi
                echo ""
        done

        echo ""
        echo "=================================================="
        echo "          COLLECTED IP ADDRESSES"
        echo "=================================================="
        if [[ ${#IPS[@]} -eq 0 ]]; then
                echo "No IP addresses were provided."
        else
                for key in "${!IPS[@]}"; do
                        printf "%-20s -> %-15s\n" "$key" "${IPS[$key]}"
                done
        fi
        echo ""
}

update_etc_hosts() {
        if [[ "$USE_IPS" == true ]]; then
                echo "Skipping /etc/hosts update (IP mode)"
                return 0
        fi

        local key
        local hostname
        local hosts_backup="/etc/hosts.backup.$(date +%Y%m%d%H%M%S)"
        local need_update=false

        echo ""
        echo "=================================================="
        echo "          UPDATING /etc/hosts"
        echo "=================================================="

        # Check if we need to update
        for key in "${!HOSTNAMES[@]}"; do
                hostname="${HOSTNAMES[$key]}"
                if ! grep -q "$hostname" /etc/hosts; then
                        need_update=true
                        break
                fi
        done

        if [[ "$need_update" == "false" ]]; then
                echo "All hostname entries already exist in /etc/hosts."
                if ! ask_yes_no "Do you want to force update /etc/hosts anyway"; then
                        return 0
                fi
        fi

        # Create backup
        cp /etc/hosts "$hosts_backup"
        echo "Backup created: $hosts_backup"

        # Remove old entries for our hostnames (to avoid duplicates)
        for key in "${!HOSTNAMES[@]}"; do
                hostname="${HOSTNAMES[$key]}"
                if grep -q "$hostname" /etc/hosts; then
                        sed -i "/$hostname/d" /etc/hosts
                fi
        done

        echo "Please enter IP addresses for the hostnames:"
        for key in "${!HOSTNAMES[@]}"; do
                hostname="${HOSTNAMES[$key]}"
                read -r -p "Enter IP for $hostname: " ip
                if [[ -n "$ip" ]]; then
                        printf "%s\t%s\n" "$ip" "$hostname" >> /etc/hosts
                        echo "Added: $ip -> $hostname"
                fi
        done

        echo "/etc/hosts updated successfully."
}

collect_db_hosts() {
        local db_count
        local db_ip
        local db_array=""

        echo ""
        echo "=================================================="
        echo "          DATABASE CONFIGURATION"
        echo "=================================================="

        read -r -p "How many PostgreSQL DB IPs are there: " db_count

        if ! [[ "$db_count" =~ ^[0-9]+$ ]] || [[ "$db_count" -lt 1 ]]; then
                echo "Error: DB count must be >= 1"
                exit 1
        fi

        for ((i=1; i<=db_count; i++)); do
                if [[ "$USE_IPS" == true ]]; then
                        db_ip=$(get_ip_input "PostgreSQL DB IP #$i" "")
                else
                        read -r -p "PostgreSQL DB IP #$i: " db_ip
                fi
                if [[ -n "$db_ip" ]]; then
                        if [[ $i -eq 1 ]]; then
                                db_array="\"$db_ip\""
                        else
                                db_array="$db_array,\"$db_ip\""
                        fi
                fi
        done

        DB_HOST_ARRAY="[$db_array]"
}

configure_rbac_backend() {
        echo ""
        echo "=================================================="
        echo "          RBAC BACKEND CONFIGURATION"
        echo "=================================================="

        if ask_yes_no "Do you want to configure RBAC Backend settings"; then
                RBAC_DB_NAME=$(ask_with_default "Database name" "$DEFAULT_DB_NAME")
                RBAC_DB_USER=$(ask_with_default "Database user" "$DEFAULT_DB_USER")
                RBAC_DB_PASSWORD=$(ask_with_default "Database password" "$DEFAULT_DB_PASSWORD")
                RBAC_DB_PORT=$(ask_with_default "Database port" "$DEFAULT_DB_PORT")
                RBAC_DB_DIALECT=$(ask_with_default "Database dialect" "$DEFAULT_DB_DIALECT")
                RBAC_JWT_SECRET=$(ask_with_default "JWT Secret" "$DEFAULT_JWT_SECRET")
        else
                RBAC_DB_NAME="$DEFAULT_DB_NAME"
                RBAC_DB_USER="$DEFAULT_DB_USER"
                RBAC_DB_PASSWORD="$DEFAULT_DB_PASSWORD"
                RBAC_DB_PORT="$DEFAULT_DB_PORT"
                RBAC_DB_DIALECT="$DEFAULT_DB_DIALECT"
                RBAC_JWT_SECRET="$DEFAULT_JWT_SECRET"
        fi
}

configure_api_gateway_db() {
        echo ""
        echo "=================================================="
        echo "          API GATEWAY DATABASE CONFIGURATION"
        echo "=================================================="
        echo "NOTE: user/password/name/port are also applied to auth-v2."
        echo "      auth-v2 DB hosts are asked separately (AUTH V2 section)."
        echo ""

        if ask_yes_no "Do you want to configure API Gateway Database settings"; then
                API_DB_USER=$(ask_with_default "Database user" "$DEFAULT_API_DB_USER")
                API_DB_PASSWORD=$(ask_with_default "Database password" "$DEFAULT_API_DB_PASSWORD")
                API_DB_NAME=$(ask_with_default "Database name" "$DEFAULT_API_DB_NAME")
                API_DB_PORT=$(ask_with_default "Database port" "$DEFAULT_API_DB_PORT")
        else
                API_DB_USER="$DEFAULT_API_DB_USER"
                API_DB_PASSWORD="$DEFAULT_API_DB_PASSWORD"
                API_DB_NAME="$DEFAULT_API_DB_NAME"
                API_DB_PORT="$DEFAULT_API_DB_PORT"
        fi
}

# Turn " 10.0.0.5 , 10.0.0.6" (or a pasted ["10.0.0.5","10.0.0.6"]) into
# 10.0.0.5,10.0.0.6 on stdout - trimmed, no quotes, no brackets.
# IP mode: every entry must be a valid IPv4 address (or "localhost").
# Hostname mode: entries must not contain spaces or quotes.
# Empty input gives "". Returns 1 (message on stderr) on an invalid entry.
build_host_csv() {
        local input="$1"
        local csv="" host
        local -a host_array=()

        IFS=',' read -ra host_array <<< "$input"
        for host in "${host_array[@]}"; do
                host=$(printf '%s' "$host" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//' -e 's/^\[//' -e 's/\]$//' -e 's/^"//' -e 's/"$//')
                [[ -z "$host" ]] && continue

                if [[ "$USE_IPS" == true && "$host" != "localhost" ]] && ! validate_ip "$host"; then
                        echo "Error: '$host' is not a valid IP address." >&2
                        return 1
                fi
                if [[ "$host" =~ [[:space:]\"\'\\] ]]; then
                        echo "Error: '$host' contains spaces, quotes or backslashes." >&2
                        return 1
                fi

                csv="${csv:+${csv},}${host}"
        done
        echo "${csv}"
}

# -------------------------------
# AUTH V2 Configuration
#   1) AUTH DB hosts  -> auth-v2 PGHOST (comma-separated: host1,host2)
#   2) Service URL    -> dist-api-gateway TBAUTH_SERVICE_URL (JSON array)
# -------------------------------
configure_auth_v2() {
        echo ""
        echo "=================================================="
        echo "          AUTH V2 CONFIGURATION"
        echo "=================================================="
        echo "auth-v2 uses the API Gateway DB user/password/name/port."
        echo ""

        # --- 1) AUTH DB hosts (array) ---------------------------------------
        # Suggest the gateway DB hosts collected earlier, as a comma list.
        local default_hosts=""
        if [[ -n "$DB_HOST_ARRAY" && "$DB_HOST_ARRAY" != "[]" ]]; then
                default_hosts=$(printf '%s' "$DB_HOST_ARRAY" | sed -e 's/^\[//' -e 's/\]$//' -e 's/"//g')
        fi

        local input csv
        echo "AUTH V2 PostgreSQL DB hosts (comma-separated - one or more):"
        if [[ "$USE_IPS" == true ]]; then
                echo "Example: 192.168.1.20,192.168.1.21"
        else
                echo "Example: db1.example.local,db2.example.local"
        fi

        while true; do
                if [[ -n "$default_hosts" ]]; then
                        read -r -p "AUTH V2 DB hosts [$default_hosts]: " input
                        input="${input:-$default_hosts}"
                else
                        read -r -p "AUTH V2 DB hosts (press Enter to leave unchanged): " input
                fi

                if csv=$(build_host_csv "$input"); then
                        break
                fi
                echo "Please re-enter the AUTH V2 DB hosts."
        done
        AUTH_DB_HOSTS="$csv"

        # --- 2) AUTH V2 Service URL (always prompted) -----------------------
        # auth-v2 runs next to the gateway on the CyberSIO host by default.
        local cybersio_host=""
        if [[ "$USE_IPS" == true ]]; then
                cybersio_host=$(get_ip_value "cybersio")
        else
                cybersio_host="${HOSTNAMES[cybersio]:-}"
        fi

        local default_url=""
        [[ -n "$cybersio_host" ]] && default_url="https://${cybersio_host}:${AUTH_V2_PORT}"

        echo ""
        echo "AUTH V2 Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
        echo "Example: 192.168.1.10 OR https://192.168.1.10:${AUTH_V2_PORT}"
        if [[ -n "$default_url" ]]; then
                read -r -p "AUTH V2 Service URLs [$default_url] (enter '-' to leave empty): " input
                input="${input:-$default_url}"
                [[ "$input" == "-" ]] && input=""
        else
                read -r -p "AUTH V2 Service URLs (press Enter to leave empty): " input
        fi

        AUTH_V2_SERVICE_URLS=()
        local url
        local -a url_array=()
        IFS=',' read -ra url_array <<< "$input"
        for url in "${url_array[@]}"; do
                url=$(printf '%s' "$url" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//' -e 's/\"//g' -e "s/'//g" -e 's/^\[//' -e 's/\]$//')
                [[ -z "$url" ]] && continue
                if [[ ! "$url" =~ ^https?:// ]]; then
                        url="https://${url}:${AUTH_V2_PORT}"
                fi
                AUTH_V2_SERVICE_URLS+=("$url")
        done

        echo ""
        if [[ -z "$AUTH_DB_HOSTS" ]]; then
                echo "AUTH V2 DB hosts: (unchanged - no hosts provided)"
        else
                echo "AUTH V2 DB hosts: $AUTH_DB_HOSTS"
        fi
        if [[ ${#AUTH_V2_SERVICE_URLS[@]} -gt 0 ]]; then
                echo "AUTH V2 Service URLs: ${AUTH_V2_SERVICE_URLS[*]}"
        else
                echo "AUTH V2 Service URLs: (empty)"
        fi
}

# -------------------------------
# ALLOWED_ORIGINS (2-node HA)
# -------------------------------
# Primary CyberSIO host (node 1) as entered earlier
get_cybersio_primary_host() {
        if [[ "$USE_IPS" == true ]]; then
                get_ip_value "cybersio"
        else
                echo "${HOSTNAMES[cybersio]:-}"
        fi
}

configure_allowed_origins() {
        echo ""
        echo "=================================================="
        echo "          ALLOWED ORIGINS (HA) CONFIGURATION"
        echo "=================================================="
        echo "ALLOWED_ORIGINS gets the frontend (:9000) and gateway (:9007) URL"
        echo "of every CyberSIO node. Node 1 is this host; enter node 2 for HA."
        echo ""

        local primary
        primary=$(get_cybersio_primary_host)
        echo "CyberSIO node 1: ${primary}"

        CYBERSIO_PEER_HOST=""
        local input
        while true; do
                if [[ "$USE_IPS" == true ]]; then
                        input=$(get_ip_input "CyberSIO node 2 (HA peer) IP address" "")
                else
                        read -r -p "CyberSIO node 2 (HA peer) hostname (press Enter to skip): " input
                        input=$(printf '%s' "$input" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//')
                        if [[ "$input" =~ [[:space:]\"\'\\] ]]; then
                                echo "Error: hostname must not contain spaces, quotes or backslashes."
                                continue
                        fi
                fi
                if [[ -n "$input" && "$input" == "$primary" ]]; then
                        echo "Error: node 2 must differ from node 1 (${primary})."
                        continue
                fi
                break
        done
        CYBERSIO_PEER_HOST="$input"

        # VIP / load balancer / DNS alias the browser may use instead of a node address
        echo ""
        echo "Additional origins - e.g. a VIP or load balancer in front of both nodes."
        echo "Example: 192.168.1.100 OR https://cybersio.example.local:9000"
        read -r -p "Additional origins (comma-separated, press Enter to skip): " input

        EXTRA_ALLOWED_ORIGINS=()
        local origin
        local -a origin_array=()
        IFS=',' read -ra origin_array <<< "$input"
        for origin in "${origin_array[@]}"; do
                origin=$(printf '%s' "$origin" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//' -e 's/\"//g' -e "s/'//g")
                [[ -z "$origin" ]] && continue
                if [[ "$origin" =~ [[:space:]\\] ]]; then
                        echo "Warning: skipping invalid origin '$origin'"
                        continue
                fi
                EXTRA_ALLOWED_ORIGINS+=("${origin%/}")
        done

        echo ""
        echo "dist-api-gateway / tb-rbac-backend ALLOWED_ORIGINS:"
        echo "  $(build_allowed_origins "$ALLOWED_ORIGINS_LOCAL" 9000 9007)"
        echo "ai-soc ALLOWED_ORIGINS:"
        echo "  $(build_allowed_origins "$AISOC_ALLOWED_ORIGINS_LOCAL" 9010)"
}

# build_allowed_origins "<local csv>" <port> [<port>...]
# -> local origins, then https://<node>:<port> for node 1 and node 2, then the
#    extra origins (bare host -> one entry per port; full URL -> as entered).
#    Comma-separated, de-duplicated, order kept.
build_allowed_origins() {
        local local_csv="$1"
        shift
        local -a ports=("$@")
        local -a out=()
        local -A seen=()
        local o h p
        local -a items=()

        _add_origin() {
                [[ -z "$1" || -n "${seen[$1]:-}" ]] && return 0
                seen["$1"]=1
                out+=("$1")
        }

        IFS=',' read -ra items <<< "$local_csv"
        for o in "${items[@]}"; do _add_origin "$o"; done

        for h in "$(get_cybersio_primary_host)" "$CYBERSIO_PEER_HOST"; do
                [[ -z "$h" ]] && continue
                for p in "${ports[@]}"; do _add_origin "https://${h}:${p}"; done
        done

        for o in "${EXTRA_ALLOWED_ORIGINS[@]}"; do
                if [[ "$o" =~ ^https?:// ]]; then
                        _add_origin "$o"
                else
                        for p in "${ports[@]}"; do _add_origin "https://${o}:${p}"; done
                fi
        done

        local IFS=','
        echo "${out[*]}"
}

# Write ALLOWED_ORIGINS per service - never with a global sed, because ai-soc
# needs a different list (:9010) from the gateway and rbac backend.
write_allowed_origins() {
        local api_origins aisoc_origins svc
        api_origins=$(build_allowed_origins "$ALLOWED_ORIGINS_LOCAL" 9000 9007)
        aisoc_origins=$(build_allowed_origins "$AISOC_ALLOWED_ORIGINS_LOCAL" 9010)

        for svc in dist-api-gateway tb-rbac-backend; do
                if set_service_env "$svc" "ALLOWED_ORIGINS" "$api_origins"; then
                        echo "✓ ${svc} ALLOWED_ORIGINS updated"
                else
                        echo "⚠ Warning: ${svc} ALLOWED_ORIGINS not found in docker-compose.yaml - set it manually to: $api_origins"
                fi
        done

        if set_service_env "ai-soc" "ALLOWED_ORIGINS" "$aisoc_origins"; then
                echo "✓ ai-soc ALLOWED_ORIGINS updated"
        else
                echo "⚠ Warning: ai-soc ALLOWED_ORIGINS not found in docker-compose.yaml - set it manually to: $aisoc_origins"
        fi
}

configure_iam_base_url() {
        echo ""
        echo "=================================================="
        echo "          IAM BASE URL CONFIGURATION"
        echo "=================================================="

        # Only a site-provided IAM-CORE host is ever suggested
        local iam_host=""
        if [[ "$USE_IPS" == true ]]; then
                iam_host=$(get_ip_value "iamcore")
        else
                iam_host="${HOSTNAMES[iamcore]:-}"
        fi

        local default_url=""
        [[ -n "$iam_host" ]] && default_url="https://${iam_host}:6002"

        IAM_BASE_URL="$default_url"
        if ask_yes_no "Do you want to configure IAM Base URL"; then
                if [[ -n "$default_url" ]]; then
                        IAM_BASE_URL=$(ask_with_default "IAM Base URL" "$default_url")
                else
                        IAM_BASE_URL=$(ask_optional "IAM Base URL")
                fi
        fi

        if [[ -n "$IAM_BASE_URL" ]]; then
                echo "IAM Base URL configured: $IAM_BASE_URL"
        else
                echo "No IAM Base URL provided. It will be left empty."
        fi
}

configure_iam_realms() {
        echo ""
        echo "=================================================="
        echo "          IAM REALMS CONFIGURATION"
        echo "=================================================="

        local realm_count
        local realm_name
        local client_id
        local client_secret
        local default_label
        local cybersio_host=""

        if [[ "$USE_IPS" == true ]]; then
                cybersio_host=$(get_ip_value "cybersio")
                if [[ -z "$cybersio_host" ]]; then
                        cybersio_host="localhost"
                fi
        else
                cybersio_host="${HOSTNAMES[cybersio]}"
        fi

        if ask_yes_no "Do you want to configure IAM Realms"; then
                read -r -p "How many IAM realms do you want to configure [default: 2]: " realm_count
                realm_count="${realm_count:-2}"

                if ! [[ "$realm_count" =~ ^[0-9]+$ ]] || [[ "$realm_count" -lt 1 ]]; then
                        echo "Error: Realm count must be >= 1"
                        exit 1
                fi

                IAM_REALMS=()
                IAM_REALM_LABELS=()
                IAM_REALM_CLIENTS=()

                for ((i=1; i<=realm_count; i++)); do
                        echo ""
                        echo "--- Realm #$i ---"

                        if [[ $i -le ${#DEFAULT_IAM_REALMS[@]} ]]; then
                                default_realm="${DEFAULT_IAM_REALMS[$((i-1))]}"
                                realm_name=$(ask_with_default "Realm name" "$default_realm")
                        else
                                realm_name=$(ask_with_default "Realm name" "realm$i")
                        fi

                        client_id=$(ask_with_default "Client ID for realm '$realm_name'" "cybersio1")

                        # Secret must come from this site's IAM client - never pre-filled
                        client_secret=$(ask_secret "Client Secret for realm '$realm_name'")

                        default_label="${realm_name^}"
                        label=$(ask_with_default "Label for realm '$realm_name' (display name)" "$default_label")

                        IAM_REALMS+=("$realm_name")
                        IAM_REALM_LABELS["$realm_name"]="$label"
                        IAM_REALM_CLIENTS["$realm_name"]="{\"clientId\":\"$client_id\",\"clientSecret\":\"$client_secret\",\"redirectUri\":\"https://${cybersio_host}:9007/api/auth/sso/tbiam/callback\"}"

                        echo "Realm '$realm_name' configured with client ID: $client_id"
                done
        else
                # Default realm layout, but client secrets are left empty
                IAM_REALMS=("master" "hr")
                IAM_REALM_LABELS=(["master"]="Master" ["hr"]="HR")
                IAM_REALM_CLIENTS=(
                        ["master"]="{\"clientId\":\"cybersio1\",\"clientSecret\":\"\",\"redirectUri\":\"https://${cybersio_host}:9007/api/auth/sso/tbiam/callback\"}"
                        ["hr"]="{\"clientId\":\"cybersio1\",\"clientSecret\":\"\",\"redirectUri\":\"https://${cybersio_host}:9007/api/auth/sso/tbiam/callback\"}"
                )
        fi

        echo ""
        echo "=================================================="
        echo "          CONFIGURED IAM REALMS"
        echo "=================================================="
        for realm in "${IAM_REALMS[@]}"; do
                echo "Realm: $realm"
                echo "  Label: ${IAM_REALM_LABELS[$realm]}"
                echo "  Client: $(echo "${IAM_REALM_CLIENTS[$realm]}" | sed 's/"clientSecret":"[^"]*"/"clientSecret":"[HIDDEN]"/')"
                echo ""
        done
}

configure_aisoc_url() {
        echo ""
        echo "=================================================="
        echo "          AISOC SERVICE URL CONFIGURATION"
        echo "=================================================="
        echo "AISOC is the SIEM tool service URL"
        echo ""

        local aisoc_input=""

        if [[ "$USE_IPS" == true ]]; then
                aisoc_input=$(get_ip_input "Enter AISOC (SIEM tool) IP address" "")
                if [[ -n "$aisoc_input" ]]; then
                        AISOC_SERVICE_URLS=("https://${aisoc_input}:9010")
                fi
        else
                read -r -p "Enter AISOC (SIEM tool) IP address: " aisoc_input
                if [[ -n "$aisoc_input" ]]; then
                        AISOC_SERVICE_URLS=("https://${aisoc_input}:9010")
                fi
        fi

        if [[ ${#AISOC_SERVICE_URLS[@]} -eq 0 ]]; then
                echo "No AISOC IP provided. AISOC URL will be left empty."
        else
                echo "AISOC URL configured: ${AISOC_SERVICE_URLS[0]}"
        fi
}

configure_service_urls() {
        local input_val
        local url

        echo ""
        echo "=================================================="
        echo "          SERVICE URLS CONFIGURATION"
        echo "=================================================="

        format_url() {
                local url="$1"
                local default_port="$2"

                url=$(echo "$url" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//' -e 's/\"//g' -e "s/'//g")

                # Skip empty entries (e.g. trailing comma)
                [[ -z "$url" ]] && return

                if [[ "$url" =~ ^https?:// ]]; then
                        echo "$url"
                else
                        echo "https://${url}:${default_port}"
                fi
        }

        # Returns a host for the given key ONLY if it is site-specific:
        # - IP mode: the IP the user entered for that service
        # - Hostname mode: the hostname, if the user changed it from the shipped default
        # The shipped (org) default hostnames are never used for service URLs.
        get_site_host() {
                local key="$1"
                if [[ "$USE_IPS" == true ]]; then
                        get_ip_value "$key"
                else
                        local host="${HOSTNAMES[$key]:-}"
                        if [[ -n "$host" && "$host" != "${DEFAULT_HOSTNAMES[$key]:-}" ]]; then
                                echo "$host"
                        fi
                fi
        }

        get_default_urls() {
                local port="$1"
                shift
                local default=""
                local key host

                for key in "$@"; do
                        host=$(get_site_host "$key")
                        if [[ -n "$host" ]]; then
                                default="${default:+${default},}https://${host}:${port}"
                        fi
                done
                echo "$default"
        }

        # Prompt for one service; Enter keeps the suggestion if there is one, otherwise leaves it empty
        prompt_service_urls() {
                local label="$1"
                local array_name="$2"
                local port="$3"
                shift 3
                local -n target="$array_name"
                local default_val input formatted
                local -a url_array=()

                default_val=$(get_default_urls "$port" "$@")

                echo ""
                echo "${label} Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:${port}"

                if [[ -n "$default_val" ]]; then
                        read -r -p "${label} URLs [$default_val] (enter '-' to leave empty): " input
                        input="${input:-$default_val}"
                        [[ "$input" == "-" ]] && input=""
                else
                        read -r -p "${label} URLs (press Enter to leave empty): " input
                fi

                target=()
                if [[ -n "$input" ]]; then
                        IFS=',' read -ra url_array <<< "$input"
                        for url in "${url_array[@]}"; do
                                formatted=$(format_url "$url" "$port")
                                if [[ -n "$formatted" ]]; then
                                        target+=("$formatted")
                                fi
                        done
                fi
        }

        # Non-interactive: only site-specific hosts, otherwise empty
        default_service_urls() {
                local array_name="$1"
                local port="$2"
                shift 2
                local -n target="$array_name"
                local key host

                target=()
                for key in "$@"; do
                        host=$(get_site_host "$key")
                        if [[ -n "$host" ]]; then
                                target+=("https://${host}:${port}")
                        fi
                done
        }

        # label | array | port | host keys
        local -a service_defs=(
                "RBAC|RBAC_SERVICE_URLS|9006|tbrbac1 tbrbac2"
                "SIEM|SIEM_SERVICE_URLS|8002|tbsiem1 tbsiem2"
                "PAM|PAM_SERVICE_URLS|4002|tbpam1 tbpam2"
                "SYSLOG|SYSLOG_SERVICE_URLS|8004|tbsyslog1 tbsyslog2"
                "IAM|IAM_SERVICE_URLS|9001|tbiamcybersio1 tbiamcybersio2"
                "UEBA|UEBA_SERVICE_URLS|7001|tbueba1 tbueba2"
                "PATCH|PATCH_SERVICE_URLS|2003|tbpatch1 tbpatch2"
                "VA|VA_SERVICE_URLS|3001|tbva1 tbva2"
                "NAC|NAC_SERVICE_URLS|1002|tbnac1 tbnac2"
                "CHATBOT|CHATBOT_SERVICE_URLS|9009|tbchatbot1 tbchatbot2"
                "SOAR|SOAR_SERVICE_URLS|5001|tbsoar1 tbsoar2"
                "CONNECTOR|CONNECTOR_SERVICE_URLS|8006|tbconnector1 tbconnector2"
                "LOG FORWARDING|LOG_FORWARDING_SERVICE_URLS|8007|tbsyslogforwarder"
                "HOUSEKEEPING|HOUSEKEEPING_SERVICE_URLS|8009|tbsiem1 tbsiem2"
        )

        local def label array_name port keys
        local -a key_list
        if ask_yes_no "Do you want to configure Service URLs"; then
                for def in "${service_defs[@]}"; do
                        IFS='|' read -r label array_name port keys <<< "$def"
                        read -ra key_list <<< "$keys"
                        prompt_service_urls "$label" "$array_name" "$port" "${key_list[@]}"
                done
        else
                for def in "${service_defs[@]}"; do
                        IFS='|' read -r label array_name port keys <<< "$def"
                        read -ra key_list <<< "$keys"
                        default_service_urls "$array_name" "$port" "${key_list[@]}"
                done
        fi
        # Display configured URLs for verification
        echo ""
        echo "=================================================="
        echo "          CONFIGURED SERVICE URLS"
        echo "=================================================="
        local -a summary_defs=("${service_defs[@]}" "AISOC|AISOC_SERVICE_URLS" "AUTH V2|AUTH_V2_SERVICE_URLS")
        for def in "${summary_defs[@]}"; do
                IFS='|' read -r label array_name _ <<< "$def"
                local -n summary_urls="$array_name"
                if [[ ${#summary_urls[@]} -gt 0 ]]; then
                        echo "${label}: ${summary_urls[*]}"
                else
                        echo "${label}: (empty)"
                fi
        done
        echo ""
}

# Ask a 1/0 feature flag; Enter keeps the current value
ask_flag() {
        local prompt="$1"
        local default_value="$2"
        local input

        while true; do
                read -r -p "$prompt (1 = enable, 0 = disable) [$default_value]: " input
                input="${input:-$default_value}"
                input=$(printf '%s' "$input" | tr -d '[:space:]')
                case "$input" in
                        1|0) echo "$input"; return 0 ;;
                        *) echo "Please enter 1 or 0." >&2 ;;
                esac
        done
}

configure_gateway_features() {
        echo ""
        echo "=================================================="
        echo "          FEATURE CONFIGURATION (dist-api-gateway)"
        echo "=================================================="
        echo "Press Enter to keep the default shown in brackets."
        echo ""

        SIEM_DASHBOARD=$(ask_flag "SIEM Dashboard (SIEM_DASHBOARD)" "$SIEM_DASHBOARD")
        SIEM_SYSLOG=$(ask_flag "SIEM Syslog (SIEM_SYSLOG)" "$SIEM_SYSLOG")
        CHATBOT=$(ask_flag "Chatbot (CHATBOT)" "$CHATBOT")

        echo ""
        echo "SIEM_DASHBOARD=$SIEM_DASHBOARD  SIEM_SYSLOG=$SIEM_SYSLOG  CHATBOT=$CHATBOT"
}

configure_smtp() {
        echo ""
        echo "=================================================="
        echo "          SMTP CONFIGURATION"
        echo "=================================================="

        # Nothing is pre-filled from our own mail account - if no server is given, SMTP is left empty
        SMTP_SERVICE=""
        SMTP_SERVICE_PORT=""
        SMTP_SENDER_NAME=""
        SMTP_PASSWORD=""
        SMTP_SENDER_EMAIL=""
        ALERT_RECIPIENT_EMAIL=""
        LICENSE_EMAIL=""

        if ask_yes_no "Do you want to configure SMTP settings"; then
                SMTP_SERVICE=$(ask_optional "SMTP Server")
                if [[ -n "$SMTP_SERVICE" ]]; then
                        SMTP_SERVICE_PORT=$(ask_with_default "SMTP Port" "587")
                        SMTP_SENDER_NAME=$(ask_optional "Sender Name")
                        SMTP_SENDER_EMAIL=$(ask_optional "Sender Email")
                        SMTP_PASSWORD=$(ask_secret "SMTP Password")
                        ALERT_RECIPIENT_EMAIL=$(ask_optional "Alert Recipient Email")
                        LICENSE_EMAIL=$(ask_optional "License Email")
                fi
        fi

        if [[ -n "$SMTP_SERVICE" ]]; then
                echo "SMTP configured: $SMTP_SERVICE:$SMTP_SERVICE_PORT"
        else
                echo "No SMTP server provided. SMTP settings will be left empty."
        fi
}

configure_itsm() {
        echo ""
        echo "=================================================="
        echo "          ITSM INTEGRATION CONFIGURATION"
        echo "=================================================="

        # Nothing is pre-filled from our own ITSM - if no URL is given, ITSM is left empty
        ITSM_BASE_URL=""
        ITSM_USERNAME=""
        ITSM_PASSWORD=""
        ITSM_ORG_ID=""
        ITSM_SERVICE_ID=""
        ITSM_SERVICESUBCATEGORY_ID=""
        ITSM_FUNCTIONALCI_ID=""
        ITSM_SERVICE_FAMILY_ID=""

        if ask_yes_no "Do you want to configure ITSM integration"; then
                echo "Example: https://192.168.1.10"
                read -r -p "ITSM Base URL (press Enter to leave empty): " ITSM_BASE_URL
                ITSM_BASE_URL=$(echo "$ITSM_BASE_URL" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//' -e 's/\"//g' -e "s/'//g")
                if [[ -n "$ITSM_BASE_URL" && ! "$ITSM_BASE_URL" =~ ^https?:// ]]; then
                        ITSM_BASE_URL="https://${ITSM_BASE_URL}"
                fi

                if [[ -n "$ITSM_BASE_URL" ]]; then
                        read -r -p "ITSM Username: " ITSM_USERNAME
                        read -r -s -p "ITSM Password: " ITSM_PASSWORD
                        echo ""
                        read -r -p "ITSM Org ID: " ITSM_ORG_ID
                        read -r -p "ITSM Service ID: " ITSM_SERVICE_ID
                        read -r -p "ITSM Service Subcategory ID: " ITSM_SERVICESUBCATEGORY_ID
                        read -r -p "ITSM Functional CI ID: " ITSM_FUNCTIONALCI_ID
                        read -r -p "ITSM Service Family ID: " ITSM_SERVICE_FAMILY_ID
                fi
        fi

        if [[ -n "$ITSM_BASE_URL" ]]; then
                echo "ITSM configured: $ITSM_BASE_URL"
        else
                echo "No ITSM URL provided. ITSM settings will be left empty."
        fi
}

configure_notification_engine() {
        echo ""
        echo "=================================================="
        echo "          NOTIFICATION ENGINE CONFIGURATION"
        echo "=================================================="

        NOTIFICATION_ENGINE_BASE_URL=""
        if ask_yes_no "Do you want to configure Notification Engine URL"; then
                echo "Example: 192.168.1.10 OR https://192.168.1.10:9443"
                local input
                read -r -p "Notification Engine Base URL (press Enter to leave empty): " input
                input=$(echo "$input" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//' -e 's/\"//g' -e "s/'//g")
                if [[ -n "$input" ]]; then
                        if [[ "$input" =~ ^https?:// ]]; then
                                NOTIFICATION_ENGINE_BASE_URL="$input"
                        else
                                NOTIFICATION_ENGINE_BASE_URL="https://${input}:9443"
                        fi
                fi
        fi

        if [[ -n "$NOTIFICATION_ENGINE_BASE_URL" ]]; then
                echo "Notification Engine URL configured: $NOTIFICATION_ENGINE_BASE_URL"
        else
                echo "No Notification Engine URL provided. It will be left empty."
        fi
}

# Turn "host1, https://host2:1234" into ["https://host1:<port>","https://host2:1234"]; empty input gives []
build_url_json_array() {
        local input="$1"
        local port="$2"
        local json="" url
        local -a url_array=()

        IFS=',' read -ra url_array <<< "$input"
        for url in "${url_array[@]}"; do
                url=$(echo "$url" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//' -e 's/\"//g' -e "s/'//g" -e 's/^\[//' -e 's/\]$//')
                [[ -z "$url" ]] && continue
                if [[ ! "$url" =~ ^https?:// ]]; then
                        url="https://${url}:${port}"
                fi
                json="${json:+${json},}\"${url}\""
        done
        echo "[${json}]"
}

configure_siem_indexer() {
        echo ""
        echo "=================================================="
        echo "          SIEM INDEXER CONFIGURATION"
        echo "=================================================="

        SIEM_INDEXER_URL=""
        SIEM_INDEXER_USERNAME=""
        SIEM_INDEXER_PASSWORD=""

        if ask_yes_no "Do you want to configure the SIEM Indexer"; then
                echo "Example: 192.168.1.10 OR https://192.168.1.10:9200/"
                local input
                input=$(ask_optional "SIEM Indexer URL")
                input=$(echo "$input" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//')
                if [[ -n "$input" ]]; then
                        if [[ "$input" =~ ^https?:// ]]; then
                                SIEM_INDEXER_URL="$input"
                        else
                                SIEM_INDEXER_URL="https://${input}:9200/"
                        fi
                        SIEM_INDEXER_USERNAME=$(ask_optional "SIEM Indexer Username")
                        SIEM_INDEXER_PASSWORD=$(ask_secret "SIEM Indexer Password")
                fi
        fi

        if [[ -n "$SIEM_INDEXER_URL" ]]; then
                echo "SIEM Indexer configured: $SIEM_INDEXER_URL"
        else
                echo "No SIEM Indexer URL provided. It will be left empty."
        fi
}

# -------------------------------
# AI-SOC Configuration Functions
# -------------------------------
configure_ai_soc() {
        echo ""
        echo "=================================================="
        echo "          AI-SOC OPENSEARCH CONFIGURATION"
        echo "=================================================="
        echo ""

        if ask_yes_no "Do you want to configure AI-SOC OpenSearch settings"; then
                # OpenSearch URLs - comma-separated IPs/hostnames or full URLs, built into a JSON array
                echo "Example: 192.168.1.10 OR https://192.168.1.10:9200"
                local opensearch_input
                opensearch_input=$(ask_optional "OpenSearch URLs (comma-separated)")
                OPENSEARCH_URL=$(build_url_json_array "$opensearch_input" "9200")

                # OpenSearch credentials
                OPENSEARCH_USERNAME=$(ask_optional "OpenSearch Username")
                OPENSEARCH_PASSWORD=$(ask_secret "OpenSearch Password")

                echo ""
                echo "--- Index Names Configuration ---"
                echo "Press Enter to use default values."

                ACTIVITY_INDEX_NAME=$(ask_with_default "Activity Index Name" "tbsiem-current-activity-v8")
                BASELINE_INDEX_NAME=$(ask_with_default "Baseline Index Name" "tbsiem-baseline-v8")
                ANOMALIES_INDEX_NAME=$(ask_with_default "Anomalies Index Name" "tbsiem-anomalies-v8")
                INCIDENTS_INDEX_NAME=$(ask_with_default "Incidents Index Name" "tbsiem-incidents-v8")
                PROCESS_FREQUENCY_INDEX_NAME=$(ask_with_default "Process Frequency Index Name" "tbsiem-process-frequency-v8")
                DETECTORS_INDEX_NAME=$(ask_with_default "Detectors Index Name" "tbsiem-detectors-v8")
                FIRSTSEEN_INDEX_NAME=$(ask_with_default "Firstseen Index Name" "tbsiem-firstseen-v8")
                ENTITY_RISK_INDEX_NAME=$(ask_with_default "Entity Risk Index Name" "tbsiem-entity-risk-v8")
                RARITY_INDEX_NAME=$(ask_with_default "Rarity Index Name" "tbsiem-rarity-v8")
                FEATURES_INDEX_NAME=$(ask_with_default "Features Index Name" "tbsiem-features-v8")
                RISK_INDEX_NAME=$(ask_with_default "Risk Index Name" "tbsiem-risk-v8")
                HOST_BASELINE_INDEX_NAME=$(ask_with_default "Host Baseline Index Name" "tbsiem-host-baseline-v8")
                RARITY_ANALYTICS_INDEX_NAME=$(ask_with_default "Rarity Analytics Index Name" "tbsiem-rarity-analytics-v8")
                PROCESS_BASELINE_INDEX_NAME=$(ask_with_default "Process Baseline Index Name" "tbsiem-process-baseline-v8")
                IP_BASELINE_INDEX_NAME=$(ask_with_default "IP Baseline Index Name" "tbsiem-ip-baseline-v8")
                DETECTOR_CATALOG_INDEX_NAME=$(ask_with_default "Detector Catalog Index Name" "tbsiem-detector-catalog-v8")
                CORRELATIONS_INDEX_NAME=$(ask_with_default "Correlations Index Name" "tbsiem-correlations-v8")
                LOGIN_ATTEMPTS_INDEX_NAME=$(ask_with_default "Login Attempts Index Name" "tbsiem-afterhours-logins-v8")
        else
                # Connection details are left empty; only the standard index names are defaulted
                OPENSEARCH_URL="[]"
                OPENSEARCH_USERNAME=""
                OPENSEARCH_PASSWORD=""
                ACTIVITY_INDEX_NAME="tbsiem-current-activity-v8"
                BASELINE_INDEX_NAME="tbsiem-baseline-v8"
                ANOMALIES_INDEX_NAME="tbsiem-anomalies-v8"
                INCIDENTS_INDEX_NAME="tbsiem-incidents-v8"
                PROCESS_FREQUENCY_INDEX_NAME="tbsiem-process-frequency-v8"
                DETECTORS_INDEX_NAME="tbsiem-detectors-v8"
                FIRSTSEEN_INDEX_NAME="tbsiem-firstseen-v8"
                ENTITY_RISK_INDEX_NAME="tbsiem-entity-risk-v8"
                RARITY_INDEX_NAME="tbsiem-rarity-v8"
                FEATURES_INDEX_NAME="tbsiem-features-v8"
                RISK_INDEX_NAME="tbsiem-risk-v8"
                HOST_BASELINE_INDEX_NAME="tbsiem-host-baseline-v8"
                RARITY_ANALYTICS_INDEX_NAME="tbsiem-rarity-analytics-v8"
                PROCESS_BASELINE_INDEX_NAME="tbsiem-process-baseline-v8"
                IP_BASELINE_INDEX_NAME="tbsiem-ip-baseline-v8"
                DETECTOR_CATALOG_INDEX_NAME="tbsiem-detector-catalog-v8"
                CORRELATIONS_INDEX_NAME="tbsiem-correlations-v8"
                LOGIN_ATTEMPTS_INDEX_NAME="tbsiem-afterhours-logins-v8"
        fi

        echo ""
        echo "=================================================="
        echo "          AI-SOC CONFIGURATION COMPLETE"
        echo "=================================================="
        echo "OpenSearch URL: $OPENSEARCH_URL"
        echo "OpenSearch Username: $OPENSEARCH_USERNAME"
        echo "OpenSearch Password: [HIDDEN]"
        echo ""
}

# -------------------------------
# LDAP Configuration Functions
# -------------------------------

configure_ldap() {
        echo ""
        echo "=================================================="
        echo "          LDAP CONFIGURATION"
        echo "=================================================="

        if ! ask_yes_no "Do you want to configure LDAP settings"; then
                echo "Skipping LDAP configuration."
                return 0
        fi

        # Configure LDAP timeout
        LDAP_TIMEOUT=$(ask_with_default "LDAP Timeout (ms)" "5000")

        # Configure LDAP SSL validation
        if ask_yes_no "Enable LDAP SSL validation"; then
                LDAP_SSL_VALIDATE="true"
        else
                LDAP_SSL_VALIDATE="false"
        fi

        # Configure LDAP group role mapping
        if ask_yes_no "Enable LDAP group role mapping"; then
                LDAP_USE_GROUP_ROLE_MAPPING="true"
        else
                LDAP_USE_GROUP_ROLE_MAPPING="false"
        fi

        # Configure default role
        LDAP_DEFAULT_ROLE=$(ask_with_default "Default role for LDAP users" "user")

        # Configure role mapping
        echo ""
        echo "Configure role mapping (groups to roles):"
        echo "Format: GroupName:Role (e.g., SOC_Admins:admin)"
        echo "Enter each mapping one by one. Press Enter with empty value to finish."

        local role_mapping_json="{"
        local role_mapping_parts=()
        local role_mapping_counter=0

        while true; do
                read -r -p "Enter group to role mapping (e.g., SOC_Admins:admin) or press Enter to finish: " mapping
                if [[ -z "$mapping" ]]; then
                        break
                fi

                # Parse the mapping (format: group:role)
                local group="${mapping%%:*}"
                local role="${mapping#*:}"

                if [[ -n "$group" && -n "$role" ]]; then
                        role_mapping_parts+=("\"$group\":\"$role\"")
                        # ((x++)) returns 1 when x is 0 and would abort under set -e
                        role_mapping_counter=$((role_mapping_counter + 1))
                        echo "Added mapping: $group -> $role"
                else
                        echo "Warning: Invalid format. Use group:role format."
                fi
        done

        if [[ ${#role_mapping_parts[@]} -gt 0 ]]; then
                role_mapping_json+=$(IFS=,; echo "${role_mapping_parts[*]}")
        else
                # Default role mapping if none provided
                role_mapping_json+="\"SOC_Admins\":\"admin\",\"SOC_L1\":\"l1 analyst\",\"SOC_L2\":\"l2 analyst\""
        fi
        role_mapping_json+="}"
        LDAP_ROLE_MAPPING="$role_mapping_json"

        # Configure role priority
        echo ""
        echo "Configure role priority (comma-separated, highest priority first):"
        echo "Example: admin,l2 analyst,l1 analyst,user"
        LDAP_ROLE_PRIORITY=$(ask_with_default "Role priority" "admin,l2 analyst,l1 analyst,user")

        # Configure sync cron
        echo ""
        echo "Configure LDAP sync schedule (cron expression):"
        echo "Example: 27 16 * * * (daily at 16:27)"
        LDAP_SYNC_CRON=$(ask_with_default "LDAP sync cron expression" "27 16 * * *")

        # Configure LDAP servers
        echo ""
        echo "Configure LDAP server(s):"
        echo "You will be asked to provide details for each LDAP server."
        echo ""

        local ldap_count
        read -r -p "How many LDAP servers do you want to configure [default: 1]: " ldap_count
        ldap_count="${ldap_count:-1}"

        if ! [[ "$ldap_count" =~ ^[0-9]+$ ]] || [[ "$ldap_count" -lt 1 ]]; then
                echo "Error: LDAP server count must be >= 1"
                exit 1
        fi

        LDAP_CONFIGS=()

        for ((i=1; i<=ldap_count; i++)); do
                echo ""
                echo "--- LDAP Server #$i ---"
                echo ""

                local ldap_id=$(ask_with_default "Server ID (unique identifier)" "ldap-$i")
                local ldap_name=$(ask_with_default "Display name" "LDAP Server $i")
                local ldap_url=$(ask_with_default "LDAP URL (e.g., ldap://host:389 or ldaps://host:636)" "ldap://ldap$i.example.com:389")
                local ldap_bind_dn=$(ask_with_default "Bind DN" "cn=admin,dc=example,dc=com")
                local ldap_bind_password=$(ask_secret "Bind Password")
                local ldap_search_base=$(ask_with_default "Search Base" "dc=example,dc=com")
                local ldap_user_filter=$(ask_with_default "User Filter (use {{username}} as placeholder)" "(sAMAccountName={{username}})")

                echo ""
                echo "Auth Mode:"
                echo " 1) direct"
                echo " 2) proxy"
                echo " 3) ldap"
                echo ""
                local auth_mode_choice
                read -r -p "Select auth mode [default: direct]: " auth_mode_choice
                local auth_mode="direct"
                case "$auth_mode_choice" in
                        2) auth_mode="proxy" ;;
                        3) auth_mode="ldap" ;;
                        *) auth_mode="direct" ;;
                esac

                local user_domain=$(ask_with_default "User Domain" "example.com")
                local email_domain=$(ask_with_default "Email Domain" "example.com")

                echo ""
                echo "Login Domains (comma-separated):"
                local login_domains_input=$(ask_with_default "Login Domains" "example.com")
                local login_domains_json=""
                IFS=',' read -ra login_domains <<< "$login_domains_input"
                for ((j=0; j<${#login_domains[@]}; j++)); do
                        local domain="${login_domains[$j]}"
                        domain=$(echo "$domain" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')
                        if [[ -n "$domain" ]]; then
                                if [[ -z "$login_domains_json" ]]; then
                                        login_domains_json="\"$domain\""
                                else
                                        login_domains_json="$login_domains_json,\"$domain\""
                                fi
                        fi
                done

                # Build the LDAP config JSON - properly formatted, single line
                local ldap_config=""
                ldap_config+="{\"id\":\"$ldap_id\""
                ldap_config+=",\"name\":\"$ldap_name\""
                ldap_config+=",\"url\":\"$ldap_url\""
                ldap_config+=",\"bindDN\":\"$ldap_bind_dn\""
                ldap_config+=",\"bindPassword\":\"$ldap_bind_password\""
                ldap_config+=",\"searchBase\":\"$ldap_search_base\""
                ldap_config+=",\"userFilter\":\"$ldap_user_filter\""
                ldap_config+=",\"authMode\":\"$auth_mode\""
                ldap_config+=",\"userDomain\":\"$user_domain\""
                ldap_config+=",\"emailDomain\":\"$email_domain\""

                if [[ -n "$login_domains_json" ]]; then
                        ldap_config+=",\"loginDomains\":[$login_domains_json]"
                fi

                ldap_config+="}"

                LDAP_CONFIGS+=("$ldap_config")
                echo "✓ LDAP Server #$i configured successfully"
        done

        echo ""
        echo "=================================================="
        echo "          CONFIGURED LDAP SETTINGS"
        echo "=================================================="
        echo "LDAP Timeout: $LDAP_TIMEOUT ms"
        echo "LDAP SSL Validate: $LDAP_SSL_VALIDATE"
        echo "LDAP Group Role Mapping: $LDAP_USE_GROUP_ROLE_MAPPING"
        echo "LDAP Default Role: $LDAP_DEFAULT_ROLE"
        echo "LDAP Role Mapping: $LDAP_ROLE_MAPPING"
        echo "LDAP Role Priority: $LDAP_ROLE_PRIORITY"
        echo "LDAP Sync Cron: $LDAP_SYNC_CRON"
        echo ""
        echo "LDAP Servers Configured:"
        for config in "${LDAP_CONFIGS[@]}"; do
                echo "  - $config"
        done
        echo ""
}

replace_compose_values() {
        local key
        local compose_backup="$DOCKER_COMPOSE_FILE.old.$(date +%Y%m%d%H%M%S)"

        cp "$DOCKER_COMPOSE_FILE" "$compose_backup"
        echo "Backup created: $compose_backup"

        # Normalise Windows (CRLF) line endings. A compose file saved on Windows
        # otherwise breaks the anchored seds below (a stray \r survives in some
        # values and is stripped from others, and blank "\r" lines end service
        # blocks early). Idempotent: a no-op on an LF file.
        if grep -q $'\r$' "$DOCKER_COMPOSE_FILE"; then
                sed -i 's/\r$//' "$DOCKER_COMPOSE_FILE"
                echo "Converted docker-compose.yaml line endings from CRLF to LF"
        fi

        if [[ "$USE_IPS" == true ]]; then
                # Replace IPs
                for key in "${!IPS[@]}"; do
                        local new_ip="${IPS[$key]}"
                        if [[ -n "$new_ip" ]]; then
                                if [[ "$key" == "cybersio" ]]; then
                                        sed -i "s|cybersio\\.tech-bridge\\.biz|$new_ip|g" "$DOCKER_COMPOSE_FILE"
                                elif [[ "$key" == "iamcore" ]]; then
                                        sed -i "s|tbiamcore\\.tech-bridge\\.biz|$new_ip|g" "$DOCKER_COMPOSE_FILE"
                                else
                                        sed -i "s|${key}\\.tech-bridge\\.biz|$new_ip|g" "$DOCKER_COMPOSE_FILE"
                                fi
                        fi
                done

                # Core URLs - IP mode
                local cybersio_ip=$(get_ip_value "cybersio")
                if [[ -n "$cybersio_ip" ]]; then
                        sed -i "s|HOST_IP=.*|HOST_IP=${cybersio_ip}|g" "$DOCKER_COMPOSE_FILE"
                        sed -i "s|MAIN_BACKEND_URL=.*|MAIN_BACKEND_URL=https://${cybersio_ip}:9007|g" "$DOCKER_COMPOSE_FILE"
                        sed -i "s|FRONTEND_URL=.*|FRONTEND_URL=https://${cybersio_ip}:9000|g" "$DOCKER_COMPOSE_FILE"
                        sed -i "s|PUBLIC_API_BASE_URL=.*|PUBLIC_API_BASE_URL=https://${cybersio_ip}:9007|g" "$DOCKER_COMPOSE_FILE"
                        sed -i "s|IAM_REDIRECT_URI=.*|IAM_REDIRECT_URI=https://${cybersio_ip}:9000/auth/callback|g" "$DOCKER_COMPOSE_FILE"
                        sed -i "s|IAM_REDIRECT_URI_ALLOWLIST=.*|IAM_REDIRECT_URI_ALLOWLIST=https://${cybersio_ip}:9007/api/auth/sso/tbiam/callback|g" "$DOCKER_COMPOSE_FILE"
                        sed -i "s|IAM_POST_LOGIN_REDIRECT=.*|IAM_POST_LOGIN_REDIRECT=https://${cybersio_ip}:9000/sso-callback|g" "$DOCKER_COMPOSE_FILE"
                        # ALLOWED_ORIGINS (both HA nodes) is written per service by write_allowed_origins below
                fi
        else
                # Replace hostnames
                for key in "${!DEFAULT_HOSTNAMES[@]}"; do
                        local old_host="${DEFAULT_HOSTNAMES[$key]}"
                        local new_host="${HOSTNAMES[$key]:-}"
                        if [[ -n "$new_host" ]]; then
                                sed -i "s|$old_host|$new_host|g" "$DOCKER_COMPOSE_FILE"
                        fi
                done

                # Core URLs - Hostname mode
                sed -i "s|HOST_IP=.*|HOST_IP=${HOSTNAMES[cybersio]}|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|MAIN_BACKEND_URL=.*|MAIN_BACKEND_URL=https://${HOSTNAMES[cybersio]}:9007|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|FRONTEND_URL=.*|FRONTEND_URL=https://${HOSTNAMES[cybersio]}:9000|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|PUBLIC_API_BASE_URL=.*|PUBLIC_API_BASE_URL=https://${HOSTNAMES[cybersio]}:9007|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|IAM_REDIRECT_URI=.*|IAM_REDIRECT_URI=https://${HOSTNAMES[cybersio]}:9000/auth/callback|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|IAM_REDIRECT_URI_ALLOWLIST=.*|IAM_REDIRECT_URI_ALLOWLIST=https://${HOSTNAMES[cybersio]}:9007/api/auth/sso/tbiam/callback|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|IAM_POST_LOGIN_REDIRECT=.*|IAM_POST_LOGIN_REDIRECT=https://${HOSTNAMES[cybersio]}:9000/sso-callback|g" "$DOCKER_COMPOSE_FILE"
                # ALLOWED_ORIGINS (both HA nodes) is written per service by write_allowed_origins below
        fi

        # ALLOWED_ORIGINS - node 1 + node 2 (HA) + extra origins, per service
        write_allowed_origins

        # Replace DB arrays
        # DB_HOST (tb-rbac-backend) is global; PGHOST is scoped to dist-api-gateway
        # only, because auth-v2 now has its own PGHOST array (AUTH DB, below).
        if [[ -n "$DB_HOST_ARRAY" && "$DB_HOST_ARRAY" != "[]" ]]; then
                sed -i "s|DB_HOST=\[.*\]|DB_HOST=$DB_HOST_ARRAY|g" "$DOCKER_COMPOSE_FILE"
                if ! set_service_env "dist-api-gateway" "PGHOST" "$DB_HOST_ARRAY"; then
                        echo "⚠ Warning: dist-api-gateway PGHOST not found in docker-compose.yaml - set it manually to: $DB_HOST_ARRAY"
                fi
        fi

        # IAM Base URL - always written so the shipped (org) URL is never left behind
        set_compose_env "IAM_BASE_URL" "$IAM_BASE_URL"

        # IAM Realms Configuration
        if [[ ${#IAM_REALMS[@]} -gt 0 ]]; then
                local realms_str=""
                for realm in "${IAM_REALMS[@]}"; do
                        if [[ -z "$realms_str" ]]; then
                                realms_str="$realm"
                        else
                                realms_str="$realms_str,$realm"
                        fi
                done
                sed -i "s|IAM_REALMS=.*|IAM_REALMS=$realms_str|g" "$DOCKER_COMPOSE_FILE"

                local labels_json="{"
                local label_parts=()
                for realm in "${IAM_REALMS[@]}"; do
                        label_parts+=("\"$realm\":\"${IAM_REALM_LABELS[$realm]}\"")
                done
                labels_json+=$(IFS=,; echo "${label_parts[*]}")
                labels_json+="}"
                sed -i "s|IAM_REALM_LABELS=.*|IAM_REALM_LABELS=$labels_json|g" "$DOCKER_COMPOSE_FILE"

                local clients_json="{"
                local client_parts=()
                for realm in "${IAM_REALMS[@]}"; do
                        client_parts+=("\"$realm\":${IAM_REALM_CLIENTS[$realm]}")
                done
                clients_json+=$(IFS=,; echo "${client_parts[*]}")
                clients_json+="}"
                set_compose_env "IAM_REALM_CLIENTS" "$clients_json"
        fi

        # Set default values for additional IAM settings
        sed -i "s|IAM_SSO_PENDING_TTL_MS=.*|IAM_SSO_PENDING_TTL_MS=120000|g" "$DOCKER_COMPOSE_FILE"
        sed -i "s|IAM_SESSION_CHECK_TTL_MS=.*|IAM_SESSION_CHECK_TTL_MS=15000|g" "$DOCKER_COMPOSE_FILE"
        sed -i "s|IAM_SESSION_CHECK_FAIL_OPEN=.*|IAM_SESSION_CHECK_FAIL_OPEN=true|g" "$DOCKER_COMPOSE_FILE"

        # RBAC Backend
        if [[ -n "$RBAC_DB_NAME" ]]; then
                sed -i "s|DB_NAME=.*|DB_NAME=$RBAC_DB_NAME|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|DB_USER=.*|DB_USER=$RBAC_DB_USER|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|DB_PASSWORD=.*|DB_PASSWORD=$RBAC_DB_PASSWORD|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|DB_PORT=.*|DB_PORT=$RBAC_DB_PORT|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|DB_DIALECT=.*|DB_DIALECT=$RBAC_DB_DIALECT|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|JWT_SECRET=.*|JWT_SECRET=$RBAC_JWT_SECRET|g" "$DOCKER_COMPOSE_FILE"
        fi

        # =====================================================================
        # API Gateway + auth-v2 DB
        # ---------------------------------------------------------------------
        # PGUSER / PGPASSWORD / PGDATABASE / PGPORT are shared by both services
        # (dist-api-gateway and auth-v2) - set_compose_env updates every
        # "- PG*=" line in one pass, with sed escaping so passwords containing
        # \ | & cannot corrupt the YAML.
        #
        # PGHOST is NOT shared, and the two services expect different formats:
        #   - dist-api-gateway : PGHOST=["<ip>","<ip>"]  <- DB_HOST_ARRAY (JSON array, above)
        #   - auth-v2          : PGHOST=<ip>,<ip>        <- AUTH_DB_HOSTS (comma-separated)
        # Both are written with set_service_env so one never overwrites the
        # other, and re-running install.sh stays idempotent.
        # =====================================================================
        if [[ -n "$API_DB_USER" ]]; then
                set_compose_env "PGUSER" "$API_DB_USER"
                set_compose_env "PGPASSWORD" "$API_DB_PASSWORD"
                set_compose_env "PGDATABASE" "$API_DB_NAME"
                set_compose_env "PGPORT" "$API_DB_PORT"
        fi

        # AUTH DB - auth-v2 PGHOST as a comma-separated string (host1,host2).
        # Empty input leaves whatever is already in the file untouched.
        if [[ -n "$AUTH_DB_HOSTS" ]]; then
                if set_service_env "auth-v2" "PGHOST" "$AUTH_DB_HOSTS"; then
                        echo "✓ auth-v2 PGHOST set to $AUTH_DB_HOSTS"
                else
                        echo "⚠ Warning: auth-v2 PGHOST not found in docker-compose.yaml - set it manually to: $AUTH_DB_HOSTS"
                fi
        fi

        # All Service URLs - properly formatted
        declare -A service_env_map=(
                ["RBAC_SERVICE_URL"]="RBAC_SERVICE_URLS"
                ["TBSIEM_SERVICE_URL"]="SIEM_SERVICE_URLS"
                ["TBPAM_SERVICE_URL"]="PAM_SERVICE_URLS"
                ["SYSLOG_SERVICE_URL"]="SYSLOG_SERVICE_URLS"
                ["TBIAM_SERVICE_URL"]="IAM_SERVICE_URLS"
                ["TBUEBA_SERVICE_URL"]="UEBA_SERVICE_URLS"
                ["TBPATCH_SERVICE_URL"]="PATCH_SERVICE_URLS"
                ["TBVA_SERVICE_URL"]="VA_SERVICE_URLS"
                ["TBNAC_SERVICE_URL"]="NAC_SERVICE_URLS"
                ["TBCHATBOT_SERVICE_URL"]="CHATBOT_SERVICE_URLS"
                ["TBSOAR_SERVICE_URL"]="SOAR_SERVICE_URLS"
                ["TBCONNECTOR_SERVICE_URL"]="CONNECTOR_SERVICE_URLS"
                ["AISOC_SERVICE_URL"]="AISOC_SERVICE_URLS"
                ["LOG_FORWARDING_SERVICE_URL"]="LOG_FORWARDING_SERVICE_URLS"
                ["TBAUTH_SERVICE_URL"]="AUTH_V2_SERVICE_URLS"
                ["HOUSEKEEPING_SERVICE_URL"]="HOUSEKEEPING_SERVICE_URLS"
        )

        for env_var in "${!service_env_map[@]}"; do
                local array_var="${service_env_map[$env_var]}"
                if [[ -n "$array_var" ]]; then
                        local -n urls="$array_var"
                        # Build proper JSON array string
                        local urls_str="["
                        local first=true
                        for url in "${urls[@]}"; do
                                if [[ -n "$url" ]]; then
                                        if [[ "$first" == true ]]; then
                                                urls_str="${urls_str}\"${url}\""
                                                first=false
                                        else
                                                urls_str="${urls_str},\"${url}\""
                                        fi
                                fi
                        done
                        urls_str="${urls_str}]"

                        # Always write the value - an unconfigured service is written as []
                        # so the shipped (org) URLs in docker-compose.yaml are never left behind
                        sed -i "s|${env_var}=\[.*\]|${env_var}=${urls_str}|g" "$DOCKER_COMPOSE_FILE"
                fi
        done

        # Feature flags - scoped to dist-api-gateway so no other service is touched
        local flag_var
        for flag_var in SIEM_DASHBOARD SIEM_SYSLOG CHATBOT; do
                if set_service_env "dist-api-gateway" "$flag_var" "${!flag_var}"; then
                        echo "✓ dist-api-gateway ${flag_var}=${!flag_var}"
                else
                        echo "⚠ Warning: dist-api-gateway ${flag_var} not found in docker-compose.yaml - set it manually to: ${!flag_var}"
                fi
        done

        # SMTP - always written so the shipped (org) mail account is never left behind
        set_compose_env "SMTP_SERVICE" "$SMTP_SERVICE"
        set_compose_env "SMTP_SERVICE_PORT" "$SMTP_SERVICE_PORT"
        set_compose_env "SMTP_SENDER_NAME" "$SMTP_SENDER_NAME"
        set_compose_env "SMTP_PASSWORD" "$SMTP_PASSWORD"
        set_compose_env "SMTP_SENDER_EMAIL" "$SMTP_SENDER_EMAIL"
        set_compose_env "SMTP_ALERT_SENDER_EMAIL" "$SMTP_SENDER_EMAIL"
        set_compose_env "ALERT_RECIPIENT_EMAIL" "$ALERT_RECIPIENT_EMAIL"
        set_compose_env "LICENSE_EMAIL" "$LICENSE_EMAIL"

        # SIEM Indexer - always written
        set_compose_env "TBSIEM_INDEXER" "$SIEM_INDEXER_URL"
        set_compose_env "USERNAME_SIEM" "$SIEM_INDEXER_USERNAME"
        set_compose_env "PASSWORD_SIEM" "$SIEM_INDEXER_PASSWORD"

        # ITSM - always written so the shipped (org) ITSM settings are never left behind
        declare -A itsm_env_map=(
                ["ITSM_BASE_URL"]="$ITSM_BASE_URL"
                ["TBITSM_USERNAME"]="$ITSM_USERNAME"
                ["TBITSM_PASSWORD"]="$ITSM_PASSWORD"
                ["TBITSM_ORG_ID"]="$ITSM_ORG_ID"
                ["TBITSM_SERVICE_ID"]="$ITSM_SERVICE_ID"
                ["TBITSM_SERVICESUBCATEGORY_ID"]="$ITSM_SERVICESUBCATEGORY_ID"
                ["TBITSM_FUNCTIONALCI_ID"]="$ITSM_FUNCTIONALCI_ID"
                ["TBITSM_SERVICE_FAMILY_ID"]="$ITSM_SERVICE_FAMILY_ID"
        )
        local itsm_var
        for itsm_var in "${!itsm_env_map[@]}"; do
                set_compose_env "$itsm_var" "${itsm_env_map[$itsm_var]}"
        done

        # Notification Engine - always written so the shipped (org) URLs are never left behind
        sed -i "s|NOTIFICATION_ENGINE_BASE_URL=.*|NOTIFICATION_ENGINE_BASE_URL=$NOTIFICATION_ENGINE_BASE_URL|g" "$DOCKER_COMPOSE_FILE"
        if [[ -n "$NOTIFICATION_ENGINE_BASE_URL" ]]; then
                sed -i "s|NOTIFICATION_SERVICE_URL=\[.*\]|NOTIFICATION_SERVICE_URL=[\"${NOTIFICATION_ENGINE_BASE_URL}\"]|g" "$DOCKER_COMPOSE_FILE"
        else
                sed -i "s|NOTIFICATION_SERVICE_URL=\[.*\]|NOTIFICATION_SERVICE_URL=[]|g" "$DOCKER_COMPOSE_FILE"
        fi

        # ============================================
        # AI-SOC Configuration Replacement
        # ============================================
        replace_ai_soc_values

        # ============================================
        # LDAP Configuration
        # ============================================
        if [[ ${#LDAP_CONFIGS[@]} -gt 0 ]]; then
                echo "Updating LDAP_CONFIGS in compose file..."

                # Build the JSON array string - SINGLE LINE, NO SPACES
                local ldap_configs_json="["
                for ((i=0; i<${#LDAP_CONFIGS[@]}; i++)); do
                        # Remove ALL whitespace, newlines, tabs from each config
                        local clean_config=$(echo "${LDAP_CONFIGS[$i]}" | tr -d '\n\r\t ')
                        if [[ $i -eq 0 ]]; then
                                ldap_configs_json+="$clean_config"
                        else
                                ldap_configs_json+=",$clean_config"
                        fi
                done
                ldap_configs_json+="]"

                # Remove ANY remaining whitespace from the final string
                ldap_configs_json=$(echo "$ldap_configs_json" | tr -d '\n\r\t ')

                # Escape special characters for sed
                # We need to escape: backslashes, forward slashes, double quotes, ampersands
                local json_escaped=$(echo "$ldap_configs_json" | sed -e 's/\\/\\\\/g' -e 's/\//\\\//g' -e 's/"/\\"/g' -e 's/&/\\&/g')

                # Check if LDAP_CONFIGS line exists
                if grep -q "^[[:space:]]*-[[:space:]]*LDAP_CONFIGS=" "$DOCKER_COMPOSE_FILE"; then
                        # Remove the existing line
                        sed -i "/^[[:space:]]*-[[:space:]]*LDAP_CONFIGS=/d" "$DOCKER_COMPOSE_FILE"

                        # Find where to insert - after "# LDAP" comment or at the end of environment section
                        local insert_line=$(grep -n "^[[:space:]]*# LDAP" "$DOCKER_COMPOSE_FILE" | head -1 | cut -d: -f1)
                        if [[ -n "$insert_line" ]]; then
                                # Insert after the LDAP comment - NO QUOTES
                                sed -i "${insert_line}a\\      - LDAP_CONFIGS=${json_escaped}" "$DOCKER_COMPOSE_FILE"
                        else
                                # Find the environment section and insert
                                insert_line=$(grep -n "^[[:space:]]*environment:" "$DOCKER_COMPOSE_FILE" | head -1 | cut -d: -f1)
                                if [[ -n "$insert_line" ]]; then
                                        sed -i "${insert_line}a\\      - LDAP_CONFIGS=${json_escaped}" "$DOCKER_COMPOSE_FILE"
                                else
                                        # If no environment section, just append
                                        echo "      - LDAP_CONFIGS=${json_escaped}" >> "$DOCKER_COMPOSE_FILE"
                                fi
                        fi
                        echo "✓ LDAP_CONFIGS updated successfully"
                else
                        # If no LDAP_CONFIGS line exists, add it after the LDAP comment
                        local insert_line=$(grep -n "^[[:space:]]*# LDAP" "$DOCKER_COMPOSE_FILE" | head -1 | cut -d: -f1)
                        if [[ -n "$insert_line" ]]; then
                                sed -i "${insert_line}a\\      - LDAP_CONFIGS=${json_escaped}" "$DOCKER_COMPOSE_FILE"
                        else
                                echo "      - LDAP_CONFIGS=${json_escaped}" >> "$DOCKER_COMPOSE_FILE"
                        fi
                        echo "✓ LDAP_CONFIGS added successfully"
                fi

                # Verify the JSON is valid
                if command -v jq &> /dev/null; then
                        if echo "$ldap_configs_json" | jq . >/dev/null 2>&1; then
                                echo "✓ LDAP_CONFIGS JSON validation passed"
                        else
                                echo "⚠ Warning: LDAP_CONFIGS JSON validation failed"
                                echo "JSON: $ldap_configs_json"
                        fi
                fi
        else
                # LDAP skipped - clear the example server shipped in the compose file
                set_compose_env "LDAP_CONFIGS" "[]"
        fi

        # LDAP other settings
        if [[ -n "$LDAP_TIMEOUT" ]]; then
                sed -i "s|LDAP_TIMEOUT=.*|LDAP_TIMEOUT=$LDAP_TIMEOUT|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$LDAP_SSL_VALIDATE" ]]; then
                sed -i "s|LDAP_SSL_VALIDATE=.*|LDAP_SSL_VALIDATE=$LDAP_SSL_VALIDATE|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$LDAP_USE_GROUP_ROLE_MAPPING" ]]; then
                sed -i "s|LDAP_USE_GROUP_ROLE_MAPPING=.*|LDAP_USE_GROUP_ROLE_MAPPING=$LDAP_USE_GROUP_ROLE_MAPPING|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$LDAP_DEFAULT_ROLE" ]]; then
                sed -i "s|LDAP_DEFAULT_ROLE=.*|LDAP_DEFAULT_ROLE=$LDAP_DEFAULT_ROLE|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$LDAP_ROLE_MAPPING" ]]; then
                LDAP_ROLE_MAPPING_escaped=$(echo "$LDAP_ROLE_MAPPING" | sed -e 's/[\/&]/\\&/g')
                sed -i "s|LDAP_ROLE_MAPPING=.*|LDAP_ROLE_MAPPING=$LDAP_ROLE_MAPPING_escaped|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$LDAP_ROLE_PRIORITY" ]]; then
                sed -i "s|LDAP_ROLE_PRIORITY=.*|LDAP_ROLE_PRIORITY=$LDAP_ROLE_PRIORITY|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$LDAP_SYNC_CRON" ]]; then
                sed -i "s|LDAP_SYNC_CRON=.*|LDAP_SYNC_CRON=$LDAP_SYNC_CRON|g" "$DOCKER_COMPOSE_FILE"
        fi

        echo "docker-compose.yaml updated successfully."
}

replace_ai_soc_values() {
        echo "Updating AI-SOC configuration in docker-compose.yaml..."

        # OpenSearch connection - always written so the shipped (org) server and login are never left behind
        set_compose_env "OPENSEARCH_URL" "${OPENSEARCH_URL:-[]}"
        set_compose_env "OPENSEARCH_USERNAME" "$OPENSEARCH_USERNAME"
        set_compose_env "OPENSEARCH_PASSWORD" "$OPENSEARCH_PASSWORD"

        # Index Names
        if [[ -n "$ACTIVITY_INDEX_NAME" ]]; then
                sed -i "s|ACTIVITY_INDEX_NAME=.*|ACTIVITY_INDEX_NAME=$ACTIVITY_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$BASELINE_INDEX_NAME" ]]; then
                sed -i "s|BASELINE_INDEX_NAME=.*|BASELINE_INDEX_NAME=$BASELINE_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$ANOMALIES_INDEX_NAME" ]]; then
                sed -i "s|ANOMALIES_INDEX_NAME=.*|ANOMALIES_INDEX_NAME=$ANOMALIES_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$INCIDENTS_INDEX_NAME" ]]; then
                sed -i "s|INCIDENTS_INDEX_NAME=.*|INCIDENTS_INDEX_NAME=$INCIDENTS_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$PROCESS_FREQUENCY_INDEX_NAME" ]]; then
                sed -i "s|PROCESS_FREQUENCY_INDEX_NAME=.*|PROCESS_FREQUENCY_INDEX_NAME=$PROCESS_FREQUENCY_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$DETECTORS_INDEX_NAME" ]]; then
                sed -i "s|DETECTORS_INDEX_NAME=.*|DETECTORS_INDEX_NAME=$DETECTORS_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$FIRSTSEEN_INDEX_NAME" ]]; then
                sed -i "s|FIRSTSEEN_INDEX_NAME=.*|FIRSTSEEN_INDEX_NAME=$FIRSTSEEN_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$ENTITY_RISK_INDEX_NAME" ]]; then
                sed -i "s|ENTITY_RISK_INDEX_NAME=.*|ENTITY_RISK_INDEX_NAME=$ENTITY_RISK_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$RARITY_INDEX_NAME" ]]; then
                sed -i "s|RARITY_INDEX_NAME=.*|RARITY_INDEX_NAME=$RARITY_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$FEATURES_INDEX_NAME" ]]; then
                sed -i "s|FEATURES_INDEX_NAME=.*|FEATURES_INDEX_NAME=$FEATURES_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$RISK_INDEX_NAME" ]]; then
                sed -i "s|RISK_INDEX_NAME=.*|RISK_INDEX_NAME=$RISK_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$HOST_BASELINE_INDEX_NAME" ]]; then
                sed -i "s|HOST_BASELINE_INDEX_NAME=.*|HOST_BASELINE_INDEX_NAME=$HOST_BASELINE_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$RARITY_ANALYTICS_INDEX_NAME" ]]; then
                sed -i "s|RARITY_ANALYTICS_INDEX_NAME=.*|RARITY_ANALYTICS_INDEX_NAME=$RARITY_ANALYTICS_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$PROCESS_BASELINE_INDEX_NAME" ]]; then
                sed -i "s|PROCESS_BASELINE_INDEX_NAME=.*|PROCESS_BASELINE_INDEX_NAME=$PROCESS_BASELINE_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$IP_BASELINE_INDEX_NAME" ]]; then
                sed -i "s|IP_BASELINE_INDEX_NAME=.*|IP_BASELINE_INDEX_NAME=$IP_BASELINE_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$DETECTOR_CATALOG_INDEX_NAME" ]]; then
                sed -i "s|DETECTOR_CATALOG_INDEX_NAME=.*|DETECTOR_CATALOG_INDEX_NAME=$DETECTOR_CATALOG_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$CORRELATIONS_INDEX_NAME" ]]; then
                sed -i "s|CORRELATIONS_INDEX_NAME=.*|CORRELATIONS_INDEX_NAME=$CORRELATIONS_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$LOGIN_ATTEMPTS_INDEX_NAME" ]]; then
                sed -i "s|LOGIN_ATTEMPTS_INDEX_NAME=.*|LOGIN_ATTEMPTS_INDEX_NAME=$LOGIN_ATTEMPTS_INDEX_NAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        echo "AI-SOC configuration updated successfully."
}

replace_microfrontends_values() {
        local key
        local mf_backup

        if [[ ! -f "$MICROFRONTENDS_FILE" ]]; then
                echo "Warning: microfrontends.json not found."
                return 0
        fi

        mf_backup="$MICROFRONTENDS_FILE.old.$(date +%Y%m%d%H%M%S)"
        cp "$MICROFRONTENDS_FILE" "$mf_backup"
        echo "Backup created: $mf_backup"

        if [[ "$USE_IPS" == true ]]; then
                for key in "${!IPS[@]}"; do
                        local new_ip="${IPS[$key]}"
                        if [[ -n "$new_ip" ]]; then
                                if [[ "$key" == "cybersio" ]]; then
                                        sed -i "s|cybersio\\.tech-bridge\\.biz|$new_ip|g" "$MICROFRONTENDS_FILE"
                                elif [[ "$key" == "iamcore" ]]; then
                                        sed -i "s|tbiamcore\\.tech-bridge\\.biz|$new_ip|g" "$MICROFRONTENDS_FILE"
                                else
                                        sed -i "s|${key}\\.tech-bridge\\.biz|$new_ip|g" "$MICROFRONTENDS_FILE"
                                fi
                        fi
                done

                local cybersio_ip=$(get_ip_value "cybersio")
                if [[ -n "$cybersio_ip" ]]; then
                        sed -i "s|\"BACKEND_URL\": \"[^\"]*\"|\"BACKEND_URL\": \"https://${cybersio_ip}:9007\"|g" "$MICROFRONTENDS_FILE"
                        sed -i "s|\"SSO_BACKEND_URL\": \"[^\"]*\"|\"SSO_BACKEND_URL\": \"https://${cybersio_ip}:9007\"|g" "$MICROFRONTENDS_FILE"
                        sed -i "s|\"SSO_OAUTH_REDIRECT_URI\": \"[^\"]*\"|\"SSO_OAUTH_REDIRECT_URI\": \"https://${cybersio_ip}:9000/auth/callback\"|g" "$MICROFRONTENDS_FILE"
                        sed -i "s|\"IAM_POST_LOGIN_REDIRECT\": \"[^\"]*\"|\"IAM_POST_LOGIN_REDIRECT\": \"https://${cybersio_ip}:9000/sso-callback\"|g" "$MICROFRONTENDS_FILE"
                fi
        else
                for key in "${!DEFAULT_HOSTNAMES[@]}"; do
                        local old_host="${DEFAULT_HOSTNAMES[$key]}"
                        local new_host="${HOSTNAMES[$key]:-}"
                        if [[ -n "$new_host" ]]; then
                                sed -i "s|$old_host|$new_host|g" "$MICROFRONTENDS_FILE"
                        fi
                done

                sed -i "s|\"BACKEND_URL\": \"[^\"]*\"|\"BACKEND_URL\": \"https://${HOSTNAMES[cybersio]}:9007\"|g" "$MICROFRONTENDS_FILE"
                sed -i "s|\"SSO_BACKEND_URL\": \"[^\"]*\"|\"SSO_BACKEND_URL\": \"https://${HOSTNAMES[cybersio]}:9007\"|g" "$MICROFRONTENDS_FILE"
                sed -i "s|\"SSO_OAUTH_REDIRECT_URI\": \"[^\"]*\"|\"SSO_OAUTH_REDIRECT_URI\": \"https://${HOSTNAMES[cybersio]}:9000/auth/callback\"|g" "$MICROFRONTENDS_FILE"
                sed -i "s|\"IAM_POST_LOGIN_REDIRECT\": \"[^\"]*\"|\"IAM_POST_LOGIN_REDIRECT\": \"https://${HOSTNAMES[cybersio]}:9000/sso-callback\"|g" "$MICROFRONTENDS_FILE"
        fi

        echo "microfrontends.json updated successfully."
}

generate_certificate() {
        local cert_dir="$CURRENT_DIR/certs"
        local tmp_dir
        local common_name=""

        if [[ "$USE_IPS" == true ]]; then
                common_name=$(get_ip_value "cybersio")
                if [[ -z "$common_name" ]]; then
                        echo "Warning: Cybersio IP not set. Skipping certificate generation."
                        return 0
                fi
        else
                common_name="${HOSTNAMES[cybersio]}"
        fi

        tmp_dir="$(mktemp -d)"
        mkdir -p "$cert_dir"

        cat > "$tmp_dir/openssl.cnf" <<EOF
[ req ]
default_bits       = 2048
prompt             = no
default_md         = sha256
distinguished_name = dn
x509_extensions    = v3_req

[ dn ]
C  = IN
ST = NA
L  = NA
O  = Cybersio
OU = Platform
CN = $common_name

[ v3_req ]
keyUsage = keyEncipherment, dataEncipherment, digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = @alt_names

[ alt_names ]
DNS.1 = $common_name
EOF

        # Add IP alt name if IP mode
        if [[ "$USE_IPS" == true ]]; then
                echo "IP.1 = $common_name" >> "$tmp_dir/openssl.cnf"
        fi

        openssl req -x509 -nodes -newkey rsa:2048 \
                -keyout "$cert_dir/key.pem" \
                -out "$cert_dir/certificate.pem" \
                -days 825 \
                -config "$tmp_dir/openssl.cnf" 2>/dev/null

        rm -rf "$tmp_dir"
        echo "Certificate generated successfully using: $common_name"
}

run_db_if_requested() {
        local db_script="$CURRENT_DIR/db.sh"
        if ask_yes_no "Do you want to run db.sh"; then
                if [[ -f "$db_script" ]]; then
                        chmod +x "$db_script"
                        bash "$db_script"
                else
                        echo "Warning: db.sh not found."
                fi
        fi
}

run_microfrontends_generator() {
        local script_dir="$CURRENT_DIR/Infra/root-config"
        local script="$script_dir/generate_microfrontends.sh"

        if [[ -f "$script" ]]; then
                chmod +x "$script"
                ( cd "$script_dir" && bash "$script" )
        fi
}

run_docker_compose() {
        docker compose -f "$DOCKER_COMPOSE_FILE" down || true
        docker compose -f "$DOCKER_COMPOSE_FILE" up -d
        docker compose -f "$DOCKER_COMPOSE_FILE" ps
}

main() {
        echo "=================================================="
        echo "          CYBERSIO AUTOMATED SETUP"
        echo "=================================================="

        check_root_user

        # Ask for configuration type first
        ask_configuration_type

        install_docker_if_requested

        if ask_yes_no "Do you want to load Docker images"; then
                load_images_from_directory
        fi

        # Collect hostnames or IPs based on mode
        if [[ "$USE_IPS" == true ]]; then
                collect_ips
        else
                collect_hostnames
        fi

        # Update /etc/hosts only in hostname mode
        update_etc_hosts

        # Continue with other configurations
        collect_db_hosts

        # Both HA nodes' frontend/gateway URLs for ALLOWED_ORIGINS
        configure_allowed_origins

        configure_rbac_backend
        configure_api_gateway_db
        configure_auth_v2
        configure_iam_base_url
        configure_iam_realms
        configure_aisoc_url
        configure_service_urls
        configure_gateway_features
        configure_smtp
        configure_itsm
        configure_notification_engine
        configure_siem_indexer

        # AI-SOC Configuration
        configure_ai_soc

        # LDAP Configuration
        configure_ldap

        replace_compose_values
        generate_certificate
        run_db_if_requested
        run_microfrontends_generator
        replace_microfrontends_values
        run_docker_compose

        echo ""
        echo "=================================================="
        echo "          SETUP COMPLETED SUCCESSFULLY"
        echo "=================================================="
        echo ""
}

main "$@"
