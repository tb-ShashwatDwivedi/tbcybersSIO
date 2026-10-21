// =============================================================================
//  tb-CyberSIO CI — Docker-native build
//
//  Patterned after tb-SOAR. Security scanning (Trivy/Sonar/Gitleaks/ZAP) is
//  NOT included in this migration — ship the build first, add scanning in a
//  follow-up (see INFRA-XXX).
//
//  Every shell step goes through ciSh(): bash strict mode, quiet logs, ERR
//  trap, retry(), and exit code 10 = UNSTABLE (tooling problem, not failure).
//
//  Required plugins: Timestamper, Workspace Cleanup, Lockable Resources.
//  Remove `lock(resource: ...)` from options{} if Lockable Resources is absent.
// =============================================================================

def FRONTEND_SERVICES = ["shared-lib", "root-config", "root-container", "tb-cybersio-ui", "tb-thirdparty-ui", "tb-rbac"]
def BACKEND_SERVICES  = ["dist-api-gateway", "tb-rbac-backend", "ai-soc"]

def ciSh(String body) {
    def prelude = '''#!/usr/bin/env bash
set -Eeuo pipefail
set +x
if [ "${DEBUG_SHELL:-false}" = "true" ]; then set -x; fi

log()     { echo "ℹ️  $*"; }
ok()      { echo "✅ $*"; }
warn()    { echo "⚠️  $*" >&2; }
die()     { echo "❌ $*" >&2; exit 1; }
section() { echo ""; echo "━━━━ $* ━━━━"; }
trap 'rc=$?; echo "❌ line ${LINENO}: ${BASH_COMMAND} (exit ${rc})" >&2' ERR

retry() {
    local tries="$1" i; shift
    for i in $(seq 1 "${tries}"); do
        if "$@"; then return 0; fi
        warn "attempt ${i}/${tries} failed: $*"
        if [ "${i}" -lt "${tries}" ]; then sleep $((i * 5)); fi
    done
    return 1
}

finish() {
    if [ "${TOOL_ERR:-0}" -ne 0 ]; then
        warn "completed with tooling problems; marking stage UNSTABLE"
        exit 10
    fi
    ok "$1"
}
'''
    def rc = sh(script: prelude + body, returnStatus: true)
    if (rc == 10) {
        unstable('Tooling problem in this step; results may be incomplete')
    } else if (rc != 0) {
        error("Shell step failed with exit code ${rc}")
    }
}

