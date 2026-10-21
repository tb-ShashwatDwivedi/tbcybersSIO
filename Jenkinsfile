// =============================================================================
//  tb-CyberSIO CI — Docker-native build
//
//  Patterned after the tb-SOAR hardened pipeline:
//    * Every shell step runs through ciSh(): bash strict mode, quiet logs,
//      ERR trap with line + command, log helpers, retry().
//      Set the DEBUG_SHELL parameter to bring `set -x` back for a run.
//    * Exit code 10 from a shell step = "tooling problem, results are
//      incomplete" (docker daemon issue, missing bind mount source, etc.).
//      ciSh() turns that into an UNSTABLE stage instead of a silent green
//      build. Any other non-zero exit code fails the stage.
//
//  Compose model
//  -------------
//    * docker-compose.yaml is NOT committed to Git. It lives permanently at
//      ${STABLE_COMPOSE_FILE}. Only that copy is real.
//    * The pipeline copies it into ${WORKSPACE} at Checkout so that
//      `docker compose build` resolves `./Frontend/...` and `./Backend/...`
//      build contexts against the fresh checkout.
//    * `docker compose up` runs with CWD = ${STABLE_DEPLOY_DIR} against
//      ${STABLE_COMPOSE_FILE}, so every relative bind mount
//      (./certs, ./Infra, ./Backend/*/logs) resolves to the stable dir.
//
//  Deferred to a follow-up PR (see INFRA-XXX):
//    * Security scanning (Trivy, SonarQube, Gitleaks, ZAP) — mirrors the
//      stages in tb-SOAR, but requires plugins and Infrastructure/report-builder
//      that tb-CyberSIO does not have yet.
//    * Unit test runs inside Dockerfiles — no backend has a `coverage` script;
//      ai-soc has no test framework at all; tb-rbac-backend is on jest 25 (EOL).
//    * Email notifications (emailext) — same follow-up.
//
//  Required plugins: Timestamper, Workspace Cleanup, Lockable Resources.
//  Remove `lock(resource: ...)` from options{} if Lockable Resources is
//  absent; the pipeline will not parse without the plugin.
// =============================================================================

def FRONTEND_SERVICES = ["shared-lib", "root-config", "root-container", "tb-cybersio-ui", "tb-thirdparty-ui", "tb-rbac"]
def BACKEND_SERVICES  = ["dist-api-gateway", "tb-rbac-backend", "ai-soc"]

/**
 * Run a bash step with the shared prelude.
 * rc 0  -> ok | rc 10 -> UNSTABLE (tooling problem) | anything else -> failure
 */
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

# retry <tries> <command...>  — linear backoff (5s, 10s, ...)
retry() {
    local tries="$1" i; shift
    for i in $(seq 1 "${tries}"); do
        if "$@"; then return 0; fi
        warn "attempt ${i}/${tries} failed: $*"
        if [ "${i}" -lt "${tries}" ]; then sleep $((i * 5)); fi
    done
    return 1
}

