#!/usr/bin/env bash
set -euo pipefail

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
DEFAULT_IAM_CLIENT_SECRETS_MASTER="xj3m0tfTzTQ8JQWsGqFgIQWx94UHmTHj"
DEFAULT_IAM_CLIENT_SECRETS_HR="OVPOCunhwmCcr3QzPIfUyHkZ9oIcpo6I"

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

# SMTP Configuration
SMTP_SERVICE=""
SMTP_SERVICE_PORT=""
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

DB_HOST_ARRAY=""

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

        # Set default hostnames first
        for key in "${!DEFAULT_HOSTNAMES[@]}"; do
                HOSTNAMES["$key"]="${DEFAULT_HOSTNAMES[$key]}"
        done

        # Collect hostnames
        for entry in "${host_keys[@]}"; do
                key="${entry%%:*}"
                display_name="${entry##*:}"

                echo "--- ${display_name} ---"
                read -r -p "Enter ${display_name} hostname [${HOSTNAMES[$key]}]: " input_host
                [[ -n "$input_host" ]] && HOSTNAMES["$key"]="$input_host"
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

configure_iam_base_url() {
        echo ""
        echo "=================================================="
        echo "          IAM BASE URL CONFIGURATION"
        echo "=================================================="

        local iam_host=""
        if [[ "$USE_IPS" == true ]]; then
                iam_host=$(get_ip_value "iamcore")
                if [[ -z "$iam_host" ]]; then
                        echo "Warning: IAM-CORE IP not set. Using default URL."
                        iam_host="localhost"
                fi
        else
                iam_host="${HOSTNAMES[iamcore]}"
        fi

        if ask_yes_no "Do you want to configure IAM Base URL"; then
                IAM_BASE_URL=$(ask_with_default "IAM Base URL" "https://${iam_host}:6002")
        else
                IAM_BASE_URL="https://${iam_host}:6002"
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

                        if [[ "$realm_name" == "master" ]]; then
                                default_secret="$DEFAULT_IAM_CLIENT_SECRETS_MASTER"
                                client_secret=$(ask_with_default "Client Secret for realm '$realm_name'" "$default_secret")
                        elif [[ "$realm_name" == "hr" ]]; then
                                default_secret="$DEFAULT_IAM_CLIENT_SECRETS_HR"
                                client_secret=$(ask_with_default "Client Secret for realm '$realm_name'" "$default_secret")
                        else
                                random_secret=$(openssl rand -base64 32 | tr -d '=' | cut -c1-32)
                                client_secret=$(ask_with_default "Client Secret for realm '$realm_name'" "$random_secret")
                        fi

                        default_label="${realm_name^}"
                        label=$(ask_with_default "Label for realm '$realm_name' (display name)" "$default_label")

                        IAM_REALMS+=("$realm_name")
                        IAM_REALM_LABELS["$realm_name"]="$label"
                        IAM_REALM_CLIENTS["$realm_name"]="{\"clientId\":\"$client_id\",\"clientSecret\":\"$client_secret\",\"redirectUri\":\"https://${cybersio_host}:9007/api/auth/sso/tbiam/callback\"}"

                        echo "Realm '$realm_name' configured with client ID: $client_id"
                done
        else
                IAM_REALMS=("master" "hr")
                IAM_REALM_LABELS=(["master"]="Master" ["hr"]="HR")
                IAM_REALM_CLIENTS=(
                        ["master"]="{\"clientId\":\"cybersio1\",\"clientSecret\":\"$DEFAULT_IAM_CLIENT_SECRETS_MASTER\",\"redirectUri\":\"https://${cybersio_host}:9007/api/auth/sso/tbiam/callback\"}"
                        ["hr"]="{\"clientId\":\"cybersio1\",\"clientSecret\":\"$DEFAULT_IAM_CLIENT_SECRETS_HR\",\"redirectUri\":\"https://${cybersio_host}:9007/api/auth/sso/tbiam/callback\"}"
                )
        fi

        echo ""
        echo "=================================================="
        echo "          CONFIGURED IAM REALMS"
        echo "=================================================="
        for realm in "${IAM_REALMS[@]}"; do
                echo "Realm: $realm"
                echo "  Label: ${IAM_REALM_LABELS[$realm]}"
                echo "  Client: ${IAM_REALM_CLIENTS[$realm]}"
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
                echo "Warning: No AISOC IP provided. Using default."
                AISOC_SERVICE_URLS=("https://aisoc.tech-bridge.biz:9010")
        fi

        echo "AISOC URL configured: ${AISOC_SERVICE_URLS[0]}"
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

                if [[ "$url" =~ ^https?:// ]]; then
                        echo "$url"
                else
                        echo "https://${url}:${default_port}"
                fi
        }

        get_default_urls() {
                local key1="$1"
                local key2="$2"
                local port="$3"
                local default=""

                if [[ "$USE_IPS" == true ]]; then
                        local ip1=$(get_ip_value "$key1")
                        local ip2=$(get_ip_value "$key2")
                        if [[ -n "$ip1" ]]; then
                                default="https://${ip1}:${port}"
                        fi
                        if [[ -n "$ip2" ]]; then
                                if [[ -n "$default" ]]; then
                                        default="${default},https://${ip2}:${port}"
                                else
                                        default="https://${ip2}:${port}"
                                fi
                        fi
                else
                        if [[ -n "${HOSTNAMES[$key1]:-}" ]]; then
                                default="https://${HOSTNAMES[$key1]}:${port}"
                        fi
                        if [[ -n "${HOSTNAMES[$key2]:-}" ]]; then
                                if [[ -n "$default" ]]; then
                                        default="${default},https://${HOSTNAMES[$key2]}:${port}"
                                else
                                        default="https://${HOSTNAMES[$key2]}:${port}"
                                fi
                        fi
                fi
                echo "$default"
        }

        if ask_yes_no "Do you want to configure Service URLs"; then
                # RBAC Service URLs
                echo ""
                echo "RBAC Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:9006"

                local default_rbac=$(get_default_urls "tbrbac1" "tbrbac2" "9006")
                read -r -p "RBAC URLs [$default_rbac]: " input_val
                input_val="${input_val:-$default_rbac}"

                RBAC_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "9006")
                                if [[ -n "$formatted" ]]; then
                                        RBAC_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # SIEM Service URLs
                echo ""
                echo "SIEM Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:8002"

                local default_siem=$(get_default_urls "tbsiem1" "tbsiem2" "8002")
                read -r -p "SIEM URLs [$default_siem]: " input_val
                input_val="${input_val:-$default_siem}"

                SIEM_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "8002")
                                if [[ -n "$formatted" ]]; then
                                        SIEM_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # PAM Service URLs
                echo ""
                echo "PAM Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:4002"

                local default_pam=$(get_default_urls "tbpam1" "tbpam2" "4002")
                read -r -p "PAM URLs [$default_pam]: " input_val
                input_val="${input_val:-$default_pam}"

                PAM_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "4002")
                                if [[ -n "$formatted" ]]; then
                                        PAM_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # SYSLOG Service URLs
                echo ""
                echo "SYSLOG Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:8004"

                local default_syslog=$(get_default_urls "tbsyslog1" "tbsyslog2" "8004")
                read -r -p "SYSLOG URLs [$default_syslog]: " input_val
                input_val="${input_val:-$default_syslog}"

                SYSLOG_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "8004")
                                if [[ -n "$formatted" ]]; then
                                        SYSLOG_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # IAM Service URLs
                echo ""
                echo "IAM Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:9001"

                local default_iam=$(get_default_urls "tbiamcybersio1" "tbiamcybersio2" "9001")
                read -r -p "IAM URLs [$default_iam]: " input_val
                input_val="${input_val:-$default_iam}"

                IAM_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "9001")
                                if [[ -n "$formatted" ]]; then
                                        IAM_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # UEBA Service URLs
                echo ""
                echo "UEBA Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:7001"

                local default_ueba=$(get_default_urls "tbueba1" "tbueba2" "7001")
                read -r -p "UEBA URLs [$default_ueba]: " input_val
                input_val="${input_val:-$default_ueba}"

                UEBA_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "7001")
                                if [[ -n "$formatted" ]]; then
                                        UEBA_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # PATCH Service URLs
                echo ""
                echo "PATCH Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:2003"

                local default_patch=$(get_default_urls "tbpatch1" "tbpatch2" "2003")
                read -r -p "PATCH URLs [$default_patch]: " input_val
                input_val="${input_val:-$default_patch}"

                PATCH_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "2003")
                                if [[ -n "$formatted" ]]; then
                                        PATCH_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # VA Service URLs
                echo ""
                echo "VA Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:3001"

                local default_va=$(get_default_urls "tbva1" "tbva2" "3001")
                read -r -p "VA URLs [$default_va]: " input_val
                input_val="${input_val:-$default_va}"

                VA_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "3001")
                                if [[ -n "$formatted" ]]; then
                                        VA_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # NAC Service URLs
                echo ""
                echo "NAC Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:1002"

                local default_nac=$(get_default_urls "tbnac1" "tbnac2" "1002")
                read -r -p "NAC URLs [$default_nac]: " input_val
                input_val="${input_val:-$default_nac}"

                NAC_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "1002")
                                if [[ -n "$formatted" ]]; then
                                        NAC_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # CHATBOT Service URLs
                echo ""
                echo "CHATBOT Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:9009"

                local default_chatbot=$(get_default_urls "tbchatbot1" "tbchatbot2" "9009")
                read -r -p "CHATBOT URLs [$default_chatbot]: " input_val
                input_val="${input_val:-$default_chatbot}"

                CHATBOT_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "9009")
                                if [[ -n "$formatted" ]]; then
                                        CHATBOT_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # SOAR Service URLs
                echo ""
                echo "SOAR Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:5001"

                local default_soar=$(get_default_urls "tbsoar1" "tbsoar2" "5001")
                read -r -p "SOAR URLs [$default_soar]: " input_val
                input_val="${input_val:-$default_soar}"

                SOAR_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "5001")
                                if [[ -n "$formatted" ]]; then
                                        SOAR_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # CONNECTOR Service URLs
                echo ""
                echo "CONNECTOR Service URLs (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:8006"

                local default_connector=$(get_default_urls "tbconnector1" "tbconnector2" "8006")
                read -r -p "CONNECTOR URLs [$default_connector]: " input_val
                input_val="${input_val:-$default_connector}"

                CONNECTOR_SERVICE_URLS=()
                if [[ -n "$input_val" ]]; then
                        IFS=',' read -ra url_array <<< "$input_val"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "8006")
                                if [[ -n "$formatted" ]]; then
                                        CONNECTOR_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi

                # LOG FORWARDING Service URL
                echo ""
                echo "LOG FORWARDING Service URL (comma-separated - you can enter IPs/hostnames or full URLs):"
                echo "Example: 192.168.1.10 OR https://192.168.1.10:8007"

                local log_forwarding_input=""
                if [[ "$USE_IPS" == true ]]; then
                        local syslog_forwarder_ip=$(get_ip_value "tbsyslogforwarder")
                        if [[ -n "$syslog_forwarder_ip" ]]; then
                                default_log_forwarding="https://${syslog_forwarder_ip}:8007"
                        else
                                default_log_forwarding=""
                        fi
                else
                        if [[ -n "${HOSTNAMES[tbsyslogforwarder]:-}" ]]; then
                                default_log_forwarding="https://${HOSTNAMES[tbsyslogforwarder]}:8007"
                        else
                                default_log_forwarding=""
                        fi
                fi

                if [[ -n "$default_log_forwarding" ]]; then
                        read -r -p "LOG FORWARDING URL [$default_log_forwarding]: " log_forwarding_input
                        log_forwarding_input="${log_forwarding_input:-$default_log_forwarding}"
                else
                        read -r -p "LOG FORWARDING URL: " log_forwarding_input
                fi

                LOG_FORWARDING_SERVICE_URLS=()
                if [[ -n "$log_forwarding_input" ]]; then
                        IFS=',' read -ra url_array <<< "$log_forwarding_input"
                        for url in "${url_array[@]}"; do
                                local formatted=$(format_url "$url" "8007")
                                if [[ -n "$formatted" ]]; then
                                        LOG_FORWARDING_SERVICE_URLS+=("$formatted")
                                fi
                        done
                fi
        else
                # Set default values based on mode
                if [[ "$USE_IPS" == true ]]; then
                        RBAC_SERVICE_URLS=()
                        SIEM_SERVICE_URLS=()
                        PAM_SERVICE_URLS=()
                        SYSLOG_SERVICE_URLS=()
                        IAM_SERVICE_URLS=()
                        UEBA_SERVICE_URLS=()
                        PATCH_SERVICE_URLS=()
                        VA_SERVICE_URLS=()
                        NAC_SERVICE_URLS=()
                        CHATBOT_SERVICE_URLS=()
                        SOAR_SERVICE_URLS=()
                        CONNECTOR_SERVICE_URLS=()
                        LOG_FORWARDING_SERVICE_URLS=()

                        local rbac1_ip=$(get_ip_value "tbrbac1")
                        local rbac2_ip=$(get_ip_value "tbrbac2")
                        [[ -n "$rbac1_ip" ]] && RBAC_SERVICE_URLS+=("https://${rbac1_ip}:9006")
                        [[ -n "$rbac2_ip" ]] && RBAC_SERVICE_URLS+=("https://${rbac2_ip}:9006")

                        local siem1_ip=$(get_ip_value "tbsiem1")
                        local siem2_ip=$(get_ip_value "tbsiem2")
                        [[ -n "$siem1_ip" ]] && SIEM_SERVICE_URLS+=("https://${siem1_ip}:8002")
                        [[ -n "$siem2_ip" ]] && SIEM_SERVICE_URLS+=("https://${siem2_ip}:8002")

                        local pam1_ip=$(get_ip_value "tbpam1")
                        local pam2_ip=$(get_ip_value "tbpam2")
                        [[ -n "$pam1_ip" ]] && PAM_SERVICE_URLS+=("https://${pam1_ip}:4002")
                        [[ -n "$pam2_ip" ]] && PAM_SERVICE_URLS+=("https://${pam2_ip}:4002")

                        local syslog1_ip=$(get_ip_value "tbsyslog1")
                        local syslog2_ip=$(get_ip_value "tbsyslog2")
                        [[ -n "$syslog1_ip" ]] && SYSLOG_SERVICE_URLS+=("https://${syslog1_ip}:8004")
                        [[ -n "$syslog2_ip" ]] && SYSLOG_SERVICE_URLS+=("https://${syslog2_ip}:8004")

                        local iam1_ip=$(get_ip_value "tbiamcybersio1")
                        local iam2_ip=$(get_ip_value "tbiamcybersio2")
                        [[ -n "$iam1_ip" ]] && IAM_SERVICE_URLS+=("https://${iam1_ip}:9001")
                        [[ -n "$iam2_ip" ]] && IAM_SERVICE_URLS+=("https://${iam2_ip}:9001")

                        local ueba1_ip=$(get_ip_value "tbueba1")
                        local ueba2_ip=$(get_ip_value "tbueba2")
                        [[ -n "$ueba1_ip" ]] && UEBA_SERVICE_URLS+=("https://${ueba1_ip}:7001")
                        [[ -n "$ueba2_ip" ]] && UEBA_SERVICE_URLS+=("https://${ueba2_ip}:7001")

                        local patch1_ip=$(get_ip_value "tbpatch1")
                        local patch2_ip=$(get_ip_value "tbpatch2")
                        [[ -n "$patch1_ip" ]] && PATCH_SERVICE_URLS+=("https://${patch1_ip}:2003")
                        [[ -n "$patch2_ip" ]] && PATCH_SERVICE_URLS+=("https://${patch2_ip}:2003")

                        local va1_ip=$(get_ip_value "tbva1")
                        local va2_ip=$(get_ip_value "tbva2")
                        [[ -n "$va1_ip" ]] && VA_SERVICE_URLS+=("https://${va1_ip}:3001")
                        [[ -n "$va2_ip" ]] && VA_SERVICE_URLS+=("https://${va2_ip}:3001")

                        local nac1_ip=$(get_ip_value "tbnac1")
                        local nac2_ip=$(get_ip_value "tbnac2")
                        [[ -n "$nac1_ip" ]] && NAC_SERVICE_URLS+=("https://${nac1_ip}:1002")
                        [[ -n "$nac2_ip" ]] && NAC_SERVICE_URLS+=("https://${nac2_ip}:1002")

                        local chatbot1_ip=$(get_ip_value "tbchatbot1")
                        local chatbot2_ip=$(get_ip_value "tbchatbot2")
                        [[ -n "$chatbot1_ip" ]] && CHATBOT_SERVICE_URLS+=("https://${chatbot1_ip}:9009")
                        [[ -n "$chatbot2_ip" ]] && CHATBOT_SERVICE_URLS+=("https://${chatbot2_ip}:9009")

                        local soar1_ip=$(get_ip_value "tbsoar1")
                        local soar2_ip=$(get_ip_value "tbsoar2")
                        [[ -n "$soar1_ip" ]] && SOAR_SERVICE_URLS+=("https://${soar1_ip}:5001")
                        [[ -n "$soar2_ip" ]] && SOAR_SERVICE_URLS+=("https://${soar2_ip}:5001")

                        local connector1_ip=$(get_ip_value "tbconnector1")
                        local connector2_ip=$(get_ip_value "tbconnector2")
                        [[ -n "$connector1_ip" ]] && CONNECTOR_SERVICE_URLS+=("https://${connector1_ip}:8006")
                        [[ -n "$connector2_ip" ]] && CONNECTOR_SERVICE_URLS+=("https://${connector2_ip}:8006")

                        local log_forwarder_ip=$(get_ip_value "tbsyslogforwarder")
                        [[ -n "$log_forwarder_ip" ]] && LOG_FORWARDING_SERVICE_URLS+=("https://${log_forwarder_ip}:8007")
                else
                        RBAC_SERVICE_URLS=("https://${HOSTNAMES[tbrbac1]}:9006" "https://${HOSTNAMES[tbrbac2]}:9006")
                        SIEM_SERVICE_URLS=("https://${HOSTNAMES[tbsiem1]}:8002" "https://${HOSTNAMES[tbsiem2]}:8002")
                        PAM_SERVICE_URLS=("https://${HOSTNAMES[tbpam1]}:4002" "https://${HOSTNAMES[tbpam2]}:4002")
                        SYSLOG_SERVICE_URLS=("https://${HOSTNAMES[tbsyslog1]}:8004" "https://${HOSTNAMES[tbsyslog2]}:8004")
                        IAM_SERVICE_URLS=("https://${HOSTNAMES[tbiamcybersio1]}:9001" "https://${HOSTNAMES[tbiamcybersio2]}:9001")
                        UEBA_SERVICE_URLS=("https://${HOSTNAMES[tbueba1]}:7001" "https://${HOSTNAMES[tbueba2]}:7001")
                        PATCH_SERVICE_URLS=("https://${HOSTNAMES[tbpatch1]}:2003" "https://${HOSTNAMES[tbpatch2]}:2003")
                        VA_SERVICE_URLS=("https://${HOSTNAMES[tbva1]}:3001" "https://${HOSTNAMES[tbva2]}:3001")
                        NAC_SERVICE_URLS=("https://${HOSTNAMES[tbnac1]}:1002" "https://${HOSTNAMES[tbnac2]}:1002")
                        CHATBOT_SERVICE_URLS=("https://${HOSTNAMES[tbchatbot1]}:9009" "https://${HOSTNAMES[tbchatbot2]}:9009")
                        SOAR_SERVICE_URLS=("https://${HOSTNAMES[tbsoar1]}:5001" "https://${HOSTNAMES[tbsoar2]}:5001")
                        CONNECTOR_SERVICE_URLS=("https://${HOSTNAMES[tbconnector1]}:8006" "https://${HOSTNAMES[tbconnector2]}:8006")
                        LOG_FORWARDING_SERVICE_URLS=("https://${HOSTNAMES[tbsyslogforwarder]}:8007")
                fi
        fi

        # Display configured URLs for verification
        echo ""
        echo "=================================================="
        echo "          CONFIGURED SERVICE URLS"
        echo "=================================================="
        [[ ${#RBAC_SERVICE_URLS[@]} -gt 0 ]] && echo "RBAC: ${RBAC_SERVICE_URLS[*]}"
        [[ ${#SIEM_SERVICE_URLS[@]} -gt 0 ]] && echo "SIEM: ${SIEM_SERVICE_URLS[*]}"
        [[ ${#PAM_SERVICE_URLS[@]} -gt 0 ]] && echo "PAM: ${PAM_SERVICE_URLS[*]}"
        [[ ${#SYSLOG_SERVICE_URLS[@]} -gt 0 ]] && echo "SYSLOG: ${SYSLOG_SERVICE_URLS[*]}"
        [[ ${#IAM_SERVICE_URLS[@]} -gt 0 ]] && echo "IAM: ${IAM_SERVICE_URLS[*]}"
        [[ ${#UEBA_SERVICE_URLS[@]} -gt 0 ]] && echo "UEBA: ${UEBA_SERVICE_URLS[*]}"
        [[ ${#PATCH_SERVICE_URLS[@]} -gt 0 ]] && echo "PATCH: ${PATCH_SERVICE_URLS[*]}"
        [[ ${#VA_SERVICE_URLS[@]} -gt 0 ]] && echo "VA: ${VA_SERVICE_URLS[*]}"
        [[ ${#NAC_SERVICE_URLS[@]} -gt 0 ]] && echo "NAC: ${NAC_SERVICE_URLS[*]}"
        [[ ${#CHATBOT_SERVICE_URLS[@]} -gt 0 ]] && echo "CHATBOT: ${CHATBOT_SERVICE_URLS[*]}"
        [[ ${#SOAR_SERVICE_URLS[@]} -gt 0 ]] && echo "SOAR: ${SOAR_SERVICE_URLS[*]}"
        [[ ${#CONNECTOR_SERVICE_URLS[@]} -gt 0 ]] && echo "CONNECTOR: ${CONNECTOR_SERVICE_URLS[*]}"
        [[ ${#AISOC_SERVICE_URLS[@]} -gt 0 ]] && echo "AISOC: ${AISOC_SERVICE_URLS[*]}"
        [[ ${#LOG_FORWARDING_SERVICE_URLS[@]} -gt 0 ]] && echo "LOG FORWARDING: ${LOG_FORWARDING_SERVICE_URLS[*]}"
        echo ""
}

configure_smtp() {
        echo ""
        echo "=================================================="
        echo "          SMTP CONFIGURATION"
        echo "=================================================="

        if ask_yes_no "Do you want to configure SMTP settings"; then
                SMTP_SERVICE=$(ask_with_default "SMTP Server" "smtp.office365.com")
                SMTP_SERVICE_PORT=$(ask_with_default "SMTP Port" "587")
                SMTP_PASSWORD=$(ask_with_default "SMTP Password" "yxhqndzxsnmzbcjn")
                SMTP_SENDER_EMAIL=$(ask_with_default "Sender Email" "support.tkt@tech-bridge.biz")
                ALERT_RECIPIENT_EMAIL=$(ask_with_default "Alert Recipient Email" "")
                LICENSE_EMAIL=$(ask_with_default "License Email" "himanshu.verma@tech-bridge.biz")
        else
                SMTP_SERVICE="smtp.office365.com"
                SMTP_SERVICE_PORT="587"
                SMTP_PASSWORD="yxhqndzxsnmzbcjn"
                SMTP_SENDER_EMAIL="support.tkt@tech-bridge.biz"
                ALERT_RECIPIENT_EMAIL=""
                LICENSE_EMAIL="himanshu.verma@tech-bridge.biz"
        fi
}

configure_itsm() {
        echo ""
        echo "=================================================="
        echo "          ITSM INTEGRATION CONFIGURATION"
        echo "=================================================="

        if ask_yes_no "Do you want to configure ITSM integration"; then
                ITSM_BASE_URL=$(ask_with_default "ITSM Base URL" "https://192.168.3.160")
                ITSM_USERNAME=$(ask_with_default "ITSM Username" "admin")
                ITSM_PASSWORD=$(ask_with_default "ITSM Password" "Admin@123#")
                ITSM_ORG_ID=$(ask_with_default "ITSM Org ID" "1")
                ITSM_SERVICE_ID=$(ask_with_default "ITSM Service ID" "1")
                ITSM_SERVICESUBCATEGORY_ID=$(ask_with_default "ITSM Service Subcategory ID" "2")
                ITSM_FUNCTIONALCI_ID=$(ask_with_default "ITSM Functional CI ID" "ADC")
                ITSM_SERVICE_FAMILY_ID=$(ask_with_default "ITSM Service Family ID" "14")
        else
                ITSM_BASE_URL="https://192.168.3.160"
                ITSM_USERNAME="admin"
                ITSM_PASSWORD="Admin@123#"
                ITSM_ORG_ID="1"
                ITSM_SERVICE_ID="1"
                ITSM_SERVICESUBCATEGORY_ID="2"
                ITSM_FUNCTIONALCI_ID="ADC"
                ITSM_SERVICE_FAMILY_ID="14"
        fi
}

configure_notification_engine() {
        echo ""
        echo "=================================================="
        echo "          NOTIFICATION ENGINE CONFIGURATION"
        echo "=================================================="

        if ask_yes_no "Do you want to configure Notification Engine URL"; then
                NOTIFICATION_ENGINE_BASE_URL=$(ask_with_default "Notification Engine Base URL" "https://192.168.0.34:9443")
        else
                NOTIFICATION_ENGINE_BASE_URL="https://192.168.0.34:9443"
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
                # OpenSearch URL
                local default_opensearch_url="[\"https://192.168.0.191:9200\"]"
                OPENSEARCH_URL=$(ask_with_default "OpenSearch URL (JSON array format)" "$default_opensearch_url")

                # OpenSearch credentials
                OPENSEARCH_USERNAME=$(ask_with_default "OpenSearch Username" "admin")
                OPENSEARCH_PASSWORD=$(ask_with_default "OpenSearch Password" "admin")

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
                # Set defaults
                OPENSEARCH_URL="[\"https://192.168.0.191:9200\"]"
                OPENSEARCH_USERNAME="admin"
                OPENSEARCH_PASSWORD="admin"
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
                        ((role_mapping_counter++))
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
                local ldap_bind_password=$(ask_with_default "Bind Password" "Admin@123")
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
                        sed -i "s|ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=http://localhost:*,http://localhost:3000,http://localhost:9007,http://localhost:9000,https://${cybersio_ip}:9000,https://${cybersio_ip}:9007|g" "$DOCKER_COMPOSE_FILE"

                        # AI-SOC HOST_IP and ALLOWED_ORIGINS
                        sed -i "s|HOST_IP=cybersio1.tech-bridge.biz|HOST_IP=${cybersio_ip}|g" "$DOCKER_COMPOSE_FILE"
                        sed -i "s|ALLOWED_ORIGINS=http://localhost:*,http://localhost:3000,http://localhost:9010,https://cybersio1.tech-bridge.biz:9010|ALLOWED_ORIGINS=http://localhost:*,http://localhost:3000,http://localhost:9010,https://${cybersio_ip}:9010|g" "$DOCKER_COMPOSE_FILE"
                fi
        else
                # Replace hostnames
                for key in "${!DEFAULT_HOSTNAMES[@]}"; do
                        local old_host="${DEFAULT_HOSTNAMES[$key]}"
                        local new_host="${HOSTNAMES[$key]}"
                        sed -i "s|$old_host|$new_host|g" "$DOCKER_COMPOSE_FILE"
                done

                # Core URLs - Hostname mode
                sed -i "s|HOST_IP=.*|HOST_IP=${HOSTNAMES[cybersio]}|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|MAIN_BACKEND_URL=.*|MAIN_BACKEND_URL=https://${HOSTNAMES[cybersio]}:9007|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|FRONTEND_URL=.*|FRONTEND_URL=https://${HOSTNAMES[cybersio]}:9000|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|PUBLIC_API_BASE_URL=.*|PUBLIC_API_BASE_URL=https://${HOSTNAMES[cybersio]}:9007|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|IAM_REDIRECT_URI=.*|IAM_REDIRECT_URI=https://${HOSTNAMES[cybersio]}:9000/auth/callback|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|IAM_REDIRECT_URI_ALLOWLIST=.*|IAM_REDIRECT_URI_ALLOWLIST=https://${HOSTNAMES[cybersio]}:9007/api/auth/sso/tbiam/callback|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|IAM_POST_LOGIN_REDIRECT=.*|IAM_POST_LOGIN_REDIRECT=https://${HOSTNAMES[cybersio]}:9000/sso-callback|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=http://localhost:*,http://localhost:3000,http://localhost:9007,http://localhost:9000,https://${HOSTNAMES[cybersio]}:9000,https://${HOSTNAMES[cybersio]}:9007|g" "$DOCKER_COMPOSE_FILE"

                # AI-SOC HOST_IP and ALLOWED_ORIGINS
                sed -i "s|HOST_IP=cybersio1.tech-bridge.biz|HOST_IP=${HOSTNAMES[cybersio]}|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|ALLOWED_ORIGINS=http://localhost:*,http://localhost:3000,http://localhost:9010,https://cybersio1.tech-bridge.biz:9010|ALLOWED_ORIGINS=http://localhost:*,http://localhost:3000,http://localhost:9010,https://${HOSTNAMES[cybersio]}:9010|g" "$DOCKER_COMPOSE_FILE"
        fi

        # Replace DB arrays
        if [[ -n "$DB_HOST_ARRAY" && "$DB_HOST_ARRAY" != "[]" ]]; then
                sed -i "s|DB_HOST=\[.*\]|DB_HOST=$DB_HOST_ARRAY|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|PGHOST=\[.*\]|PGHOST=$DB_HOST_ARRAY|g" "$DOCKER_COMPOSE_FILE"
        fi

        # IAM Base URL
        if [[ -n "$IAM_BASE_URL" ]]; then
                sed -i "s|IAM_BASE_URL=.*|IAM_BASE_URL=$IAM_BASE_URL|g" "$DOCKER_COMPOSE_FILE"
        fi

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
                sed -i "s|IAM_REALM_CLIENTS=.*|IAM_REALM_CLIENTS=$clients_json|g" "$DOCKER_COMPOSE_FILE"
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

        # API Gateway DB
        if [[ -n "$API_DB_USER" ]]; then
                sed -i "s|PGUSER=.*|PGUSER=$API_DB_USER|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|PGPASSWORD=.*|PGPASSWORD=$API_DB_PASSWORD|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|PGDATABASE=.*|PGDATABASE=$API_DB_NAME|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|PGPORT=.*|PGPORT=$API_DB_PORT|g" "$DOCKER_COMPOSE_FILE"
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
        )

        for env_var in "${!service_env_map[@]}"; do
                local array_var="${service_env_map[$env_var]}"
                if [[ -n "$array_var" ]]; then
                        local -n urls="$array_var"
                        if [[ ${#urls[@]} -gt 0 ]]; then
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

                                # Only replace if we have valid URLs
                                if [[ "$urls_str" != "[]" ]]; then
                                        sed -i "s|${env_var}=\[.*\]|${env_var}=${urls_str}|g" "$DOCKER_COMPOSE_FILE"
                                fi
                        fi
                fi
        done

        # SMTP
        if [[ -n "$SMTP_SERVICE" ]]; then
                sed -i "s|SMTP_SERVICE=.*|SMTP_SERVICE=$SMTP_SERVICE|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|SMTP_SERVICE_PORT=.*|SMTP_SERVICE_PORT=$SMTP_SERVICE_PORT|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|SMTP_PASSWORD=.*|SMTP_PASSWORD=$SMTP_PASSWORD|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|SMTP_SENDER_EMAIL=.*|SMTP_SENDER_EMAIL=$SMTP_SENDER_EMAIL|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|ALERT_RECIPIENT_EMAIL=.*|ALERT_RECIPIENT_EMAIL=$ALERT_RECIPIENT_EMAIL|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|LICENSE_EMAIL=.*|LICENSE_EMAIL=$LICENSE_EMAIL|g" "$DOCKER_COMPOSE_FILE"
        fi

        # ITSM
        if [[ -n "$ITSM_BASE_URL" ]]; then
                sed -i "s|ITSM_BASE_URL=.*|ITSM_BASE_URL=$ITSM_BASE_URL|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|TBITSM_USERNAME=.*|TBITSM_USERNAME=$ITSM_USERNAME|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|TBITSM_PASSWORD=.*|TBITSM_PASSWORD=$ITSM_PASSWORD|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|TBITSM_ORG_ID=.*|TBITSM_ORG_ID=$ITSM_ORG_ID|g" "$DOCKER_COMPOSE_FILE"
                sed -i "s|TBITSM_SERVICE_ID=.*|TBITSM_SERVICE_ID=$ITSM_SERVICE_ID|g" "$DOCKER_COMPOSE_FILE"
        fi

        # Notification Engine
        if [[ -n "$NOTIFICATION_ENGINE_BASE_URL" ]]; then
                sed -i "s|NOTIFICATION_ENGINE_BASE_URL=.*|NOTIFICATION_ENGINE_BASE_URL=$NOTIFICATION_ENGINE_BASE_URL|g" "$DOCKER_COMPOSE_FILE"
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

        # OpenSearch Configuration
        if [[ -n "$OPENSEARCH_URL" ]]; then
                sed -i "s|OPENSEARCH_URL=\[.*\]|OPENSEARCH_URL=$OPENSEARCH_URL|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$OPENSEARCH_USERNAME" ]]; then
                sed -i "s|OPENSEARCH_USERNAME=.*|OPENSEARCH_USERNAME=$OPENSEARCH_USERNAME|g" "$DOCKER_COMPOSE_FILE"
        fi

        if [[ -n "$OPENSEARCH_PASSWORD" ]]; then
                sed -i "s|OPENSEARCH_PASSWORD=.*|OPENSEARCH_PASSWORD=$OPENSEARCH_PASSWORD|g" "$DOCKER_COMPOSE_FILE"
        fi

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
                        local new_host="${HOSTNAMES[$key]}"
                        sed -i "s|$old_host|$new_host|g" "$MICROFRONTENDS_FILE"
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

        configure_rbac_backend
        configure_api_gateway_db
        configure_iam_base_url
        configure_iam_realms
        configure_aisoc_url
        configure_service_urls
        configure_smtp
        configure_itsm
        configure_notification_engine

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