pipeline {
    agent { label 'agent-127' }

    options {
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 2, unit: 'HOURS')
        buildDiscarder(logRotator(numToKeepStr: '10'))
        disableConcurrentBuilds()
        lock(resource: 'agent-127-docker')
    }

    parameters {
        choice(name: 'BUILD_TYPE', choices: ['Default', 'Frontend', 'Backend'],
               description: 'Select build scope')
        booleanParam(name: 'DEBUG_SHELL', defaultValue: false,
                     description: 'Verbose shell tracing for this run')
    }

    environment {
        // Paths
        STABLE_DEPLOY_DIR     = "/home/jenkins/workspace/tb-CyberSIO"
        STABLE_COMPOSE_FILE   = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"
        STABLE_ENV_FILE       = "${STABLE_DEPLOY_DIR}/.env"
        CERT_DIR              = "${STABLE_DEPLOY_DIR}/certs"
        INFRA_DIR             = "${STABLE_DEPLOY_DIR}/Infra"
        SCRIPTS_SRC           = "${WORKSPACE}/Infrastructure/scripts"
        SCRIPTS_DEST          = "${STABLE_DEPLOY_DIR}"
        DOCKER_COMPOSE_FILE   = "${WORKSPACE}/docker-compose.yaml"
        EXTERNAL_COMPOSE_FILE = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"

        // Docker / BuildKit
        DOCKER_BUILDKIT          = "1"
        BUILDKIT_PROGRESS        = "plain"
        COMPOSE_DOCKER_CLI_BUILD = "1"

        // MUST match existing volumes (from `docker inspect`)
        COMPOSE_PROJECT_NAME = "tb-cybersio"

        // 7.75 GB RAM on agent-127; 2 concurrent builders is the safe ceiling
        COMPOSE_PARALLEL_LIMIT = "2"

        // Behavior switches (mirror tb-SOAR conventions)
        MIN_FREE_GB               = "15"
        WIPE_VOLUMES_ON_FULL_RUN  = "false"   // tb-SOAR uses "true"; tb-CyberSIO has only logs-* and redis with appendonly=no — safe either way; "false" is the safer default
        SYNC_SCRIPTS_DELETE       = "false"

        DEBUG_SHELL = "${params.DEBUG_SHELL}"
    }

    stages {

        // ==============================================================
        stage('Checkout') {
            options { timeout(time: 10, unit: 'MINUTES') }
            steps {
                script {
                    deleteDir()
                    checkout([
                        $class: 'GitSCM',
                        branches: scm.branches,
                        doGenerateSubmoduleConfigurations: false,
                        extensions: [
                            [$class: 'CloneOption', depth: 1, shallow: true, noTags: true, timeout: 30]
                        ],
                        submoduleCfg: [],
                        userRemoteConfigs: scm.userRemoteConfigs
                    ])
                    ciSh('''
                        section "Checkout"
                        if [ -f "${DOCKER_COMPOSE_FILE}" ]; then
                            ok "Compose in checked-out workspace"
                        elif [ -f "${EXTERNAL_COMPOSE_FILE}" ]; then
                            cp "${EXTERNAL_COMPOSE_FILE}" "${DOCKER_COMPOSE_FILE}"
                            ok "Compose copied from stable dir"
                        else
                            die "docker-compose.yaml not found"
                        fi
                    ''')
                }
            }
        }

        // ==============================================================
        stage('Sync Infrastructure Scripts') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Sync infrastructure scripts"
                    [ -d "${SCRIPTS_SRC}" ] || die "Missing: ${SCRIPTS_SRC}"
                    mkdir -p "${SCRIPTS_DEST}"
                    EXCLUDES=(--exclude 'docker-compose.yaml' --exclude 'certs/' --exclude '.env' --exclude 'Infra/')
                    DELETE_FLAG=()
                    if [ "${SYNC_SCRIPTS_DELETE}" = "true" ]; then DELETE_FLAG=(--delete); fi
                    rsync -a --itemize-changes "${DELETE_FLAG[@]}" "${EXCLUDES[@]}" \
                        "${SCRIPTS_SRC}/" "${SCRIPTS_DEST}/" | head -50 || true
                    ok "Scripts synced"
                ''')
            }
        }

        // ==============================================================
        stage('Git Info') {
            options { timeout(time: 2, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Git info"
                    git log --oneline -5
                    git rev-parse HEAD
                ''')
            }
        }

        // ==============================================================
        stage('Copy Config Files to Infra') {
            options { timeout(time: 3, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Copy config files to Infra"
                    mkdir -p "${INFRA_DIR}/root-config" "${INFRA_DIR}/tb-rbac-backend"
                    cp Frontend/root-config/public/config.json          "${INFRA_DIR}/root-config/config.json"
                    cp Frontend/root-config/config.txt                  "${INFRA_DIR}/root-config/config.txt"
                    cp Frontend/root-config/microfrontends.json         "${INFRA_DIR}/root-config/microfrontends.json"
                    cp Frontend/root-config/generate_microfrontends.sh  "${INFRA_DIR}/root-config/generate_microfrontends.sh"
                    cp Backend/tb-rbac-backend/config/rbac_model.conf   "${INFRA_DIR}/tb-rbac-backend/rbac_model.conf"
                    cp Backend/tb-rbac-backend/config/abac_model.conf   "${INFRA_DIR}/tb-rbac-backend/abac_model.conf"
                    ok "Infra files synced"
                ''')
            }
        }

        // ==============================================================
        stage('Preflight Checks') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Preflight checks"

                    # Compose files + env file
                    [ -f "${DOCKER_COMPOSE_FILE}" ] || die "missing: ${DOCKER_COMPOSE_FILE}"
                    [ -f "${STABLE_COMPOSE_FILE}" ] || die "missing: ${STABLE_COMPOSE_FILE}"
                    [ -f "${STABLE_ENV_FILE}" ]     || die "missing: ${STABLE_ENV_FILE} (populate from .env.example, chmod 600)"

                    # Build contexts
                    for d in Frontend/shared-lib Frontend/root-config Frontend/root-container \
                             Frontend/tb-cybersio-ui Frontend/tb-thirdparty-ui Frontend/tb-rbac \
                             Backend/dist-api-gateway Backend/tb-rbac-backend Backend/ai-soc; do
                        [ -f "${d}/Dockerfile" ]    || die "${d}/Dockerfile missing"
                        [ -f "${d}/.dockerignore" ] || die "${d}/.dockerignore missing"
                        [ -f "${d}/package.json" ]  || die "${d}/package.json missing"
                    done

                    # Backend-specific
                    for b in dist-api-gateway tb-rbac-backend ai-soc; do
                        [ -f "Backend/${b}/system-packages.txt" ]         || die "Backend/${b}/system-packages.txt missing"
                        [ -f "Backend/${b}/system-packages-runtime.txt" ] || die "Backend/${b}/system-packages-runtime.txt missing"
                    done

                    # Bind-mount sources must exist so Docker doesn't create them root:root
                    mkdir -p "${STABLE_DEPLOY_DIR}/Backend/ai-soc/logs"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Backend/tb-rbac-backend/logs"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Backend/dist-api-gateway/logs"

                    # Agent tooling
                    for tool in docker jq rsync openssl curl git timeout; do
                        command -v "${tool}" >/dev/null 2>&1 || die "required tool not found: ${tool}"
                    done
                    docker compose version >/dev/null 2>&1 || die "docker compose plugin unavailable"
                    docker info >/dev/null 2>&1            || die "docker daemon not reachable"

                    # Capacity
                    FREE_GB=$(df -BG --output=avail "${WORKSPACE}" | tail -1 | tr -dc '0-9')
                    MEM_MB=$(awk '/MemAvailable/ {printf "%d", $2/1024}' /proc/meminfo)
                    log "Free disk: ${FREE_GB} GB | available memory: ${MEM_MB} MB"
                    [ "${FREE_GB:-0}" -ge "${MIN_FREE_GB}" ] || die "Only ${FREE_GB} GB free (need ${MIN_FREE_GB})"
                    [ "${MEM_MB:-0}" -ge 2048 ] || warn "Low available memory (${MEM_MB} MB)"

                    mkdir -p build-info
                    {
                        echo "build:   #${BUILD_NUMBER} (${BUILD_TYPE:-Default}) on ${NODE_NAME:-agent}"
                        echo "commit:  $(git rev-parse HEAD 2>/dev/null || echo unknown)"
                        echo "docker:  $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo unknown)"
                        echo "compose: $(docker compose version --short 2>/dev/null || echo unknown)"
                        echo "kernel:  $(uname -r)"
                        echo "disk:    ${FREE_GB} GB free | memory: ${MEM_MB} MB available"
                    } > build-info/versions.txt
                    cat build-info/versions.txt

                    ok "Preflight passed"
                ''')
            }
        }

        // ==============================================================
        stage('Certificate Generation') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Certificates"
                    mkdir -p "${CERT_DIR}"
                    cd "${CERT_DIR}"

                    REGEN="false"
                    if [ ! -f certificate.pem ] || [ ! -f key.pem ]; then
                        REGEN="true"
                    elif ! openssl x509 -checkend 2592000 -noout -in certificate.pem >/dev/null; then
                        REGEN="true"
                        warn "Certificate expires within 30 days; regenerating"
                    fi

                    if [ "${REGEN}" = "true" ]; then
                        log "Generating SSL certificate (365d)..."
                        openssl req -x509 -nodes -days 365 \
                            -newkey rsa:2048 \
                            -keyout key.pem \
                            -out certificate.pem \
                            -subj "/C=IN/ST=DL/L=Delhi/O=Cybersio/OU=DevOps/CN=localhost" \
                            -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
                        ok "Certificate generated"
                    else
                        ok "Certificate valid"
                    fi
                    openssl x509 -noout -subject -enddate -in certificate.pem
                ''')
            }
        }

        // ==============================================================
        stage('Docker Build') {
            options { timeout(time: 45, unit: 'MINUTES') }
            steps {
                script {
                    withEnv([
                        "BACKEND_NAMES=${BACKEND_SERVICES.join(' ')}",
                        "FRONTEND_NAMES=${FRONTEND_SERVICES.join(' ')}"
                    ]) {
                        ciSh('''
                            section "Docker build"
                            case "${BUILD_TYPE:-Default}" in
                                Frontend) SERVICES="${FRONTEND_NAMES}" ;;
                                Backend)  SERVICES="${BACKEND_NAMES}" ;;
                                *)        SERVICES="" ;;
                            esac
                            log "Scope (${BUILD_TYPE:-Default}): ${SERVICES:-all services}"
                            log "COMPOSE_PARALLEL_LIMIT=${COMPOSE_PARALLEL_LIMIT} (7.75 GB RAM agent)"

                            # --pull refreshes base images for security patches
                            # shellcheck disable=SC2086
                            retry 2 docker compose --env-file "${STABLE_ENV_FILE}" \
                                -f "${DOCKER_COMPOSE_FILE}" build \
                                --parallel --pull --progress=plain ${SERVICES}

                            ok "Build complete"
                            docker images | grep -E "cybersio|root-config|root-container|shared-lib|tb-rbac|tb-cybersio|tb-thirdparty|ai-soc|dist-api" || true
                        ''')
                    }
                }
            }
        }

        // ==============================================================
        stage('Docker Run & Validate') {
            options { timeout(time: 15, unit: 'MINUTES') }
            steps {
                script {
                    withEnv([
                        "BACKEND_NAMES=${BACKEND_SERVICES.join(' ')}",
                        "FRONTEND_NAMES=${FRONTEND_SERVICES.join(' ')}"
                    ]) {
                        ciSh('''
                            section "Docker run & validate"
                            case "${BUILD_TYPE:-Default}" in
                                Frontend) SERVICES="${FRONTEND_NAMES}" ;;
                                Backend)  SERVICES="${BACKEND_NAMES}" ;;
                                *)        SERVICES="" ;;
                            esac
                            COMPOSE=(docker compose --env-file "${STABLE_ENV_FILE}" -f "${STABLE_COMPOSE_FILE}")
                            log "Scope (${BUILD_TYPE:-Default}): ${SERVICES:-all services}"

                            log "Cleaning relevant containers..."
                            if [ -z "${SERVICES}" ]; then
                                if [ "${WIPE_VOLUMES_ON_FULL_RUN}" = "true" ]; then
                                    warn "Full run: removing containers AND named volumes"
                                    "${COMPOSE[@]}" down --remove-orphans --volumes || true
                                else
                                    log "Full run: removing containers, keeping volumes"
                                    "${COMPOSE[@]}" down --remove-orphans || true
                                fi
                            else
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" stop ${SERVICES} || true
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" rm -f ${SERVICES} || true
                            fi

                            log "Starting containers (--no-build)..."
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" up -d --no-build ${SERVICES}

                            log "Polling container state for up to 60s..."
                            TIMEOUT=60; INTERVAL=5; ELAPSED=0; NOT_READY=""
                            while [ "${ELAPSED}" -lt "${TIMEOUT}" ]; do
                                # shellcheck disable=SC2086
                                STATUS=$("${COMPOSE[@]}" ps --format json ${SERVICES})
                                # Ready = running AND (has healthcheck => healthy)
                                NOT_READY=$(echo "${STATUS}" | jq -s -r '.[] | select(.State != "running" or (.Health != "" and .Health != "healthy"))')
                                if [ -z "${NOT_READY}" ]; then
                                    ok "All containers running and healthy"
                                    break
                                fi
                                warn "Not ready:"
                                echo "${NOT_READY}" | jq -r '"   " + .Service + ": " + .State + " (" + .Status + ")"' 2>/dev/null || echo "${NOT_READY}"
                                sleep "${INTERVAL}"
                                ELAPSED=$((ELAPSED + INTERVAL))
                            done

                            if [ -n "${NOT_READY:-}" ]; then
                                warn "Timeout. Some containers failed"
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" ps -a ${SERVICES} || true
                                log "Container logs:"
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" logs --no-color --tail=100 ${SERVICES} || true
                                die "Stack did not become healthy within ${TIMEOUT}s"
                            fi

                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" ps ${SERVICES}
                            mkdir -p build-info
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" ps ${SERVICES} > build-info/compose-ps.txt 2>&1 || true
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" logs --no-color --tail=20 ${SERVICES} || true

                            finish "Stack is up"
                        ''')
                    }
                }
            }
            post {
                always {
                    archiveArtifacts artifacts: 'build-info/compose-ps.txt', allowEmptyArchive: true
                }
            }
        }
    }

    post {
        always {
            script {
                try {
                    ciSh('''
                        section "Diagnostics"
                        mkdir -p diagnostics
                        {
                            echo "== date (UTC) =="; date -u
                            echo "== docker ps -a =="; docker ps -a
                            echo "== docker system df =="; docker system df
                            echo "== disk =="; df -h "${WORKSPACE}"
                            echo "== memory =="; free -m
                        } > diagnostics/host.txt 2>&1 || true
                        docker compose --env-file "${STABLE_ENV_FILE}" -f "${STABLE_COMPOSE_FILE}" \
                            logs --no-color --timestamps --tail=2000 > diagnostics/compose.log 2>&1 || true
                    ''')
                    archiveArtifacts artifacts: 'diagnostics/*,build-info/*', allowEmptyArchive: true
                } catch (err) {
                    echo "⚠️ Diagnostics failed: ${err.message}"
                }
            }
            cleanWs(deleteDirs: true, notFailBuild: true)
        }
        cleanup {
            script {
                try {
                    ciSh('''
                        section "Docker housekeeping"
                        # Weekly cache cleanup only; NEVER system prune --volumes
                        docker image prune -f --filter "until=168h" >/dev/null 2>&1 || true
                        docker builder prune -f --filter "until=168h" >/dev/null 2>&1 || true
                        docker system df || true
                    ''')
                } catch (err) {
                    echo "⚠️ Housekeeping failed: ${err.message}"
                }
            }
        }
        success { echo "🎉 BUILD SUCCESSFUL" }
        unstable { echo "⚠️ BUILD UNSTABLE — tooling problem, results may be incomplete" }
        failure { echo "❌ BUILD FAILED" }
    }
}
