#!/bin/bash

# Force stdin to be the terminal
exec < /dev/tty

echo "=== Microfrontends Configuration Generator ==="

# -------------------------------
# Helper Function
# -------------------------------
get_input() {
    local PROMPT="$1"
    local DEFAULT_VALUE="$2"
    local USER_INPUT

    if [ -n "$DEFAULT_VALUE" ]; then
        read -p "$PROMPT [$DEFAULT_VALUE]: " USER_INPUT
        echo "${USER_INPUT:-$DEFAULT_VALUE}"
    else
        read -p "$PROMPT: " USER_INPUT
        echo "$USER_INPUT"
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
    local PROMPT="$1"
    local DEFAULT_VALUE="$2"
    local IP=""

    while true; do
        if [ -n "$DEFAULT_VALUE" ]; then
            read -p "$PROMPT [$DEFAULT_VALUE]: " IP
            IP="${IP:-$DEFAULT_VALUE}"
        else
            read -p "$PROMPT (press Enter to skip): " IP
        fi

        IP=$(echo "$IP" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/\r$//')

        if [ -z "$IP" ]; then
            echo ""
            return 0
        fi

        if validate_ip "$IP"; then
            echo "$IP"
            return 0
        else
            echo "Error: Invalid IP format. Please enter a valid IP address (e.g., 192.168.1.10). Press Enter to skip."
        fi
    done
}

# -------------------------------
# Ask user for configuration type
# -------------------------------
echo ""
echo "=================================================="
echo "          CONFIGURATION TYPE SELECTION"
echo "=================================================="
echo ""
echo "Select the type of configuration you want to use:"
echo "  1) Hostnames (e.g., cybersio.tech-bridge.biz)"
echo "  2) IP Addresses (e.g., 192.168.1.10)"
echo ""
read -p "Enter your choice (1 or 2): " CONFIG_TYPE

case "$CONFIG_TYPE" in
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

# -------------------------------
# Set defaults and collect input based on configuration type
# -------------------------------
if [ "$USE_IPS" = true ]; then
    # IP mode - all empty, user can skip
    echo "=== Enter primary IP for each service ==="
    echo "Press Enter without typing anything to skip entering an IP."
    echo ""

    CYBERSIO_HOST=$(get_ip_input "Enter Cybersio IP" "")
    SIEM_HOST=$(get_ip_input "Enter tbSIEM IP" "")
    PAM_HOST=$(get_ip_input "Enter tbPAM IP" "")
    VA_HOST=$(get_ip_input "Enter tbVA IP" "")
    UEBA_HOST=$(get_ip_input "Enter tbUEBA IP" "")
    SYSLOG_HOST=$(get_ip_input "Enter tbSyslog IP" "")
    IAM_HOST=$(get_ip_input "Enter tbIAM IP" "")
    PAMLUNA_HOST=$(get_ip_input "Enter tbPAMLuna IP" "")
    NAC_HOST=$(get_ip_input "Enter tbNAC IP" "")
    SOAR_HOST=$(get_ip_input "Enter tbSOAR IP" "")
    PATCH_HOST=$(get_ip_input "Enter tbPatch IP" "")
    CHATBOT_HOST=$(get_ip_input "Enter Chatbot IP" "")
    SSO_HOST=$(get_ip_input "Enter SSO IP" "")

    echo ""
    echo "=== Enter secondary IP for each service (for high availability) ==="
    echo "Press Enter without typing anything to skip entering an IP."
    echo ""

    SIEM_HOST_SEC=$(get_ip_input "Enter tbSIEM secondary IP" "")
    PAM_HOST_SEC=$(get_ip_input "Enter tbPAM secondary IP" "")
    VA_HOST_SEC=$(get_ip_input "Enter tbVA secondary IP" "")
    UEBA_HOST_SEC=$(get_ip_input "Enter tbUEBA secondary IP" "")
    SYSLOG_HOST_SEC=$(get_ip_input "Enter tbSyslog secondary IP" "")
    IAM_HOST_SEC=$(get_ip_input "Enter tbIAM secondary IP" "")
    PAMLUNA_HOST_SEC=$(get_ip_input "Enter tbPAMLuna secondary IP" "")
    NAC_HOST_SEC=$(get_ip_input "Enter tbNAC secondary IP" "")
    SOAR_HOST_SEC=$(get_ip_input "Enter tbSOAR secondary IP" "")
    PATCH_HOST_SEC=$(get_ip_input "Enter tbPatch secondary IP" "")
    BACKEND_HOST_SEC=$(get_ip_input "Enter Backend secondary IP" "")
    SSO_BACKEND_HOST_SEC=$(get_ip_input "Enter SSO Backend secondary IP" "")
else
    # Hostname mode - with defaults
    echo "=== Enter primary Hostname for each service ==="
    echo ""

    CYBERSIO_HOST=$(get_input "Enter Cybersio Hostname" "cybersio.tech-bridge.biz")
    SIEM_HOST=$(get_input "Enter tbSIEM Hostname" "tbsiem1.tech-bridge.biz")
    PAM_HOST=$(get_input "Enter tbPAM Hostname" "tbpam1.tech-bridge.biz")
    VA_HOST=$(get_input "Enter tbVA Hostname" "tbva1.tech-bridge.biz")
    UEBA_HOST=$(get_input "Enter tbUEBA Hostname" "tbueba1.tech-bridge.biz")
    SYSLOG_HOST=$(get_input "Enter tbSyslog Hostname" "tbsyslog1.tech-bridge.biz")
    IAM_HOST=$(get_input "Enter tbIAM Hostname" "tbiamcybersio1.tech-bridge.biz")
    PAMLUNA_HOST=$(get_input "Enter tbPAMLuna Hostname" "tbpamluna1.tech-bridge.biz")
    NAC_HOST=$(get_input "Enter tbNAC Hostname" "tbnac1.tech-bridge.biz")
    SOAR_HOST=$(get_input "Enter tbSOAR Hostname" "tbsoar1.tech-bridge.biz")
    PATCH_HOST=$(get_input "Enter tbPatch Hostname" "tbpatch1.tech-bridge.biz")
    CHATBOT_HOST=$(get_input "Enter Chatbot Hostname" "chatbot1.tech-bridge.biz")
    SSO_HOST=$(get_input "Enter SSO Hostname" "cybersio.tech-bridge.biz")

    echo ""
    echo "=== Enter secondary Hostname for each service (for high availability) ==="
    echo ""

    SIEM_HOST_SEC=$(get_input "Enter tbSIEM secondary Hostname" "tbsiem2.tech-bridge.biz")
    PAM_HOST_SEC=$(get_input "Enter tbPAM secondary Hostname" "tbpam2.tech-bridge.biz")
    VA_HOST_SEC=$(get_input "Enter tbVA secondary Hostname" "tbva2.tech-bridge.biz")
    UEBA_HOST_SEC=$(get_input "Enter tbUEBA secondary Hostname" "tbueba2.tech-bridge.biz")
    SYSLOG_HOST_SEC=$(get_input "Enter tbSyslog secondary Hostname" "tbsyslog2.tech-bridge.biz")
    IAM_HOST_SEC=$(get_input "Enter tbIAM secondary Hostname" "tbiamcybersio2.tech-bridge.biz")
    PAMLUNA_HOST_SEC=$(get_input "Enter tbPAMLuna secondary Hostname" "tbpamluna2.tech-bridge.biz")
    NAC_HOST_SEC=$(get_input "Enter tbNAC secondary Hostname" "tbnac2.tech-bridge.biz")
    SOAR_HOST_SEC=$(get_input "Enter tbSOAR secondary Hostname" "tbsoar2.tech-bridge.biz")
    PATCH_HOST_SEC=$(get_input "Enter tbPatch secondary Hostname" "tbpatch2.tech-bridge.biz")
    BACKEND_HOST_SEC=$(get_input "Enter Backend secondary Hostname" "backend2.tech-bridge.biz")
    SSO_BACKEND_HOST_SEC=$(get_input "Enter SSO Backend secondary Hostname" "cybersio.tech-bridge.biz")
fi

# -------------------------------
# Ports
# -------------------------------

SHARED_PORT="9002"
ROOT_CONTAINER_PORT="9001"
ROOT_CONFIG_PORT="9000"
BACKEND_PORT="9007"
BACKEND_PORT_ALT="9007"

RBAC_PORT="9003"
THIRD_PARTY_PORT="9005"
CYBERSIO_UI_PORT="9004"

SIEM_PORT="8001"
SYSLOG_PORT="8001"

PAM_PORT="4001"
PAM_PORT_ALT="4001"
PAM_LUNA_PORT="555"

VA_PORT="3000"
VA_PORT_ALT="3000"
UEBA_PORT="7000"
UEBA_PORT_ALT="7000"

IAM_PORT="6004"
IAM_PORT_ALT="6004"
IAMUSER_PORT="6003"
IAMUSER_PORT_ALT="6003"

NAC_PORT="1001"
NAC_PORT_ALT="1001"
SOAR_PORT="5000"
SOAR_PORT_ALT="5000"

PATCH_PORT="2000"
PATCH_PORT_ALT="2000"
CHATBOT_PORT="9008"
CHATBOT_PORT_ALT="9008"

PATCHMANAGER_PORT="2000"
THIRD_PARTY_PORT_ALT="9005"

# -------------------------------
# Force HTTPS for all scenarios
# -------------------------------
PROTOCOL="https"
echo ""
echo "🔒 Using HTTPS for all URLs"

# -------------------------------
# Build JSON with conditional entries
# -------------------------------

# Start building the JSON
JSON_CONTENT="{"

# Helper function to add JSON entry with conditional check
add_json_entry() {
    local key="$1"
    local value="$2"

    if [ -z "$value" ]; then
        return
    fi

    if [ "$JSON_CONTENT" != "{" ]; then
        JSON_CONTENT="$JSON_CONTENT,"
    fi
    JSON_CONTENT="$JSON_CONTENT\"$key\": \"$value\""
}

# Helper function to add JSON array entry
add_json_array_entry() {
    local key="$1"
    shift
    local values=("$@")

    # Filter out empty values
    local filtered_values=()
    for val in "${values[@]}"; do
        if [ -n "$val" ]; then
            filtered_values+=("\"$val\"")
        fi
    done

    if [ ${#filtered_values[@]} -eq 0 ]; then
        return
    fi

    local array_str="["
    local first=true
    for val in "${filtered_values[@]}"; do
        if [ "$first" = true ]; then
            array_str="$array_str$val"
            first=false
        else
            array_str="$array_str,$val"
        fi
    done
    array_str="$array_str]"

    if [ "$JSON_CONTENT" != "{" ]; then
        JSON_CONTENT="$JSON_CONTENT,"
    fi
    JSON_CONTENT="$JSON_CONTENT\"$key\": $array_str"
}

# Add entries (only if values are provided)
if [ -n "$CYBERSIO_HOST" ]; then
    add_json_entry "TB_CYBERSIO_PLATFORM_SHARED_URL" "${PROTOCOL}://${CYBERSIO_HOST}:${SHARED_PORT}/tb-shared.js"
    add_json_entry "TB_ROOT_CONTAINER_CYBERSIO_URL" "${PROTOCOL}://${CYBERSIO_HOST}:${ROOT_CONTAINER_PORT}/tb-root-container-cybersio.js"
    add_json_entry "TB_ROOT_CONFIG_URL" "${PROTOCOL}://${CYBERSIO_HOST}:${ROOT_CONFIG_PORT}/tb-root-config.js"
    add_json_entry "TB_CYBERSIO_UI_URL" "${PROTOCOL}://${CYBERSIO_HOST}:${CYBERSIO_UI_PORT}/tb-cybersio-ui.js"
    add_json_entry "IAM_POST_LOGIN_REDIRECT" "${PROTOCOL}://${CYBERSIO_HOST}:${ROOT_CONFIG_PORT}/sso-callback"
    add_json_entry "BACKEND_URL" "${PROTOCOL}://${CYBERSIO_HOST}:${BACKEND_PORT_ALT}"

    # Backend URLs array
    local backend_urls=("${PROTOCOL}://${CYBERSIO_HOST}:${BACKEND_PORT_ALT}")
    if [ -n "$BACKEND_HOST_SEC" ]; then
        backend_urls+=("${PROTOCOL}://${BACKEND_HOST_SEC}:${BACKEND_PORT_ALT}")
    fi
    add_json_array_entry "BACKEND_URLS" "${backend_urls[@]}"
fi

if [ -n "$SSO_HOST" ]; then
    add_json_entry "SSO_BACKEND_URL" "${PROTOCOL}://${SSO_HOST}:${BACKEND_PORT}"

    # SSO Backend URLs array
    local sso_backend_urls=("${PROTOCOL}://${SSO_HOST}:${BACKEND_PORT}")
    if [ -n "$SSO_BACKEND_HOST_SEC" ]; then
        sso_backend_urls+=("${PROTOCOL}://${SSO_BACKEND_HOST_SEC}:${BACKEND_PORT}")
    elif [ -n "$CYBERSIO_HOST" ]; then
        sso_backend_urls+=("${PROTOCOL}://${CYBERSIO_HOST}:${BACKEND_PORT}")
    fi
    add_json_array_entry "SSO_BACKEND_URLS" "${sso_backend_urls[@]}"

    add_json_entry "SSO_OAUTH_REDIRECT_URI" "${PROTOCOL}://${SSO_HOST}:${BACKEND_PORT}/api/auth/sso/tbiam/callback"
fi

if [ -n "$CHATBOT_HOST" ]; then
    add_json_entry "TB_CHATBOT_UI_URL" "${PROTOCOL}://${CHATBOT_HOST}:${CHATBOT_PORT_ALT}/tb-chatBot-ui.js"
fi

if [ -n "$SIEM_HOST" ]; then
    add_json_entry "TB_SIEM_UI_URL" "${PROTOCOL}://${SIEM_HOST}:${SIEM_PORT}/tb-siem-ui.js"

    local siem_urls=("${PROTOCOL}://${SIEM_HOST}:${SIEM_PORT}/tb-siem-ui.js")
    if [ -n "$SIEM_HOST_SEC" ]; then
        siem_urls+=("${PROTOCOL}://${SIEM_HOST_SEC}:${SIEM_PORT}/tb-siem-ui.js")
    fi
    add_json_array_entry "TB_SIEM_UI_URLS" "${siem_urls[@]}"
fi

if [ -n "$PAM_HOST" ]; then
    add_json_entry "TB_PAM_UI_URL" "${PROTOCOL}://${PAM_HOST}:${PAM_PORT_ALT}/tb-pam-ui.js"

    local pam_urls=("${PROTOCOL}://${PAM_HOST}:${PAM_PORT_ALT}/tb-pam-ui.js")
    if [ -n "$PAM_HOST_SEC" ]; then
        pam_urls+=("${PROTOCOL}://${PAM_HOST_SEC}:${PAM_PORT_ALT}/tb-pam-ui.js")
    fi
    add_json_array_entry "TB_PAM_UI_URLS" "${pam_urls[@]}"
fi

if [ -n "$CYBERSIO_HOST" ]; then
    add_json_entry "TB_RBAC_URL" "${PROTOCOL}://${CYBERSIO_HOST}:${RBAC_PORT}/tb-rbac.js"

    local rbac_urls=("${PROTOCOL}://${CYBERSIO_HOST}:${RBAC_PORT}/tb-rbac.js")
    if [ -n "$BACKEND_HOST_SEC" ]; then
        rbac_urls+=("${PROTOCOL}://${BACKEND_HOST_SEC}:${RBAC_PORT}/tb-rbac.js")
    fi
    add_json_array_entry "TB_RBAC_URLS" "${rbac_urls[@]}"
fi

if [ -n "$VA_HOST" ]; then
    add_json_entry "TB_VA_UI_URL" "${PROTOCOL}://${VA_HOST}:${VA_PORT_ALT}/tb-va-ui.js"

    local va_urls=("${PROTOCOL}://${VA_HOST}:${VA_PORT_ALT}/tb-va-ui.js")
    if [ -n "$VA_HOST_SEC" ]; then
        va_urls+=("${PROTOCOL}://${VA_HOST_SEC}:${VA_PORT_ALT}/tb-va-ui.js")
    fi
    add_json_array_entry "TB_VA_UI_URLS" "${va_urls[@]}"
fi

if [ -n "$UEBA_HOST" ]; then
    add_json_entry "TB_UEBA_UI_URL" "${PROTOCOL}://${UEBA_HOST}:${UEBA_PORT_ALT}/tb-ueba-ui.js"

    local ueba_urls=("${PROTOCOL}://${UEBA_HOST}:${UEBA_PORT_ALT}/tb-ueba-ui.js")
    if [ -n "$UEBA_HOST_SEC" ]; then
        ueba_urls+=("${PROTOCOL}://${UEBA_HOST_SEC}:${UEBA_PORT_ALT}/tb-ueba-ui.js")
    fi
    add_json_array_entry "TB_UEBA_UI_URLS" "${ueba_urls[@]}"
fi

if [ -n "$SYSLOG_HOST" ]; then
    add_json_entry "TB_SYSLOG_UI_URL" "${PROTOCOL}://${SYSLOG_HOST}:${SYSLOG_PORT}/tb-syslog-ui.js"

    local syslog_urls=("${PROTOCOL}://${SYSLOG_HOST}:${SYSLOG_PORT}/tb-syslog-ui.js")
    if [ -n "$SYSLOG_HOST_SEC" ]; then
        syslog_urls+=("${PROTOCOL}://${SYSLOG_HOST_SEC}:${SYSLOG_PORT}/tb-syslog-ui.js")
    fi
    add_json_array_entry "TB_SYSLOG_UI_URLS" "${syslog_urls[@]}"
fi

if [ -n "$IAM_HOST" ]; then
    add_json_entry "TB_IAM_UI_URL" "${PROTOCOL}://${IAM_HOST}:${IAM_PORT_ALT}/tb-iam-ui.js"
    add_json_entry "TB_IAMUSER_UI_URL" "${PROTOCOL}://${IAM_HOST}:${IAMUSER_PORT_ALT}/tb-iamuser-ui.js"

    local iam_urls=("${PROTOCOL}://${IAM_HOST}:${IAM_PORT_ALT}/tb-iam-ui.js")
    if [ -n "$IAM_HOST_SEC" ]; then
        iam_urls+=("${PROTOCOL}://${IAM_HOST_SEC}:${IAM_PORT_ALT}/tb-iam-ui.js")
    fi
    add_json_array_entry "TB_IAM_UI_URLS" "${iam_urls[@]}"

    local iamuser_urls=("${PROTOCOL}://${IAM_HOST}:${IAMUSER_PORT_ALT}/tb-iamuser-ui.js")
    if [ -n "$IAM_HOST_SEC" ]; then
        iamuser_urls+=("${PROTOCOL}://${IAM_HOST_SEC}:${IAMUSER_PORT_ALT}/tb-iamuser-ui.js")
    fi
    add_json_array_entry "TB_IAMUSER_UI_URLS" "${iamuser_urls[@]}"
fi

if [ -n "$PAMLUNA_HOST" ]; then
    add_json_entry "TB_PAM_LUNA_URL" "https://${PAMLUNA_HOST}:${PAM_LUNA_PORT}"

    local pamluna_urls=("https://${PAMLUNA_HOST}:${PAM_LUNA_PORT}")
    if [ -n "$PAMLUNA_HOST_SEC" ]; then
        pamluna_urls+=("https://${PAMLUNA_HOST_SEC}:${PAM_LUNA_PORT}")
    fi
    add_json_array_entry "TB_PAM_LUNA_URLS" "${pamluna_urls[@]}"
fi

if [ -n "$NAC_HOST" ]; then
    add_json_entry "TB_NAC_UI_URL" "${PROTOCOL}://${NAC_HOST}:${NAC_PORT_ALT}/tb-nac-ui.js"

    local nac_urls=("${PROTOCOL}://${NAC_HOST}:${NAC_PORT_ALT}/tb-nac-ui.js")
    if [ -n "$NAC_HOST_SEC" ]; then
        nac_urls+=("${PROTOCOL}://${NAC_HOST_SEC}:${NAC_PORT_ALT}/tb-nac-ui.js")
    fi
    add_json_array_entry "TB_NAC_UI_URLS" "${nac_urls[@]}"
fi

if [ -n "$SOAR_HOST" ]; then
    add_json_entry "TB_SOAR_UI_URL" "${PROTOCOL}://${SOAR_HOST}:${SOAR_PORT_ALT}/tb-soar-ui.js"

    local soar_urls=("${PROTOCOL}://${SOAR_HOST}:${SOAR_PORT_ALT}/tb-soar-ui.js")
    if [ -n "$SOAR_HOST_SEC" ]; then
        soar_urls+=("${PROTOCOL}://${SOAR_HOST_SEC}:${SOAR_PORT_ALT}/tb-soar-ui.js")
    fi
    add_json_array_entry "TB_SOAR_UI_URLS" "${soar_urls[@]}"
fi

if [ -n "$PATCH_HOST" ]; then
    add_json_entry "TB_PATCH_UI_URL" "${PROTOCOL}://${PATCH_HOST}:${PATCH_PORT_ALT}/tb-patch-ui.js"
    add_json_entry "TB_PATCHMANAGER_UI_URL" "${PROTOCOL}://${PATCH_HOST}:${PATCHMANAGER_PORT}/tb-patchmanager-ui.js"

    local patch_urls=("${PROTOCOL}://${PATCH_HOST}:${PATCH_PORT_ALT}/tb-patch-ui.js")
    if [ -n "$PATCH_HOST_SEC" ]; then
        patch_urls+=("${PROTOCOL}://${PATCH_HOST_SEC}:${PATCH_PORT_ALT}/tb-patch-ui.js")
    fi
    add_json_array_entry "TB_PATCH_UI_URLS" "${patch_urls[@]}"

    local patchmanager_urls=("${PROTOCOL}://${PATCH_HOST}:${PATCHMANAGER_PORT}/tb-patchmanager-ui.js")
    if [ -n "$PATCH_HOST_SEC" ]; then
        patchmanager_urls+=("${PROTOCOL}://${PATCH_HOST_SEC}:${PATCHMANAGER_PORT}/tb-patchmanager-ui.js")
    fi
    add_json_array_entry "TB_PATCHMANAGER_UI_URLS" "${patchmanager_urls[@]}"
fi

if [ -n "$CYBERSIO_HOST" ]; then
    add_json_entry "TB_THIRD_PARTY_UI_URL" "${PROTOCOL}://${CYBERSIO_HOST}:${THIRD_PARTY_PORT_ALT}/tb-thirdParty-ui.js"

    local thirdparty_urls=("${PROTOCOL}://${CYBERSIO_HOST}:${THIRD_PARTY_PORT_ALT}/tb-thirdParty-ui.js")
    if [ -n "$BACKEND_HOST_SEC" ]; then
        thirdparty_urls+=("${PROTOCOL}://${BACKEND_HOST_SEC}:${THIRD_PARTY_PORT_ALT}/tb-thirdParty-ui.js")
    fi
    add_json_array_entry "TB_THIRD_PARTY_UI_URLS" "${thirdparty_urls[@]}"
fi

# Close JSON
JSON_CONTENT="$JSON_CONTENT}"

# Write to file

echo "$JSON_CONTENT" | jq '.' > ./Infra/root-config/microfrontends.json 2>/dev/null || echo "$JSON_CONTENT" > ./Infra/root-config/microfrontends.json

echo "✓ microfrontends.json created successfully!"

echo
echo "=== Generated microfrontends.json ==="
cat ./Infra/root-config/microfrontends.json

echo
echo "✅ Done."