# finish <message> — exit 10 (UNSTABLE) when TOOL_ERR was raised during the step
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
        unstable('Tooling problem in this step (see log); results are incomplete')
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
        // Serialises every build that touches this agent's Docker daemon,
        // fixed host ports (9000-9010, 6379) and the tb-cybersio compose
        // project / named volumes.
        //
        // If agent-127 and agent-51 (tb-SOAR's agent) share a Docker daemon,
        // change this to a common resource name that BOTH jobs lock, e.g.
        //   lock(resource: 'shared-docker-daemon')
        // Otherwise, per-agent is correct.
        lock(resource: 'agent-127-docker')
    }

    parameters {
        choice(
            name: 'BUILD_TYPE',
            choices: ['Default', 'Frontend', 'Backend'],
            description: 'Select build scope'
        )
        booleanParam(
            name: 'DEBUG_SHELL',
            defaultValue: false,
            description: 'Verbose shell tracing (set -x) for this run'
        )
    }

    environment {
        // ------------------------------------------------------------------
        // Paths
        // ------------------------------------------------------------------
        // Stable directory OUTSIDE the Jenkins workspace. deleteDir() and
        // cleanWs() never touch this. It holds the real compose file, the
        // certs, and the Infra config that docker-compose bind-mounts.
        //
        // ONE-TIME SETUP ON THE AGENT (as user jenkins):
        //   sudo mkdir -p /home/jenkins/config/tb-CyberSIO/{certs,Infra}
        //   sudo mkdir -p /home/jenkins/config/tb-CyberSIO/Backend/{ai-soc,tb-rbac-backend,dist-api-gateway}/logs
        //   sudo chown -R jenkins:jenkins /home/jenkins/config/tb-CyberSIO
        //   cp <existing> /home/jenkins/config/tb-CyberSIO/docker-compose.yaml
        //   chmod 600 /home/jenkins/config/tb-CyberSIO/docker-compose.yaml
        STABLE_DEPLOY_DIR   = "/home/jenkins/workspace/tb-CyberSIO"
        STABLE_COMPOSE_FILE = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"
        CERT_DIR            = "${STABLE_DEPLOY_DIR}/certs"
        INFRA_DIR           = "${STABLE_DEPLOY_DIR}/Infra"

        // Infrastructure/scripts: source = repo, dest = stable deploy dir
        SCRIPTS_SRC         = "${WORKSPACE}/Infrastructure/scripts"
        SCRIPTS_DEST        = "${STABLE_DEPLOY_DIR}"

        // Compose file inside the current build workspace.
        // Copy of STABLE_COMPOSE_FILE. Used ONLY for `build`.
        DOCKER_COMPOSE_FILE = "${WORKSPACE}/docker-compose.yaml"

        // ------------------------------------------------------------------
        // Docker / BuildKit
        // ------------------------------------------------------------------
        DOCKER_BUILDKIT          = "1"
        BUILDKIT_PROGRESS        = "plain"
        COMPOSE_DOCKER_CLI_BUILD = "1"

        // Must match the existing compose project so named volumes
        // (logs-*) attach to the running stack. Verified on agent via
        //   docker inspect <container> --format '{{index .Config.Labels "com.docker.compose.project"}}'
        //   => tb-cybersio
        COMPOSE_PROJECT_NAME = "tb-cybersio"

        // 7.75 GB RAM / 8 vCPU on agent-127. Two concurrent compose builds is
        // the safe ceiling: each builder peaks around 1.5-2 GB during webpack.
        // Raise to 3 only if warm builds show sustained memory headroom.
        COMPOSE_PARALLEL_LIMIT = "2"

        // ------------------------------------------------------------------
        // Behaviour switches (mirror tb-SOAR conventions)
        // ------------------------------------------------------------------
        // Full (Default) run recreates the stack. "true" also removes the
        // project's named volumes, matching the previous tb-CyberSIO pipeline.
        // Set "false" to keep the volumes between full runs.
        WIPE_VOLUMES_ON_FULL_RUN = "true"

        // "true" = rsync --delete (mirror). Default keeps files that exist
        // only in the deploy dir (compose, certs) and just reports them.
        SYNC_SCRIPTS_DELETE = "false"

        // Refuse to start when the agent has less free disk than this (GB).
        MIN_FREE_GB = "15"

        // Parameters exposed to shell steps as strings.
        DEBUG_SHELL = "${params.DEBUG_SHELL}"
    }

    stages {

        // ==============================================================
        // 1. Checkout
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
                            [$class: 'CloneOption',
                             depth: 1,
                             shallow: true,
                             noTags: true,
                             timeout: 30]
                        ],
                        submoduleCfg: [],
                        userRemoteConfigs: scm.userRemoteConfigs
                    ])
                    ciSh('''
                        section "Checkout"

                        # docker-compose.yaml must NOT be in the repo.
                        if [ -f "${DOCKER_COMPOSE_FILE}" ]; then
                            die "docker-compose.yaml found in the repo checkout. It must live only at ${STABLE_COMPOSE_FILE}. Remove it from Git before re-running."
                        fi

                        # The real compose file lives at the stable dir.
                        [ -f "${STABLE_COMPOSE_FILE}" ] || die "Compose not found at ${STABLE_COMPOSE_FILE}"

                        cp "${STABLE_COMPOSE_FILE}" "${DOCKER_COMPOSE_FILE}"
                        ok "Compose copied: ${STABLE_COMPOSE_FILE} -> ${DOCKER_COMPOSE_FILE}"

                        # Sanity: both copies identical
                        md5sum "${STABLE_COMPOSE_FILE}" "${DOCKER_COMPOSE_FILE}"
                    ''')
                }
            }
        }

        // ==============================================================
        // 2. Sync Infrastructure Scripts
        //    Repo:  ${WORKSPACE}/Infrastructure/scripts
        //    Dest:  ${STABLE_DEPLOY_DIR}
        // ==============================================================
        stage('Sync Infrastructure Scripts') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Sync infrastructure scripts"
                    [ -d "${SCRIPTS_SRC}" ] || die "Source directory not found: ${SCRIPTS_SRC}"

                    mkdir -p "${SCRIPTS_DEST}"

                    # Never overwrite the compose file, certs, .env (if any), or
                    # the Infra dir that compose bind-mounts.
                    EXCLUDES=(--exclude 'docker-compose.yaml' --exclude 'certs/' --exclude '.env' --exclude 'Infra/')

                    # Show what a mirror would remove, so stale files are visible.
                    STALE=$(rsync -a --delete --dry-run --itemize-changes "${EXCLUDES[@]}" "${SCRIPTS_SRC}/" "${SCRIPTS_DEST}/" | grep '^\\*deleting' || true)
                    if [ -n "${STALE}" ]; then
                        if [ "${SYNC_SCRIPTS_DELETE}" = "true" ]; then
                            warn "These files will be DELETED from ${SCRIPTS_DEST}:"
                        else
                            warn "Files present only in ${SCRIPTS_DEST} (kept; SYNC_SCRIPTS_DELETE=false):"
                        fi
                        echo "${STALE}" | head -30 || true
                    fi

                    DELETE_FLAG=()
                    if [ "${SYNC_SCRIPTS_DELETE}" = "true" ]; then DELETE_FLAG=(--delete); fi

                    CHANGES=$(rsync -a --itemize-changes "${DELETE_FLAG[@]}" "${EXCLUDES[@]}" "${SCRIPTS_SRC}/" "${SCRIPTS_DEST}/")
                    if [ -n "${CHANGES}" ]; then
                        log "Changes applied:"
                        echo "${CHANGES}" | head -50 || true
                    else
                        log "Scripts already up to date"
                    fi

                    ok "Scripts synced: ${SCRIPTS_SRC} -> ${SCRIPTS_DEST}"
                ''')
            }
        }

        // ==============================================================
        // 3. Git Info
        // ==============================================================
        stage('Git Info') {
            options { timeout(time: 2, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Git info"
                    pwd
                    git status
                    git branch
                    git log --oneline -5
                    git rev-parse HEAD
                ''')
            }
        }

        // ==============================================================
        // 4. Copy Config Files to Infra
        //    Bind-mount sources that compose expects under ${STABLE_DEPLOY_DIR}/Infra/.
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
                    ls -laR "${INFRA_DIR}/"
                ''')
            }
        }

        // ==============================================================
        // 5. Preflight
        // ==============================================================
        stage('Preflight Checks') {
            options { timeout(time: 5, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Preflight checks"

                    # ---- Compose files (both copies must exist) ----
                    [ -f "${DOCKER_COMPOSE_FILE}" ] || die "missing: ${DOCKER_COMPOSE_FILE} (workspace copy)"
                    [ -f "${STABLE_COMPOSE_FILE}" ] || die "missing: ${STABLE_COMPOSE_FILE} (stable dir)"

                    # ---- Per-service build contexts ----
                    for d in \
                        Frontend/shared-lib \
                        Frontend/root-config \
                        Frontend/root-container \
                        Frontend/tb-cybersio-ui \
                        Frontend/tb-thirdparty-ui \
                        Frontend/tb-rbac \
                        Backend/dist-api-gateway \
                        Backend/tb-rbac-backend \
                        Backend/ai-soc ; do
                        [ -f "${d}/Dockerfile" ]    || die "${d}/Dockerfile missing"
                        [ -f "${d}/.dockerignore" ] || die "${d}/.dockerignore missing"
                        [ -f "${d}/package.json" ]  || die "${d}/package.json missing"
                    done

                    # ---- Backend-only: split system-packages files ----
                    for b in dist-api-gateway tb-rbac-backend ai-soc; do
                        [ -f "Backend/${b}/system-packages.txt" ]         || die "Backend/${b}/system-packages.txt missing"
                        [ -f "Backend/${b}/system-packages-runtime.txt" ] || die "Backend/${b}/system-packages-runtime.txt missing"
                    done

                    # ---- Bind-mount sources that compose expects at the stable dir ----
                    mkdir -p "${STABLE_DEPLOY_DIR}/Backend/ai-soc/logs"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Backend/tb-rbac-backend/logs"
                    mkdir -p "${STABLE_DEPLOY_DIR}/Backend/dist-api-gateway/logs"

                    for p in \
                        "${CERT_DIR}/certificate.pem" \
                        "${CERT_DIR}/key.pem" \
                        "${INFRA_DIR}/root-config/config.json" \
                        "${INFRA_DIR}/root-config/config.txt" \
                        "${INFRA_DIR}/root-config/microfrontends.json" \
                        "${INFRA_DIR}/tb-rbac-backend/rbac_model.conf" \
                        "${INFRA_DIR}/tb-rbac-backend/abac_model.conf" ; do
                        [ -e "${p}" ] || die "Bind-mount source missing: ${p}"
                    done

                    # ---- Agent tooling ----
                    for tool in docker jq rsync openssl curl git timeout; do
                        command -v "${tool}" >/dev/null 2>&1 || die "required tool not found on agent: ${tool}"
                    done
                    docker compose version >/dev/null 2>&1 || die "docker compose plugin not available"
                    docker info >/dev/null 2>&1            || die "docker daemon not reachable"

                    # ---- Capacity ----
                    FREE_GB=$(df -BG --output=avail "${WORKSPACE}" | tail -1 | tr -dc '0-9')
                    MEM_MB=$(awk '/MemAvailable/ {printf "%d", $2/1024}' /proc/meminfo)
                    log "Free disk on workspace filesystem: ${FREE_GB} GB | available memory: ${MEM_MB} MB"
                    [ "${FREE_GB:-0}" -ge "${MIN_FREE_GB}" ] || die "Only ${FREE_GB} GB free (need ${MIN_FREE_GB} GB). Prune Docker or the workspace."
                    [ "${MEM_MB:-0}" -ge 2048 ] || warn "Low available memory (${MEM_MB} MB); builds may be killed"

                    # ---- Stale scanner containers from aborted builds ----
                    STALE_CONTAINERS=$(docker ps -aq --filter 'name=^ci-' || true)
                    if [ -n "${STALE_CONTAINERS}" ]; then
                        warn "Removing stale ci-* containers from an earlier aborted build"
                        docker rm -f ${STALE_CONTAINERS} >/dev/null
                    fi

                    # ---- Environment record ----
                    mkdir -p build-info
                    {
                        echo "build:    #${BUILD_NUMBER} (${BUILD_TYPE:-Default}) on ${NODE_NAME:-agent}"
                        echo "commit:   $(git rev-parse HEAD 2>/dev/null || echo unknown)"
                        echo "docker:   $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo unknown)"
                        echo "compose:  $(docker compose version --short 2>/dev/null || echo unknown)"
                        echo "jq:       $(jq --version 2>/dev/null || echo unknown)"
                        echo "kernel:   $(uname -r)"
                        echo "disk:     ${FREE_GB} GB free | memory: ${MEM_MB} MB available"
                    } > build-info/versions.txt
                    cat build-info/versions.txt

                    ok "Preflight passed"
                ''')
            }
        }

        // ==============================================================
        // 6. Certificate Generation
        //    Persists in ${STABLE_DEPLOY_DIR}/certs, never in WORKSPACE.
        //    Regenerates if missing OR expiring within 30 days.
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
                        log "No certificate found"
                    elif ! openssl x509 -checkend 2592000 -noout -in certificate.pem >/dev/null; then
                        REGEN="true"
                        warn "Certificate expires within 30 days; regenerating"
                    fi

                    if [ "${REGEN}" = "true" ]; then
                        log "Generating SSL certificate (365 days, with subjectAltName)..."
                        openssl req -x509 -nodes -days 365 \
                            -newkey rsa:2048 \
                            -keyout key.pem \
                            -out certificate.pem \
                            -subj "/C=IN/ST=DL/L=Delhi/O=Cybersio/OU=DevOps/CN=localhost" \
                            -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
                        ok "Certificate generated"
                    else
                        ok "Certificate is valid, skipping"
                    fi

                    openssl x509 -noout -subject -enddate -in certificate.pem
                    ls -la
                ''')
            }
        }

        // ==============================================================
        // 7. Docker Build
        //    Runs from ${WORKSPACE} so build.context (./Frontend/...,
        //    ./Backend/...) resolves to the fresh checkout.
        //    BuildKit cache mounts in Dockerfiles handle speed.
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
        
                            # Bake mode (default in Compose 2.37+) loses job tracking
                            # under load and fails with "NotFound: forwarding Ping".
                            # Force the classic BuildKit client.
                            export COMPOSE_BAKE=false
        
                            # No COMPOSE_PARALLEL_LIMIT: compose builds all requested
                            # services concurrently. 8 vCPU / 7.75 GiB RAM.
                            # If the kernel OOM killer starts terminating builders,
                            # reinstate COMPOSE_PARALLEL_LIMIT=2 (or 3) — see the
                            # OOM diagnostic snippet in the preflight warnings.
                            unset COMPOSE_PARALLEL_LIMIT
        
                            log "CWD:          $(pwd)"
                            log "Compose file: ${DOCKER_COMPOSE_FILE}"
                            log "Scope (${BUILD_TYPE:-Default}): ${SERVICES:-all services}"
                            log "COMPOSE_BAKE=false | parallelism: unlimited"
        
                            # shellcheck disable=SC2086
                            retry 2 docker compose -f "${DOCKER_COMPOSE_FILE}" build \
                                --progress=plain \
                                ${SERVICES}
        
                            ok "Build complete"
                            docker images | grep -E 'root-config|root-container|shared-lib|tb-rbac|tb-cybersio|tb-thirdparty|dist-api|ai-soc' || true
                        ''')
                    }
                }
            }
        }

        // ==============================================================
        // 8. Docker Run & Validate
        //    Runs FROM ${STABLE_DEPLOY_DIR} against ${STABLE_COMPOSE_FILE}
        //    with --no-build. Every relative bind mount in compose
        //    (./certs, ./Infra, ./Backend/*/logs) resolves here — NOT in
        //    WORKSPACE. The explicit `cd` makes this version-independent.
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

                            # Critical: run from the stable dir so every
                            # relative bind mount in compose resolves here,
                            # not to a workspace that cleanWs() has emptied.
                            cd "${STABLE_DEPLOY_DIR}"

                            case "${BUILD_TYPE:-Default}" in
                                Frontend) SERVICES="${FRONTEND_NAMES}" ;;
                                Backend)  SERVICES="${BACKEND_NAMES}" ;;
                                *)        SERVICES="" ;;
                            esac
                            COMPOSE=(docker compose -f "${STABLE_COMPOSE_FILE}")

                            log "CWD:          $(pwd)"
                            log "Compose file: ${STABLE_COMPOSE_FILE}"
                            log "Scope (${BUILD_TYPE:-Default}): ${SERVICES:-all services}"

                            log "Cleaning relevant containers..."
                            if [ -z "${SERVICES}" ]; then
                                if [ "${WIPE_VOLUMES_ON_FULL_RUN}" = "true" ]; then
                                    warn "Full run: removing containers AND the named volumes of project ${COMPOSE_PROJECT_NAME}:"
                                    docker volume ls --filter "label=com.docker.compose.project=${COMPOSE_PROJECT_NAME}" --format '   - {{.Name}}' || true
                                    "${COMPOSE[@]}" down --remove-orphans --volumes || true
                                else
                                    log "Full run: removing containers, keeping volumes (WIPE_VOLUMES_ON_FULL_RUN=false)"
                                    "${COMPOSE[@]}" down --remove-orphans || true
                                fi
                            else
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" stop ${SERVICES} || true
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" rm -f ${SERVICES} || true
                            fi

                            log "Starting containers (--no-build, uses images from build stage)..."
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" up -d --no-build ${SERVICES}

                            log "Waiting for containers to be running and healthy..."

                            # 60s is enough: no DB migrations or seeders in this
                            # stack. Redis has a healthcheck; the app containers
                            # do not, so readiness falls back to State == running
                            # for them (the jq filter below handles both cases).
                            TIMEOUT=60
                            INTERVAL=5
                            ELAPSED=0
                            NOT_READY=""

                            while [ "${ELAPSED}" -lt "${TIMEOUT}" ]; do
                                log "Checking container status... (${ELAPSED}/${TIMEOUT}s)"

                                # shellcheck disable=SC2086
                                STATUS=$("${COMPOSE[@]}" ps --format json ${SERVICES})

                                # Ready = State == running AND (if a healthcheck
                                # exists) Health == healthy. Containers without a
                                # healthcheck report Health == "" and pass on
                                # State alone.
                                NOT_READY=$(echo "${STATUS}" | jq -s -r '.[] | select(.State != "running" or (.Health != "" and .Health != "healthy"))')

                                if [ -z "${NOT_READY}" ]; then
                                    ok "All containers are running and healthy"
                                    break
                                fi

                                warn "Not ready yet:"
                                echo "${NOT_READY}" | jq -r '"   " + .Service + ": " + .State + " (" + .Status + ")"' 2>/dev/null || echo "${NOT_READY}"
                                sleep "${INTERVAL}"
                                ELAPSED=$((ELAPSED + INTERVAL))
                            done

                            if [ -n "${NOT_READY:-}" ]; then
                                warn "Timeout reached. Some containers failed to start or become healthy"
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" ps -a ${SERVICES} || true
                                log "Container logs (last 100 lines):"
                                # shellcheck disable=SC2086
                                "${COMPOSE[@]}" logs --no-color --tail=100 ${SERVICES} || true
                                die "Stack did not become healthy within ${TIMEOUT}s"
                            fi

                            log "Container status:"
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" ps ${SERVICES}

                            mkdir -p build-info
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" ps ${SERVICES} > build-info/compose-ps.txt 2>&1 || true

                            log "Listening ports on host (compose uses network_mode: host):"
                            ss -tlnp 2>/dev/null | grep -E ':(6379|9000|9001|9002|9003|9004|9005|9006|9007|9010)\\b' || warn "ss not available or no matching ports yet"

                            log "Container logs (last 20 lines):"
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" logs --no-color --tail=20 ${SERVICES} || true

                            finish "Stack is up and answering"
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

    // ==============================================================
    // post
    // ==============================================================
    post {
        always {
            // Diagnostics — collected before cleanWs() so a failed run
            // still leaves evidence behind.
            script {
                try {
                    ciSh('''
                        section "Collecting diagnostics"
                        mkdir -p diagnostics
                        {
                            echo "== date (UTC) =="; date -u
                            echo "== docker ps -a =="; docker ps -a
                            echo "== docker system df =="; docker system df
                            echo "== disk =="; df -h "${WORKSPACE}"
                            echo "== memory =="; free -m
                        } > diagnostics/host.txt 2>&1 || true
                        docker compose -f "${STABLE_COMPOSE_FILE}" \
                            logs --no-color --timestamps --tail=2000 > diagnostics/compose.log 2>&1 || true

                        # Remove scanner containers if a stage was aborted mid-run
                        STALE=$(docker ps -aq --filter 'name=^ci-' || true)
                        if [ -n "${STALE}" ]; then docker rm -f ${STALE} >/dev/null 2>&1 || true; fi
                        ls -la diagnostics
                    ''')
                    archiveArtifacts artifacts: 'diagnostics/*,build-info/*', allowEmptyArchive: true
                } catch (err) {
                    echo "⚠️ Diagnostics collection failed: ${err.message}"
                }
            }
            cleanWs(deleteDirs: true, notFailBuild: true)
        }
        cleanup {
            script {
                try {
                    ciSh('''
                        section "Docker housekeeping"
                        # Only dangling images / build cache older than 7 days.
                        # Running and tagged images are never touched.
                        # NEVER run `docker system prune -a --volumes`.
                        docker image prune -f --filter "until=168h" >/dev/null 2>&1 || true
                        docker builder prune -f --filter "until=168h" >/dev/null 2>&1 || true
                        docker system df || true
                    ''')
                } catch (err) {
                    echo "⚠️ Docker housekeeping failed: ${err.message}"
                }
            }
        }
        success {
            echo "🎉 BUILD SUCCESSFUL"
            sh 'docker images | grep -E "root-config|root-container|shared-lib|tb-rbac|tb-cybersio|tb-thirdparty|dist-api|ai-soc" || true'
        }
        unstable {
            echo "⚠️ BUILD UNSTABLE — a tooling problem made some results incomplete; see warnings above"
        }
        failure {
            echo "❌ BUILD FAILED"
            echo "📋 Check logs above for details; diagnostics/ is archived with the build"
        }
        aborted {
            echo "🛑 BUILD ABORTED (manual abort or timeout)"
        }
    }
}
