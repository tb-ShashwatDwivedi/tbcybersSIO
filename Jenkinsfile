// =============================================================================
//  tb-CyberSIO CI  —  hardened pipeline (tb-SOAR pattern)
//
//  Conventions
//  -----------
//  * Every shell step goes through ciSh(): bash strict mode, quiet logs
//    (no `set -x` noise), ERR trap with line + command, log helpers, retry().
//    Set the DEBUG_SHELL parameter to bring `set -x` back for a run.
//  * Exit code 10 from a shell step means "tooling problem, results are
//    incomplete" (scanner crashed, DB download failed, endpoint not
//    configured, report missing ...). ciSh() turns that into an UNSTABLE stage
//    instead of a silent green build. Any other non-zero exit code fails it.
//  * Findings are NON-GATING by default. Flip GATE_TRIVY / GATE_SONAR /
//    GATE_ZAP / GATE_SECRETS at build time to enforce them.
//
//  Compose model (unchanged)
//  -------------------------
//    * docker-compose.yaml is NOT committed to Git. It lives permanently at
//      ${STABLE_COMPOSE_FILE}. Only that copy is real.
//    * The pipeline copies it into ${WORKSPACE} at Checkout so that
//      `docker compose build` resolves `./Frontend/...` and `./Backend/...`
//      build contexts against the fresh checkout.
//    * `docker compose up` runs with CWD = ${STABLE_DEPLOY_DIR} against
//      ${STABLE_COMPOSE_FILE}, so every relative bind mount
//      (./certs, ./Infra, ./Backend/*/logs) resolves to the stable dir.
//
//  Security & reporting (added in this revision)
//  ---------------------------------------------
//    Secret Detection (Gitleaks) -> Trivy -> SonarQube (9 components) ->
//    frontend asset scan -> ZAP API scan -> consolidated PDF + Cursor prompt
//    + e-mail. The runtime checks need product endpoints: search this file for
//    "CONFIRM". Until they are set, those steps report UNSTABLE ("not
//    configured") instead of guessing.
//
//  Still deferred (see INFRA-XXX)
//  ------------------------------
//    * Unit tests inside the Dockerfiles: no backend has a `coverage` script,
//      ai-soc has no test framework, tb-rbac-backend is on jest 25 (EOL).
//      The report simply shows "Not run" for this area until that is fixed.
//
//  Prerequisite in the repo: Infrastructure/report-builder (copied from
//  tb-SOAR and adapted). Without it the PDF/Cursor prompt step is skipped
//  with a warning; the build itself is unaffected.
//
//  Required plugins: Timestamper, Workspace Cleanup, Lockable Resources,
//  SonarQube Scanner, HTML Publisher, Email Extension (emailext).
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

/**
 * Send the build status e-mail (Email Extension, same SMTP setup as tb-SOAR).
 * Never fails the build: a mail problem is only logged.
 * Called from post{} AFTER the security report was generated and BEFORE
 * cleanWs(), so the PDF is still in the workspace to be attached.
 */
def notifyEmail(String headline) {
    try {
        def result  = currentBuild.currentResult
        def summary = currentBuild.description ?: 'n/a'
        def body = """${headline}

Job:         ${env.JOB_NAME}
Build:       #${env.BUILD_NUMBER}
Branch:      ${env.BRANCH_NAME ?: 'n/a'}
Scope:       ${params.BUILD_TYPE}
Result:      ${result}
Duration:    ${currentBuild.durationString}

Security:    ${summary}

Build page:  ${env.BUILD_URL}
Console:     ${env.BUILD_URL}console
Report PDF:  ${env.BUILD_URL}artifact/security-report/DevSecOps-Report-${env.BUILD_NUMBER}.pdf
Cursor fix:  ${env.BUILD_URL}artifact/security-report/Cursor-Prompt-${env.BUILD_NUMBER}.md
"""
        if (result != 'SUCCESS') {
            // Email Extension expands this token itself (hence single quotes)
            body += '\n--- last 50 lines of the console log ---\n${BUILD_LOG, maxLines=50}\n'
        }
        emailext(
            to: env.EMAIL_TO,
            from: env.EMAIL_FROM,
            subject: "[${result}] ${env.JOB_NAME} #${env.BUILD_NUMBER}",
            body: body,
            mimeType: 'text/plain',
            attachmentsPattern: (env.EMAIL_ATTACH_REPORT == 'true') ? 'security-report/*.pdf,security-report/Cursor-Prompt-*.md' : ''
        )
        echo "📧 Notification sent to ${env.EMAIL_TO}"
    } catch (err) {
        echo "⚠️ Could not send notification e-mail: ${err.message}"
    }
}

pipeline {
    agent { label 'agent-127' }

    options {
        skipDefaultCheckout(true)
        timestamps()
        // 3 h (tb-SOAR: 2 h): nine components mean nine Sonar analyses and nine
        // image scans on top of the build. Every stage has its own timeout too.
        timeout(time: 3, unit: 'HOURS')
        // 30 builds of history; the security PDFs/JSON ride along with each
        // build. Nine projects make the artifacts larger than tb-SOAR's: lower
        // artifactNumToKeepStr if the Jenkins disk gets tight.
        buildDiscarder(logRotator(numToKeepStr: '30', artifactNumToKeepStr: '30'))
        disableConcurrentBuilds()
        // Serialises every build that touches this agent's Docker daemon,
        // fixed host ports (9000-9010, 6382) and the tb-cybersio compose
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
            name: 'RUN_SECURITY_SCANS',
            defaultValue: true,
            description: 'Run Gitleaks, Trivy, SonarQube, frontend asset scan and ZAP'
        )
        booleanParam(
            name: 'GATE_TRIVY',
            defaultValue: false,
            description: 'Fail the build if Trivy finds any CRITICAL vulnerability'
        )
        booleanParam(
            name: 'GATE_SONAR',
            defaultValue: false,
            description: 'Fail the build if any SonarQube quality gate is ERROR'
        )
        booleanParam(
            name: 'GATE_ZAP',
            defaultValue: false,
            description: 'Fail the build if ZAP reports any High-risk alert'
        )
        booleanParam(
            name: 'GATE_SECRETS',
            defaultValue: false,
            description: 'Fail the build if Gitleaks detects any secret in the git history'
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
        // cleanWs() never touch it. It holds the real compose file, the
        // certs, and the Infra config that docker-compose bind-mounts.
        //
        // CONFIRM: the one-time setup below creates /home/jenkins/config/...
        // but the value points into /home/jenkins/workspace/. Make sure no
        // Jenkins job workspace maps to this directory (cleanWs/deleteDir
        // would wipe the certs and compose file), or switch the value to the
        // config path.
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

        // ------------------------------------------------------------------
        // Security scanning: tools
        // ------------------------------------------------------------------
        // Tool images. ZAP "stable" and yq ":4" are floating tags: findings can
        // change between runs because the TOOL changed. For fully reproducible
        // scans pin them by digest (name@sha256:...). The digest actually used
        // is recorded in build-info/tools.txt on every run.
        // Keep these in sync with the TOOLS list in
        // Infrastructure/report-builder/generate_report.py.
        TRIVY_IMAGE          = "aquasec/trivy:0.50.1"
        ZAP_IMAGE            = "ghcr.io/zaproxy/zaproxy:stable"
        YQ_IMAGE             = "mikefarah/yq:4"
        SONAR_SCANNER_IMAGE  = "sonarsource/sonar-scanner-cli:12.1.0.3233_8.0.1"
        GITLEAKS_IMAGE       = "ghcr.io/gitleaks/gitleaks:v8.21.2"
        // Product-specific tag so it never collides with tb-SOAR's image if the
        // two agents ever share a Docker daemon.
        REPORT_BUILDER_IMAGE = "tb-cybersio-report-builder:local"

        // Prefix of every scanner container this pipeline creates. Preflight and
        // post only ever remove containers carrying THIS prefix, so they can
        // never touch another product's scans on a shared daemon.
        CI_PREFIX = "ci-cybersio"

        // The pipeline clones with depth=1, which hides all git history from
        // Gitleaks. "full" deepens the clone first (a leaked-then-deleted secret
        // lives in history); a number deepens to that many commits; "none"
        // scans only the checked-out commit.
        GITLEAKS_FETCH_DEPTH = "full"

        // SonarQube: the same internal server and CA as tb-SOAR (Jenkins server
        // config name 'SonarQube'). SHA-256 fingerprint of the server's issuing CA
        // (last cert of the chain). While empty, the chain is trusted on first
        // use and the value to pin is printed in the log. Once set, ONLY that CA
        // is trusted, so a man-in-the-middle cannot receive the Sonar token.
        // Re-pin after the CA is renewed.
        SONAR_CA_SHA256 = "07:26:39:D0:B1:40:D5:BF:FA:E1:6A:D9:C3:F6:CC:60:86:04:06:21:F5:1E:E6:1A:6D:46:A8:91:5C:07:CF:76"
        // Project key = prefix + component directory name. The prefix keeps
        // these projects apart from other products' on the shared server
        // (e.g. a "shared-lib" or "tb-rbac" that may exist elsewhere).
        SONAR_KEY_PREFIX = "cybersio-"

        // ------------------------------------------------------------------
        // Security scanning: runtime endpoints (smoke tests, frontend scan, ZAP)
        // ------------------------------------------------------------------
        // CONFIRM: compose uses network_mode: host, so the stack is reachable
        // on localhost. Leave a value empty to skip the check that needs it:
        // that step then reports UNSTABLE ("not configured") rather than guess.
        //
        // Base URL of the API gateway (dist-api-gateway) and its health path.
        //   e.g. API_BASE_URL = "https://localhost:9000"
        API_BASE_URL    = "https://localhost:9007"
        API_HEALTH_PATH = "/health"
        // Where ZAP gets the OpenAPI document from:
        //   "container:<service>:<path>"  copied out of a running container
        //   "url:<spec URL>"              downloaded over HTTP(S)
        //   e.g. "container:dist-api-gateway:/app/dist/openapi.yaml"
        // The spec's `servers` block is rewritten to API_BASE_URL before the scan.
        OPENAPI_SPEC    = "url:https://localhost:9007/api/docs/json"
        // Entry bundle of each micro-frontend, space-separated name=URL, e.g.
        //   "tb-cybersio-ui=https://localhost:9001/tb-cybersio-ui.js tb-rbac=https://localhost:9004/tb-rbac.js"
        FRONTEND_URLS   = "root-config=https://localhost:9000/tb-root-config.js root-container=https://localhost:9001/tb-root-container-cybersio.js shared-lib=https://localhost:9002/tb-shared.js tb-rbac=https://localhost:9003/tb-rbac.js tb-cybersio-ui=https://localhost:9004/tb-cybersio-ui.js tb-thirdparty-ui=https://localhost:9005/tb-thirdParty-ui.js"

        // ------------------------------------------------------------------
        // Behaviour switches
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

        // Build notification e-mail (Email Extension; SMTP is configured in Jenkins).
        // The security PDF lists vulnerabilities: keep the recipient list internal,
        // or set EMAIL_ATTACH_REPORT to "false" to send only the link.
        EMAIL_TO            = "sai.krishna@tech-bridge.biz"
        EMAIL_FROM          = "devops@tech-bridge.biz"
        EMAIL_ATTACH_REPORT = "true"

        // Parameters exposed to shell steps as strings ("true"/"false").
        GATE_TRIVY   = "${params.GATE_TRIVY}"
        GATE_SONAR   = "${params.GATE_SONAR}"
        GATE_ZAP     = "${params.GATE_ZAP}"
        GATE_SECRETS = "${params.GATE_SECRETS}"
        DEBUG_SHELL  = "${params.DEBUG_SHELL}"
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

                    # ---- Stale scanner containers from aborted builds (this product only) ----
                    STALE_CONTAINERS=$(docker ps -aq --filter "name=^${CI_PREFIX}-" || true)
                    if [ -n "${STALE_CONTAINERS}" ]; then
                        warn "Removing stale ${CI_PREFIX}-* containers from an earlier aborted build"
                        docker rm -f ${STALE_CONTAINERS} >/dev/null
                    fi

                    # ---- Record the environment: scan results depend on it ----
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
        // 5a. Secret Detection (Gitleaks)
        //     Scans the git history for hardcoded credentials, API keys,
        //     tokens and private keys, before anything is built. Non-gating
        //     unless GATE_SECRETS is set. Findings are redacted in the report.
        //     Handle false positives with .gitleaks.toml (allowlist) or
        //     .gitleaksignore at the repo root; Gitleaks picks both up itself.
        // ==============================================================
        stage('Secret Detection') {
            when { expression { params.RUN_SECURITY_SCANS != false } }
            options { timeout(time: 20, unit: 'MINUTES') }
            steps {
                script {
                    // Checkout used depth=1, so without this Gitleaks would see ONE
                    // commit. A depth this large is git's trick for "unshallow", and
                    // going through checkout() reuses the job's Git credentials.
                    def depthCfg = env.GITLEAKS_FETCH_DEPTH ?: 'full'
                    if (depthCfg != 'none') {
                        def depth = (depthCfg == 'full') ? 2147483647 : (depthCfg as int)
                        echo "🔎 Deepening the shallow clone (${depthCfg}) so Gitleaks can scan history"
                        checkout([
                            $class: 'GitSCM',
                            branches: scm.branches,
                            doGenerateSubmoduleConfigurations: false,
                            extensions: [
                                [$class: 'CloneOption',
                                 depth: depth,
                                 shallow: true,
                                 noTags: true,
                                 timeout: 30]
                            ],
                            submoduleCfg: [],
                            userRemoteConfigs: scm.userRemoteConfigs
                        ])
                    }

                    ciSh('''
                        section "Secret detection (Gitleaks)"
                        mkdir -p secret-reports build-info
                        chmod 777 secret-reports

                        TOOL_ERR=0

                        # How much history can Gitleaks actually see?
                        SHALLOW=$(git rev-parse --is-shallow-repository 2>/dev/null || echo unknown)
                        COMMITS=$(git rev-list --count HEAD 2>/dev/null || echo unknown)
                        log "Gitleaks image: ${GITLEAKS_IMAGE}"
                        log "Commits visible to Gitleaks: ${COMMITS} (shallow clone: ${SHALLOW})"
                        if [ "${SHALLOW}" = "true" ]; then
                            warn "Clone is still shallow: older history is NOT scanned (see GITLEAKS_FETCH_DEPTH)"
                        fi

                        docker rm -f "${CI_PREFIX}-gitleaks-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                        rm -f secret-reports/gitleaks.json

                        # Gitleaks walks .git, so the whole workspace is mounted (read-only).
                        # --user matches the repo owner: otherwise git refuses to read it
                        # ("dubious ownership"); safe.directory is the belt to that brace.
                        # --exit-code=7 separates "secrets found" (7) from "tool error" (1).
                        if timeout --kill-after=30s 15m docker run --rm \
                                --name "${CI_PREFIX}-gitleaks-${BUILD_NUMBER}" \
                                --user "$(id -u):$(id -g)" \
                                -e HOME=/tmp \
                                -e GIT_CONFIG_COUNT=1 \
                                -e GIT_CONFIG_KEY_0=safe.directory \
                                -e GIT_CONFIG_VALUE_0=/repo \
                                --memory 2g \
                                --security-opt no-new-privileges --cap-drop ALL \
                                -v "${WORKSPACE}:/repo:ro" \
                                -v "${WORKSPACE}/secret-reports:/reports" \
                                "${GITLEAKS_IMAGE}" \
                                detect \
                                --source=/repo \
                                --report-format=json \
                                --report-path=/reports/gitleaks.json \
                                --exit-code=7 \
                                --no-banner \
                                --redact; then
                            RC=0
                        else
                            RC=$?
                        fi
                        docker rm -f "${CI_PREFIX}-gitleaks-${BUILD_NUMBER}" >/dev/null 2>&1 || true

                        case "${RC}" in
                            0)       ok "No secrets detected" ;;
                            7)       warn "Gitleaks found secrets (non-gating unless GATE_SECRETS=true)" ;;
                            124|137) warn "Gitleaks timed out"; TOOL_ERR=1 ;;
                            *)       warn "Gitleaks exited with ${RC} (tool error)"; TOOL_ERR=1 ;;
                        esac

                        # A clean run may leave no report file: record it as an empty list.
                        # After a tool error the file is NOT fabricated: a missing report
                        # shows as "Not run", never as a false "clean".
                        if [ "${RC}" -eq 0 ] && [ ! -s secret-reports/gitleaks.json ]; then
                            echo '[]' > secret-reports/gitleaks.json
                        fi

                        COUNT=0
                        if [ -s secret-reports/gitleaks.json ] && jq empty secret-reports/gitleaks.json 2>/dev/null; then
                            COUNT=$(jq 'length' secret-reports/gitleaks.json)
                        else
                            rm -f secret-reports/gitleaks.json
                            if [ "${RC}" -eq 0 ] || [ "${RC}" -eq 7 ]; then
                                warn "Gitleaks produced no valid report"
                                TOOL_ERR=1
                            fi
                        fi
                        log "Findings: ${COUNT}"

                        if [ "${COUNT}" -gt 0 ]; then
                            log "Summary (rule / file / commit), values are redacted:"
                            jq -r '.[] | "   - " + (.RuleID // "?") + " | " + (.File // "?") + " | " + ((.Commit // "?")[0:8])' \
                                secret-reports/gitleaks.json | head -20 || true
                            warn "A secret removed from the current code is still in git history: treat it as compromised, rotate it."
                        fi

                        echo "gitleaks image: ${GITLEAKS_IMAGE} ($(docker image inspect --format '{{index .RepoDigests 0}}' "${GITLEAKS_IMAGE}" 2>/dev/null || echo 'digest unknown'))" >> build-info/tools.txt

                        if [ "${GATE_SECRETS:-false}" = "true" ] && [ "${COUNT}" -gt 0 ]; then
                            die "Gate (GATE_SECRETS): ${COUNT} secret(s) detected"
                        fi
                        finish "Secret detection complete"
                    ''')
                }
            }
            post {
                always {
                    archiveArtifacts artifacts: 'secret-reports/*.json,build-info/tools.txt', allowEmptyArchive: true
                }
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
                            # reinstate COMPOSE_PARALLEL_LIMIT=2 (or 3).
                            unset COMPOSE_PARALLEL_LIMIT

                            log "CWD:          $(pwd)"
                            log "Compose file: ${DOCKER_COMPOSE_FILE}"
                            log "Scope (${BUILD_TYPE:-Default}): ${SERVICES:-all services}"
                            log "COMPOSE_BAKE=false | parallelism: unlimited"

                            # --pull refreshes base images so upstream security patches are
                            # picked up; retry covers transient registry/network failures
                            # (and the occasional BuildKit "forwarding Ping" hiccup).
                            # shellcheck disable=SC2086
                            retry 2 docker compose -f "${DOCKER_COMPOSE_FILE}" build \
                                --pull \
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
        // 7a. Trivy Container Scan  (images from Docker Build, pre-deploy)
        //     Filtered by BUILD_TYPE to save 1-3 minutes on Frontend-only runs.
        // ==============================================================
        stage('VAPT- Trivy Container Scan') {
            when { expression { params.RUN_SECURITY_SCANS != false } }
            options { timeout(time: 60, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Trivy container scan"

                    # World-writable: Trivy runs as root inside its container, so report
                    # files are root-owned. An open directory lets cleanWs() (running as
                    # jenkins) still delete them afterwards.
                    mkdir -p trivy-reports build-info
                    chmod 777 trivy-reports
                    log "Trivy image: ${TRIVY_IMAGE}"

                    case "${BUILD_TYPE:-Default}" in
                        Frontend)
                            IMAGES="root-config root-container shared-lib tb-cybersio-ui tb-thirdparty-ui tb-rbac"
                            ;;
                        Backend)
                            IMAGES="dist-api-gateway tb-rbac-backend ai-soc"
                            ;;
                        *)
                            IMAGES=$(docker compose -f "${DOCKER_COMPOSE_FILE}" config --images | sort -u)
                            ;;
                    esac
                    
                    [ -n "${IMAGES}" ] || die "No images found in ${DOCKER_COMPOSE_FILE}"

                    log "Images to scan:"
                    echo "${IMAGES}" | sed 's/^/   - /'

                    TOOL_ERR=0
                    TOTAL_CRIT=0
                    TOTAL_HIGH=0
                    : > build-info/images.txt

                    for IMAGE in ${IMAGES}; do
                        # Sanitise image name for use as a filename (/ and : -> __)
                        SAFE_NAME=$(echo "${IMAGE}" | sed 's#/#__#g; s#:#__#g')
                        REPORT="trivy-reports/${SAFE_NAME}.json"

                        # Record exactly which image (by ID) was scanned
                        IMG_ID=$(docker image inspect --format '{{.Id}}' "${IMAGE}" 2>/dev/null || echo "not-local")
                        echo "${IMAGE} ${IMG_ID}" >> build-info/images.txt

                        section "Scanning ${IMAGE}"
                        log "image id: ${IMG_ID}"
                        docker rm -f "${CI_PREFIX}-trivy-${BUILD_NUMBER}" >/dev/null 2>&1 || true

                        # No --exit-code here on purpose: with --exit-code 1 "found
                        # vulnerabilities" and "scanner crashed" are both exit 1. The
                        # gate below decides from the report instead (GATE_TRIVY).
                        # Docker socket lets Trivy read the locally built image layers;
                        # trivy-cache avoids re-downloading the vulnerability DB.
                        if ! retry 2 timeout --kill-after=30s 20m docker run --rm \
                                --name "${CI_PREFIX}-trivy-${BUILD_NUMBER}" \
                                --memory 2g \
                                --security-opt no-new-privileges \
                                -v /var/run/docker.sock:/var/run/docker.sock \
                                -v trivy-cache:/root/.cache \
                                -v "${WORKSPACE}/trivy-reports:/reports" \
                                "${TRIVY_IMAGE}" image \
                                --severity HIGH,CRITICAL \
                                --scanners vuln \
                                --timeout 15m \
                                --format json \
                                --output "/reports/${SAFE_NAME}.json" \
                                "${IMAGE}"; then
                            warn "Trivy failed for ${IMAGE}"
                            docker rm -f "${CI_PREFIX}-trivy-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                            TOOL_ERR=1
                            continue
                        fi

                        if [ ! -s "${REPORT}" ] || ! jq empty "${REPORT}" 2>/dev/null; then
                            warn "No valid report produced for ${IMAGE}"
                            TOOL_ERR=1
                            continue
                        fi

                        CRIT=$(jq '[.Results[]?.Vulnerabilities[]? | select(.Severity=="CRITICAL")] | length' "${REPORT}")
                        HIGH=$(jq '[.Results[]?.Vulnerabilities[]? | select(.Severity=="HIGH")] | length' "${REPORT}")
                        FIXABLE=$(jq '[.Results[]?.Vulnerabilities[]? | select((.FixedVersion // "") != "")] | length' "${REPORT}")
                        log "${IMAGE}: CRITICAL=${CRIT} HIGH=${HIGH} (fix available: ${FIXABLE})"
                        TOTAL_CRIT=$((TOTAL_CRIT + CRIT))
                        TOTAL_HIGH=$((TOTAL_HIGH + HIGH))
                    done

                    # Which tool/DB produced these results (they change over time)
                    {
                        echo "trivy image:  ${TRIVY_IMAGE} ($(docker image inspect --format '{{index .RepoDigests 0}}' "${TRIVY_IMAGE}" 2>/dev/null || echo 'digest unknown'))"
                        docker run --rm -v trivy-cache:/root/.cache "${TRIVY_IMAGE}" --version 2>&1 || true
                    } >> build-info/tools.txt

                    echo ""
                    log "Totals across images (not de-duplicated): CRITICAL=${TOTAL_CRIT} HIGH=${TOTAL_HIGH}"

                    if [ "${GATE_TRIVY:-false}" = "true" ] && [ "${TOTAL_CRIT}" -gt 0 ]; then
                        die "Gate (GATE_TRIVY): ${TOTAL_CRIT} CRITICAL vulnerabilities found"
                    fi
                    finish "Trivy scan complete"
                ''')
            }
            post {
                always {
                    archiveArtifacts artifacts: 'trivy-reports/*.json,build-info/*', allowEmptyArchive: true
                }
            }
        }

        // ==============================================================
        // 8. SonarQube Static Analysis (SAST)
        //     Runs against source code only, no running app needed.
        //     One Sonar project per component. Parallelized (MAX_PARALLEL=3).
        // ==============================================================
        stage('SonarQube Analysis') {
            when { expression { params.RUN_SECURITY_SCANS != false } }
            options { timeout(time: 90, unit: 'MINUTES') }
            steps {
                script {
                    // Single source of truth: the two component lists at the top.
                    def componentDirs
                    switch (env.BUILD_TYPE ?: "Default") {
                        case "Frontend":
                            componentDirs = FRONTEND_SERVICES.collect { "Frontend/${it}" }.join(' ')
                            break
                        case "Backend":
                            componentDirs = BACKEND_SERVICES.collect { "Backend/${it}" }.join(' ')
                            break
                        default:
                            componentDirs = (FRONTEND_SERVICES.collect { "Frontend/${it}" } +
                                             BACKEND_SERVICES.collect  { "Backend/${it}" }).join(' ')
                    }
                    
                    withEnv(["COMPONENT_DIRS=${componentDirs}"]) {
                        withSonarQubeEnv('SonarQube') {
                            ciSh('''
                                section "SonarQube truststore"

                                # Pass the token to containers by NAME (-e SONAR_TOKEN) so it never
                                # appears in a command line / docker inspect.
                                export SONAR_TOKEN="${SONAR_AUTH_TOKEN}"

                                rm -rf sonar-trust sonar-meta
                                mkdir -p sonar-trust sonar-meta sonar-reports
                                chmod 777 sonar-trust sonar-meta sonar-reports

                                # Derive host/port from the configured server URL
                                SONAR_HOSTPORT="${SONAR_HOST_URL#*://}"
                                SONAR_HOSTPORT="${SONAR_HOSTPORT%%/*}"
                                SONAR_HOSTNAME="${SONAR_HOSTPORT%%:*}"
                                case "${SONAR_HOSTPORT}" in
                                    *:*) SONAR_PORT="${SONAR_HOSTPORT##*:}" ;;
                                    *)   SONAR_PORT="443" ;;
                                esac

                                # The scanner image ships a stock JVM truststore that does not know
                                # the internal CA, so build a truststore from the server's chain.
                                # s_client may exit non-zero even when it printed the chain.
                                { openssl s_client -showcerts \
                                    -connect "${SONAR_HOSTNAME}:${SONAR_PORT}" \
                                    -servername "${SONAR_HOSTNAME}" </dev/null 2>/dev/null || true; } \
                                  | awk '/-----BEGIN CERTIFICATE-----/,/-----END CERTIFICATE-----/' \
                                  > sonar-trust/sonarqube-chain.pem

                                CERT_COUNT=$(grep -c 'BEGIN CERTIFICATE' sonar-trust/sonarqube-chain.pem || true)
                                [ "${CERT_COUNT:-0}" -gt 0 ] || die "Failed to extract the SonarQube server certificate chain"
                                log "Extracted ${CERT_COUNT} cert(s)"

                                # Split the chain — keytool imports only the first cert from a bundle
                                awk '
                                  /-----BEGIN CERTIFICATE-----/ { n++; out = "sonar-trust/cert-" n ".pem" }
                                  out { print > out }
                                  /-----END CERTIFICATE-----/    { out = "" }
                                ' sonar-trust/sonarqube-chain.pem

                                # Pin the issuing CA (last cert of the chain)
                                PIN_CERT="sonar-trust/cert-${CERT_COUNT}.pem"
                                ACTUAL_SHA=$(openssl x509 -in "${PIN_CERT}" -noout -fingerprint -sha256 | cut -d= -f2)
                                log "Chain CA SHA-256: ${ACTUAL_SHA}"

                                if [ -n "${SONAR_CA_SHA256:-}" ]; then
                                    [ "${ACTUAL_SHA^^}" = "${SONAR_CA_SHA256^^}" ] \
                                        || die "SonarQube CA fingerprint mismatch (got ${ACTUAL_SHA}); refusing to send the token"
                                    ok "CA fingerprint matches the pinned value; trusting ONLY that CA"
                                    CERT_FILES=("${PIN_CERT}")
                                else
                                    warn "SONAR_CA_SHA256 is not set; the chain is trusted on first use. Pin it by setting SONAR_CA_SHA256 to: ${ACTUAL_SHA}"
                                    CERT_FILES=(sonar-trust/cert-*.pem)
                                fi

                                # Import each cert with a unique alias into a fresh PKCS12 store
                                for f in "${CERT_FILES[@]}"; do
                                    ALIAS="sonarqube-$(basename "${f}" .pem)"
                                    log "Importing $(basename "${f}") as ${ALIAS}"
                                    docker run --rm \
                                        --security-opt no-new-privileges --cap-drop ALL \
                                        -v "${WORKSPACE}/sonar-trust:/certs" \
                                        --entrypoint keytool \
                                        "${SONAR_SCANNER_IMAGE}" \
                                        -importcert -noprompt -alias "${ALIAS}" \
                                        -file "/certs/$(basename "${f}")" \
                                        -keystore /certs/truststore.p12 \
                                        -storetype PKCS12 -storepass changeit
                                done

                                # Verify the truststore has the expected entries
                                docker run --rm \
                                    --security-opt no-new-privileges --cap-drop ALL \
                                    -v "${WORKSPACE}/sonar-trust:/certs" \
                                    --entrypoint keytool \
                                    "${SONAR_SCANNER_IMAGE}" \
                                    -list -keystore /certs/truststore.p12 \
                                    -storetype PKCS12 -storepass changeit

                                ok "Truststore ready ($(stat -c%s sonar-trust/truststore.p12) bytes)"

                                # Connectivity pre-check from the agent. Sent WITHOUT a token, so
                                # 401 is the healthy answer (reachable + certificate trusted);
                                # 000 means the agent cannot reach SonarQube at all.
                                HTTP_CODE=$(curl -sS --max-time 15 \
                                    --cacert sonar-trust/sonarqube-chain.pem \
                                    -o /dev/null -w "%{http_code}" \
                                    "${SONAR_HOST_URL}/api/v2/analysis/version" || true)
                                log "Reachability: /api/v2/analysis/version -> ${HTTP_CODE:-no response} (200/401 = reachable)"

                                # run_scan <projectKey> <projectName> <dir> [extra -D args...]
                                # --network host: the default bridge network cannot always resolve
                                # or route to the internal SonarQube host the agent itself can reach.
                                # Returns 1 on failure: errexit is suspended inside a function that
                                # is called from an `if`, so the failure must be returned explicitly.
                                run_scan() {
                                    local key="$1" name="$2" dir="$3"; shift 3
                                    section "SonarQube analysis: ${key}"
                                    docker rm -f "${CI_PREFIX}-sonar-${key}-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                                    if ! retry 2 docker run --rm \
                                            --name "${CI_PREFIX}-sonar-${key}-${BUILD_NUMBER}" \
                                            --network host \
                                            --memory 4g \
                                            --security-opt no-new-privileges --cap-drop ALL \
                                            -e SONAR_HOST_URL -e SONAR_TOKEN \
                                            -v "${WORKSPACE}/${dir}:/usr/src" \
                                            -v "${WORKSPACE}/sonar-trust/truststore.p12:/tmp/truststore.p12:ro" \
                                            -v "${WORKSPACE}/sonar-meta:/sonar-meta" \
                                            -w /usr/src \
                                            "${SONAR_SCANNER_IMAGE}" \
                                            -Dsonar.scanner.metadataFilePath="/sonar-meta/${key}-report-task.txt" \
                                            -Dsonar.projectKey="${key}" \
                                            -Dsonar.projectName="${name}" \
                                            -Dsonar.sourceEncoding=UTF-8 \
                                            -Dsonar.javascript.node.maxspace=2048 \
                                            -Dsonar.scanner.truststorePath=/tmp/truststore.p12 \
                                            -Dsonar.scanner.truststorePassword=changeit \
                                            "$@"; then
                                        warn "SonarQube analysis failed for ${key}"
                                        return 1
                                    fi
                                    ok "${key} analysis complete"
                                }
                                export -f run_scan

                                # One project per component. Sources: src/ when it exists, else the
                                # component root. No lcov report: no component produces coverage yet.
                                TOOL_ERR=0
                                MAX_PARALLEL=3
                                job_count=0
                                : > sonar-meta/projects.txt

                                for DIR in ${COMPONENT_DIRS}; do
                                    NAME=$(basename "${DIR}")
                                    KEY="${SONAR_KEY_PREFIX}${NAME}"
                                    if [ ! -d "${DIR}" ]; then
                                        warn "Component directory missing: ${DIR}"
                                        TOOL_ERR=1
                                        continue
                                    fi
                                    echo "${KEY}|${DIR}" >> sonar-meta/projects.txt

                                    SOURCES="."
                                    if [ -d "${DIR}/src" ]; then SOURCES="src"; fi

                                    # Run in background
                                    run_scan "${KEY}" "tb-CyberSIO ${NAME}" "${DIR}" \
                                            -Dsonar.sources="${SOURCES}" \
                                            -Dsonar.exclusions='node_modules/**,dist/**,build/**,coverage/**,**/*.test.*,**/*.spec.*,**/*.stories.*' \
                                            > "sonar-meta/${KEY}.log" 2>&1 &
                                    
                                    job_count=$((job_count + 1))

                                    # Throttle to MAX_PARALLEL
                                    if [ "${job_count}" -ge "${MAX_PARALLEL}" ]; then
                                        if ! wait -n; then
                                            TOOL_ERR=1
                                        fi
                                        job_count=$((job_count - 1))
                                    fi
                                done

                                # Drain remaining jobs
                                while [ "${job_count}" -gt 0 ]; do
                                    if ! wait -n; then
                                        TOOL_ERR=1
                                    fi
                                    job_count=$((job_count - 1))
                                done

                                # Project key -> repo directory. The report builder reads this to
                                # print repo-relative paths for each Sonar project.
                                {
                                    printf '{'
                                    FIRST=1
                                    while IFS='|' read -r K D <&3; do
                                        if [ "${FIRST}" -eq 1 ]; then FIRST=0; else printf ','; fi
                                        printf '"%s":"%s"' "${K}" "${D}"
                                    done 3< sonar-meta/projects.txt
                                    printf '}\\n'
                                } > sonar-reports/projects.json

                                mkdir -p build-info
                                echo "sonar scanner: ${SONAR_SCANNER_IMAGE}" >> build-info/tools.txt
                                finish "SonarQube analysis complete"
                            ''')
                        }
                    }
                }
            }
            post {
                always {
                    echo "📊 SonarQube results: https://sonarqube.tech-bridge.biz"
                }
            }
        }

        // ==============================================================
        // 9. SonarQube Report Export
        //     Waits for each analysis task to finish processing, then
        //     pulls quality gate, issues and metrics as JSON per project.
        // ==============================================================
        stage('SonarQube Report Export') {
            when { expression { params.RUN_SECURITY_SCANS != false } }
            options { timeout(time: 30, unit: 'MINUTES') }
            steps {
                withSonarQubeEnv('SonarQube') {
                    ciSh('''
                        section "SonarQube report export"
                        mkdir -p sonar-reports
                        chmod 777 sonar-reports

                        # The token goes to curl through a config on stdin, never argv.
                        # sq_get  = strict (fails on HTTP errors, retries transient ones)
                        # sq_code = prints only the HTTP status (used while polling)
                        sq_get() {
                            curl -fsS --max-time 60 --retry 3 --retry-delay 2 --config - "$@" \
                                <<< "user = \\"${SONAR_AUTH_TOKEN}:\\""
                        }
                        sq_code() {
                            curl -sS --max-time 15 --config - -o sonar-meta/ce-task.json -w "%{http_code}" "$@" \
                                <<< "user = \\"${SONAR_AUTH_TOKEN}:\\"" || true
                        }

                        TOOL_ERR=0
                        GATE_ERRORS=0

                        # The analysis stage writes the project list; if it never got that far,
                        # an empty file keeps the loop below valid and the step goes UNSTABLE.
                        mkdir -p sonar-meta
                        touch sonar-meta/projects.txt
                        if [ ! -s sonar-meta/projects.txt ]; then
                            warn "sonar-meta/projects.txt missing or empty; nothing to export"
                            TOOL_ERR=1
                        fi

                        # fd 3 keeps the project list away from commands that read stdin
                        while IFS='|' read -r PROJECT DIR <&3; do
                            section "${PROJECT} (${DIR})"

                            # The scanner only uploads the report; SonarQube processes it
                            # asynchronously. Wait on the exact task the scanner submitted.
                            META="sonar-meta/${PROJECT}-report-task.txt"
                            CE_TASK_ID=$(grep '^ceTaskId=' "${META}" 2>/dev/null | cut -d= -f2 || true)

                            if [ -z "${CE_TASK_ID}" ]; then
                                warn "No ceTaskId for ${PROJECT} (analysis failed?); skipping its export"
                                TOOL_ERR=1
                                continue
                            fi

                            log "Waiting for task ${CE_TASK_ID}..."
                            TIMEOUT=90
                            INTERVAL=3
                            ELAPSED=0
                            DONE="false"
                            while [ "${ELAPSED}" -lt "${TIMEOUT}" ]; do
                                HTTP=$(sq_code "${SONAR_HOST_URL}/api/ce/task?id=${CE_TASK_ID}")

                                # Any non-200 will not fix itself by waiting
                                if [ "${HTTP}" != "200" ]; then
                                    warn "ce/task returned HTTP ${HTTP:-000}; exporting without waiting"
                                    TOOL_ERR=1
                                    break
                                fi

                                STATUS=$(jq -r '.task.status // "UNKNOWN"' sonar-meta/ce-task.json)
                                if [ "${STATUS}" = "SUCCESS" ]; then
                                    ok "Processing finished after ${ELAPSED}s"
                                    DONE="true"
                                    break
                                elif [ "${STATUS}" = "FAILED" ] || [ "${STATUS}" = "CANCELED" ]; then
                                    warn "Task ${STATUS} on the server; exporting whatever is available"
                                    TOOL_ERR=1
                                    break
                                fi

                                log "status=${STATUS} (${ELAPSED}/${TIMEOUT}s)"
                                sleep "${INTERVAL}"
                                ELAPSED=$((ELAPSED + INTERVAL))
                            done

                            if [ "${DONE}" != "true" ] && [ "${ELAPSED}" -ge "${TIMEOUT}" ]; then
                                warn "Timed out waiting for ${PROJECT}; exported data may be stale"
                                TOOL_ERR=1
                            fi

                            log "Exporting reports for ${PROJECT}..."

                            # Quality gate status
                            sq_get "${SONAR_HOST_URL}/api/qualitygates/project_status?projectKey=${PROJECT}" \
                                -o "sonar-reports/${PROJECT}-qualitygate.json" \
                                || { warn "quality gate export failed for ${PROJECT}"; TOOL_ERR=1; }

                            # Unresolved issues, worst first, so the 500-issue cap only
                            # ever truncates Minor/Info.
                            sq_get "${SONAR_HOST_URL}/api/issues/search?components=${PROJECT}&ps=500&resolved=false&s=SEVERITY&asc=false" \
                                -o "sonar-reports/${PROJECT}-issues.json" \
                                || { warn "issues export failed for ${PROJECT}"; TOOL_ERR=1; }

                            # Key metrics
                            sq_get "${SONAR_HOST_URL}/api/measures/component?component=${PROJECT}&metricKeys=bugs,vulnerabilities,code_smells,coverage,duplicated_lines_density,security_hotspots" \
                                -o "sonar-reports/${PROJECT}-metrics.json" \
                                || { warn "metrics export failed for ${PROJECT}"; TOOL_ERR=1; }

                            # Console summary (never fails the stage)
                            GATE=$(jq -r '.projectStatus.status // "?"' "sonar-reports/${PROJECT}-qualitygate.json" 2>/dev/null || echo "?")
                            BUGS=$(jq -r '[.component.measures[]? | select(.metric=="bugs") | .value][0] // "?"' "sonar-reports/${PROJECT}-metrics.json" 2>/dev/null || echo "?")
                            VULNS=$(jq -r '[.component.measures[]? | select(.metric=="vulnerabilities") | .value][0] // "?"' "sonar-reports/${PROJECT}-metrics.json" 2>/dev/null || echo "?")
                            TOTAL=$(jq -r '.total // "?"' "sonar-reports/${PROJECT}-issues.json" 2>/dev/null || echo "?")
                            log "${PROJECT}: gate=${GATE} bugs=${BUGS} vulns=${VULNS} open_issues=${TOTAL}"
                            if [ "${GATE}" = "ERROR" ]; then GATE_ERRORS=$((GATE_ERRORS + 1)); fi
                        done 3< sonar-meta/projects.txt

                        echo ""
                        log "Reports:"
                        ls -la sonar-reports/

                        if [ "${GATE_SONAR:-false}" = "true" ] && [ "${GATE_ERRORS}" -gt 0 ]; then
                            die "Gate (GATE_SONAR): ${GATE_ERRORS} project(s) failed the SonarQube quality gate"
                        fi
                        finish "SonarQube export complete"
                    ''')
                }
            }
            post {
                always {
                    archiveArtifacts artifacts: 'sonar-reports/*.json', allowEmptyArchive: true
                }
            }
        }

        // ==============================================================
        // 10. Docker Run & Validate
        //    Runs FROM ${STABLE_DEPLOY_DIR} against ${STABLE_COMPOSE_FILE}
        //    with --no-build. Every relative bind mount in compose
        //    (./certs, ./Infra, ./Backend/*/logs) resolves here, NOT in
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

                            mkdir -p "${WORKSPACE}/build-info"
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" ps ${SERVICES} > "${WORKSPACE}/build-info/compose-ps.txt" 2>&1 || true

                            log "Listening ports on host (compose uses network_mode: host):"
                            ss -tlnp 2>/dev/null | grep -E ':(6382|9000|9001|9002|9003|9004|9005|9006|9007|9010)\\b' || warn "ss not available or no matching ports yet"

                            log "Container logs (last 20 lines):"
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" logs --no-color --tail=20 ${SERVICES} || true

                            # Smoke tests: healthy containers can still serve errors. A failure
                            # here is a tooling-level warning (UNSTABLE), not a hard failure.
                            # Endpoints come from the CONFIRM block; unset ones are skipped.
                            smoke() {
                                if retry 6 curl -ksSf --max-time 10 -o /dev/null "$2"; then
                                    ok "Smoke test passed: $1"
                                else
                                    warn "Smoke test FAILED: $1 ($2)"
                                    TOOL_ERR=1
                                fi
                            }
                            TOOL_ERR=0
                            case "${BUILD_TYPE:-Default}" in
                                Backend|Default)
                                    if [ -n "${API_BASE_URL:-}" ]; then
                                        smoke "API ${API_HEALTH_PATH:-/health}" "${API_BASE_URL}${API_HEALTH_PATH:-/health}"
                                    else
                                        log "API_BASE_URL not configured: API smoke test skipped"
                                    fi ;;
                            esac
                            case "${BUILD_TYPE:-Default}" in
                                Frontend|Default)
                                    if [ -n "${FRONTEND_URLS:-}" ] && [ -n "${FRONTEND_URLS// /}" ]; then
                                        for ENTRY in ${FRONTEND_URLS}; do
                                            smoke "UI ${ENTRY%%=*}" "${ENTRY#*=}"
                                        done
                                    else
                                        log "FRONTEND_URLS not configured: UI smoke tests skipped"
                                    fi ;;
                            esac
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

        // ==============================================================
        // 11. Frontend Static Artifact Scan
        //    The micro-frontends are single-spa bundles (no HTML served), so a
        //    conventional web scan does not apply. Instead we check what a
        //    bundle CAN leak: exposed source maps, plus response security
        //    headers. One entry per FRONTEND_URLS item; results are combined
        //    into the same frontend-assets.json the report builder reads.
        // ==============================================================
        stage('Frontend Static Artifact Scan') {
            when { expression { params.RUN_SECURITY_SCANS != false } }
            options { timeout(time: 15, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "Frontend static artifact scan"
                    mkdir -p zap-reports

                    TOOL_ERR=0
                    if [ -z "${FRONTEND_URLS:-}" ] || [ -z "${FRONTEND_URLS//[[:space:]]/}" ]; then
                        warn "FRONTEND_URLS is not configured; the frontend asset scan is skipped (see CONFIRM in the environment block)"
                        TOOL_ERR=1
                        finish "Frontend asset scan skipped"
                    fi

                    # Keep only characters that are safe inside JSON/markdown output
                    safe() { printf '%s' "$1" | tr -cd '[:alnum:]:/._?=&%#@+~-'; }
                    has_hdr() { if echo "$2" | grep -qi "^$1:"; then echo true; else echo false; fi; }

                    EXPOSED_ANY="false"
                    WORST="404"
                    DECLARED_ALL=""
                    HSTS_ALL="true"; XCTO_ALL="true"; XFO_ALL="true"; CSP_ALL="true"; LEAK_ANY="false"
                    BUNDLE_JSON=""
                    MD_ROWS=""
                    CHECKED=0

                    for ENTRY in ${FRONTEND_URLS:-}; do
                        NAME="${ENTRY%%=*}"
                        URL="${ENTRY#*=}"
                        section "Bundle: ${NAME}"
                        TMP="zap-reports/.bundle-$(safe "${NAME}").js"

                        if ! retry 3 curl -ksSf --max-time 15 -o "${TMP}" "${URL}"; then
                            warn "Bundle unreachable: ${URL}"
                            TOOL_ERR=1
                            continue
                        fi
                        CHECKED=$((CHECKED + 1))

                        # Which source map does the bundle point at?
                        DECLARED=$(tail -c 2048 "${TMP}" | grep -o 'sourceMappingURL=[^[:space:]]*' | tail -1 | cut -d= -f2 || true)
                        rm -f "${TMP}"
                        log "Declared sourceMappingURL: ${DECLARED:-none}"
                        if [ -n "${DECLARED}" ]; then DECLARED_ALL="${DECLARED_ALL}${DECLARED_ALL:+,}${NAME}:${DECLARED}"; fi

                        # Check the conventional name AND the declared one
                        BASEDIR="${URL%/*}"
                        CANDS="${URL}.map"
                        case "${DECLARED}" in
                            "")            ;;
                            data:*)        ;;
                            http:*|https:*) CANDS="${CANDS} ${DECLARED}" ;;
                            *)             CANDS="${CANDS} ${BASEDIR}/${DECLARED#./}" ;;
                        esac
                        CANDS=$(printf '%s\\n' ${CANDS} | sort -u)

                        B_EXPOSED="false"
                        B_STATUS="404"
                        for MAPURL in ${CANDS}; do
                            CODE=$(curl -ksS --max-time 10 -o /dev/null -w "%{http_code}" "${MAPURL}" || true)
                            CODE="${CODE:-000}"
                            log "  ${MAPURL} -> ${CODE}"
                            if [ "${CODE}" = "200" ]; then
                                B_EXPOSED="true"
                                B_STATUS="200"
                                MD_ROWS="${MD_ROWS}| ${NAME} | $(safe "${MAPURL}") | ${CODE} | YES |"$'\\n'
                            else
                                MD_ROWS="${MD_ROWS}| ${NAME} | $(safe "${MAPURL}") | ${CODE} | no |"$'\\n'
                                if [ "${B_STATUS}" != "200" ]; then B_STATUS="${CODE}"; fi
                            fi
                        done
                        B_STATUS=$((10#${B_STATUS}))

                        # Security headers on the bundle response
                        HDRS=$(curl -ksSI --max-time 10 "${URL}" || true)
                        if [ "$(has_hdr strict-transport-security "${HDRS}")" != "true" ]; then HSTS_ALL="false"; fi
                        if [ "$(has_hdr x-content-type-options "${HDRS}")" != "true" ]; then XCTO_ALL="false"; fi
                        if [ "$(has_hdr x-frame-options "${HDRS}")" != "true" ]; then XFO_ALL="false"; fi
                        if [ "$(has_hdr content-security-policy "${HDRS}")" != "true" ]; then CSP_ALL="false"; fi
                        if echo "${HDRS}" | grep -qiE '^server:.*[0-9]+\\.[0-9]+'; then LEAK_ANY="true"; fi

                        if [ "${B_EXPOSED}" = "true" ]; then
                            EXPOSED_ANY="true"
                            WORST="200"
                        elif [ "${WORST}" != "200" ]; then
                            WORST="${B_STATUS}"
                        fi
                        BUNDLE_JSON="${BUNDLE_JSON}${BUNDLE_JSON:+,}{\\"name\\":\\"$(safe "${NAME}")\\",\\"url\\":\\"$(safe "${URL}")\\",\\"map_status\\":${B_STATUS},\\"exposed\\":${B_EXPOSED}}"
                    done

                    if [ "${CHECKED}" -eq 0 ]; then
                        warn "No frontend bundle could be checked; no report written (the PDF will show this area as Not run)"
                        TOOL_ERR=1
                        finish "Frontend asset scan incomplete"
                    fi
                    WORST=$((10#${WORST}))

                    {
                        echo "# Frontend Asset Security Report"
                        echo ""
                        echo "## Source Map Exposure"
                        echo "| Bundle | Map URL | HTTP Status | Exposed |"
                        echo "|---|---|---|---|"
                        printf '%s' "${MD_ROWS}"
                        echo ""
                        if [ "${EXPOSED_ANY}" = "true" ]; then
                            echo "**Result: FAIL** — at least one source map is publicly accessible."
                            echo "Fix: set devtool:false (or a hidden source map) in the webpack config for"
                            echo "production builds, or block *.map at the web-server layer."
                        else
                            echo "**Result: PASS**"
                        fi
                        echo ""
                        echo "## Response Security Headers (present on every checked bundle)"
                        echo "| Header | Present |"
                        echo "|---|---|"
                        echo "| Strict-Transport-Security | ${HSTS_ALL} |"
                        echo "| X-Content-Type-Options | ${XCTO_ALL} |"
                        echo "| X-Frame-Options | ${XFO_ALL} |"
                        echo "| Content-Security-Policy | ${CSP_ALL} |"
                        echo "| Server header leaks a version (any bundle) | ${LEAK_ANY} |"
                    } > zap-reports/frontend-assets.md

                    printf '{"source_map":{"http_status":%s,"exposed":%s,"declared_map":"%s","shipped_maps":"n/a"},"headers":{"hsts":%s,"x_content_type_options":%s,"x_frame_options":%s,"csp":%s,"server_version_leak":%s},"bundles":[%s]}\\n' \
                        "${WORST}" "${EXPOSED_ANY}" "$(safe "${DECLARED_ALL}")" \
                        "${HSTS_ALL}" "${XCTO_ALL}" "${XFO_ALL}" "${CSP_ALL}" "${LEAK_ANY}" "${BUNDLE_JSON}" \
                        > zap-reports/frontend-assets.json

                    cat zap-reports/frontend-assets.md

                    if [ "${EXPOSED_ANY}" = "true" ]; then
                        warn "Frontend asset check finished: a source map IS exposed (non-gating)"
                    else
                        ok "Frontend asset check finished: no source map exposed"
                    fi
                    finish "Frontend asset scan complete"
                ''')
            }
            post {
                always {
                    archiveArtifacts artifacts: 'zap-reports/frontend-assets.*', allowEmptyArchive: true
                }
            }
        }

        // ==============================================================
        // 12. ZAP API Scan
        //    The API gateway is the DAST target (API_BASE_URL), driven by its
        //    OpenAPI document (OPENAPI_SPEC). ACTIVE scan: it sends crafted
        //    requests (including POST/DELETE) to every endpoint.
        //    CONFIRM before enabling: the CI stack, in particular ai-soc, must
        //    not be connected to real external systems or paid APIs.
        // ==============================================================
        stage('VAPT- ZAP API Scan') {
            when { expression { params.RUN_SECURITY_SCANS != false } }
            options { timeout(time: 60, unit: 'MINUTES') }
            steps {
                ciSh('''
                    section "ZAP API scan"
                    mkdir -p zap-reports build-info
                    chmod 777 zap-reports

                    TOOL_ERR=0

                    if [ -z "${API_BASE_URL:-}" ] || [ -z "${OPENAPI_SPEC:-}" ]; then
                        warn "ZAP is not configured: set API_BASE_URL and OPENAPI_SPEC in the environment block (see CONFIRM). Scan skipped."
                        TOOL_ERR=1
                        finish "ZAP API scan skipped"
                    fi

                    log "Verifying API is reachable: ${API_BASE_URL}${API_HEALTH_PATH:-/health}"
                    if ! retry 3 curl -ksSf --max-time 10 -o /dev/null "${API_BASE_URL}${API_HEALTH_PATH:-/health}"; then
                        docker compose -f "${STABLE_COMPOSE_FILE}" logs --no-color --tail=40 dist-api-gateway || true
                        die "API unreachable"
                    fi
                    ok "API reachable"

                    log "Fetching the OpenAPI document (${OPENAPI_SPEC})..."
                    case "${OPENAPI_SPEC}" in
                        container:*)
                            SPEC_REST="${OPENAPI_SPEC#container:}"
                            SPEC_SVC="${SPEC_REST%%:*}"
                            SPEC_PATH="${SPEC_REST#*:}"
                            SPEC_CID=$(docker compose -f "${STABLE_COMPOSE_FILE}" ps -q "${SPEC_SVC}")
                            [ -n "${SPEC_CID}" ] || die "Container for service '${SPEC_SVC}' not found"
                            docker cp "${SPEC_CID}:${SPEC_PATH}" zap-reports/openapi.yaml
                            ;;
                        url:*)
                            retry 3 curl -ksSf --max-time 30 -o zap-reports/openapi.yaml "${OPENAPI_SPEC#url:}"
                            ;;
                        *)
                            die "OPENAPI_SPEC must start with 'container:' or 'url:' (got: ${OPENAPI_SPEC})"
                            ;;
                    esac
                    chmod 644 zap-reports/openapi.yaml
                    ok "Spec fetched ($(wc -l < zap-reports/openapi.yaml) lines)"

                    # The spec lists relative / environment-specific server URLs that ZAP
                    # cannot turn into requests from a file. Point `servers` at the API.
                    log "Patching servers block to ${API_BASE_URL}..."
                    docker run --rm \
                        --user "$(id -u):$(id -g)" \
                        -v "${WORKSPACE}/zap-reports:/work" \
                        "${YQ_IMAGE}" \
                        eval '.servers = [{"url": "'"${API_BASE_URL}"'"}]' \
                        /work/openapi.yaml > zap-reports/openapi-patched.yaml
                    chmod 644 zap-reports/openapi-patched.yaml
                    ok "Patched spec ready"

                    log "ZAP API scan (OpenAPI, patched spec) with ${ZAP_IMAGE}"
                    docker rm -f "${CI_PREFIX}-zap-${BUILD_NUMBER}" >/dev/null 2>&1 || true

                    # Exit codes of zap-api-scan.py: 0 clean, 1 FAIL rules, 2 WARN rules,
                    # 3 tool error; 124 = our timeout. Findings are never fatal here.
                    # --network host: ZAP reaches the app on localhost; -P keeps ZAP's own
                    # listener off port 8080.
                    if timeout --kill-after=30s 45m docker run --rm \
                            --name "${CI_PREFIX}-zap-${BUILD_NUMBER}" \
                            --network host \
                            --memory 3g \
                            --security-opt no-new-privileges --cap-drop ALL \
                            -v "${WORKSPACE}/zap-reports:/zap/wrk:rw" \
                            "${ZAP_IMAGE}" \
                            zap-api-scan.py \
                            -t "/zap/wrk/openapi-patched.yaml" \
                            -z "-config scanner.ignoreAllSSLErrors=true" \
                            -f openapi \
                            -P 8091 \
                            -r api-scan.html \
                            -J api-scan.json; then
                        ZAP_RC=0
                    else
                        ZAP_RC=$?
                    fi
                    docker rm -f "${CI_PREFIX}-zap-${BUILD_NUMBER}" >/dev/null 2>&1 || true

                    case "${ZAP_RC}" in
                        0)   ok "ZAP finished: no warnings or failures" ;;
                        1)   warn "ZAP finished: at least one FAIL-level rule fired (findings, non-gating)" ;;
                        2)   log "ZAP finished: warnings present (expected)" ;;
                        124|137) warn "ZAP timed out after 45 minutes"; TOOL_ERR=1 ;;
                        *)   warn "ZAP exited with ${ZAP_RC} (tool error)"; TOOL_ERR=1 ;;
                    esac

                    echo "zap image:    ${ZAP_IMAGE} ($(docker image inspect --format '{{index .RepoDigests 0}}' "${ZAP_IMAGE}" 2>/dev/null || echo 'digest unknown'))" >> build-info/tools.txt

                    log "ZAP reports:"
                    ls -la zap-reports

                    HIGH=0
                    if [ -s zap-reports/api-scan.json ] && jq empty zap-reports/api-scan.json 2>/dev/null; then
                        HIGH=$(jq '[.site[]?.alerts[]? | select(.riskcode == "3")] | length' zap-reports/api-scan.json)
                        MEDIUM=$(jq '[.site[]?.alerts[]? | select(.riskcode == "2")] | length' zap-reports/api-scan.json)
                        log "ZAP alert types: High=${HIGH} Medium=${MEDIUM}"
                    else
                        warn "api-scan.json missing or invalid; the API scan did not produce usable results"
                        TOOL_ERR=1
                    fi

                    if [ "${GATE_ZAP:-false}" = "true" ] && [ "${HIGH}" -gt 0 ]; then
                        die "Gate (GATE_ZAP): ${HIGH} High-risk alert type(s) found"
                    fi
                    finish "ZAP API scan complete"
                ''')
            }
            post {
                always {
                    sh 'docker rm -f "${CI_PREFIX}-zap-${BUILD_NUMBER}" >/dev/null 2>&1 || true'
                    publishHTML(target: [
                        allowMissing         : true,
                        alwaysLinkToLastBuild: true,
                        keepAll              : true,
                        reportDir            : 'zap-reports',
                        reportFiles          : 'api-scan.html',
                        reportName           : 'VAPT- ZAP API Report'
                    ])
                    archiveArtifacts artifacts: 'zap-reports/*.json,zap-reports/*.html,zap-reports/openapi*.yaml,build-info/tools.txt',
                                     allowEmptyArchive: true
                }
            }
        }
    }

    // ==============================================================
    // post  (same order as tb-SOAR: always -> outcome handlers -> cleanup)
    // ==============================================================
    post {
        always {
            // 1) Diagnostics: always collected, so a failed run leaves evidence
            //    behind even though cleanWs() runs afterwards.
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
                        
                        # Timeout prevents hanging if a container is in a restart loop
                        timeout 20s docker compose -f "${STABLE_COMPOSE_FILE}" \
                            logs --no-color --timestamps --tail=2000 > diagnostics/compose.log 2>&1 || \
                            echo "⚠️ Timeout or error collecting compose logs" >> diagnostics/compose.log

                        # Remove this product's scanner containers if a stage was aborted mid-run
                        STALE=$(docker ps -aq --filter "name=^${CI_PREFIX}-" || true)
                        if [ -n "${STALE}" ]; then docker rm -f ${STALE} >/dev/null 2>&1 || true; fi
                        ls -la diagnostics
                    ''')
                    archiveArtifacts artifacts: 'diagnostics/*,build-info/*', allowEmptyArchive: true
                } catch (err) {
                    echo "⚠️ Diagnostics collection failed: ${err.message}"
                }
            }

            // 2) Security summary: console banner + build description
            script {
                try {
                    ciSh('''
                        mkdir -p security-report
                        trivy="n/a"; zap="n/a"; sonar="n/a"; secrets="n/a"

                        if compgen -G "trivy-reports/*.json" >/dev/null; then
                            trivy=$(jq -s -r '[.[] | .Results[]?.Vulnerabilities[]? | {k: ((.VulnerabilityID // "") + "|" + (.PkgName // "") + "|" + (.InstalledVersion // "")), s: .Severity}] | unique_by(.k) | (map(select(.s == "CRITICAL")) | length | tostring) + "C/" + (map(select(.s == "HIGH")) | length | tostring) + "H"' trivy-reports/*.json 2>/dev/null || echo "n/a")
                        fi

                        if [ -s zap-reports/api-scan.json ]; then
                            zap=$(jq -r '[.site[]?.alerts[]? | .riskcode] | (map(select(. == "3")) | length | tostring) + "H/" + (map(select(. == "2")) | length | tostring) + "M" ' zap-reports/api-scan.json 2>/dev/null || echo "n/a")
                        fi

                        if [ -s secret-reports/gitleaks.json ]; then
                            secrets=$(jq 'length' secret-reports/gitleaks.json 2>/dev/null || echo "n/a")
                        fi

                        # Nine Sonar projects: one compact figure instead of nine lines
                        if compgen -G "sonar-reports/*-qualitygate.json" >/dev/null; then
                            total=0; failed=0; failed_keys=""
                            for f in sonar-reports/*-qualitygate.json; do
                                key=$(basename "${f}" -qualitygate.json)
                                st=$(jq -r '.projectStatus.status // "?"' "${f}" 2>/dev/null || echo "?")
                                total=$((total + 1))
                                if [ "${st}" = "ERROR" ]; then
                                    failed=$((failed + 1))
                                    failed_keys="${failed_keys}${key} "
                                fi
                            done
                            sonar="${failed}/${total} gates failed"
                            if [ -n "${failed_keys}" ]; then sonar="${sonar} (${failed_keys% })"; fi
                        fi

                        echo ""
                        echo "════════ SECURITY SUMMARY (build #${BUILD_NUMBER}) ════════"
                        echo "  Trivy  : ${trivy}   (unique CRITICAL/HIGH)"
                        echo "  ZAP    : ${zap}   (High/Medium alert types)"
                        echo "  Sonar  : ${sonar}"
                        echo "  Secrets: ${secrets}   (potential secrets in git history, redacted)"
                        echo "════════════════════════════════════════════════════"

                        echo "Trivy ${trivy} | ZAP ${zap} | Sonar ${sonar} | Secrets ${secrets}" > security-report/summary.txt
                    ''')
                    if (fileExists('security-report/summary.txt')) {
                        currentBuild.description = readFile('security-report/summary.txt').trim()
                    }
                } catch (err) {
                    echo "⚠️ Security summary failed: ${err.message}"
                }
            }

            // 3) Consolidated PDF report + Cursor fix-prompt (Cursor-Prompt-N.md,
            //    written by the same container): built even when an earlier stage
            //    failed (or a gate stopped the pipeline), so they can be partial.
            //    Wrapped in try/catch so reporting never changes the build result.
            //    Runs before cleanup, so the workspace is still intact.
            script {
                try {
                    withEnv(["BUILD_RESULT=${currentBuild.currentResult}"]) {
                        ciSh('''
                            REPORT_SRC="Infrastructure/report-builder"

                            if [ ! -f "${REPORT_SRC}/Dockerfile" ]; then
                                warn "${REPORT_SRC} not found; skipping consolidated report (copy it from tb-SOAR)"
                                exit 0
                            fi

                            # World-writable: the report container runs as the Jenkins UID
                            # but the mount is created first, so keep it open for cleanWs().
                            mkdir -p security-report
                            chmod 777 security-report

                            log "Building report-builder image..."
                            docker build -q -t "${REPORT_BUILDER_IMAGE}" "${REPORT_SRC}"

                            COMMIT=$(git rev-parse HEAD 2>/dev/null || echo unknown)

                            log "Generating consolidated report..."
                            docker run --rm \
                                --user "$(id -u):$(id -g)" \
                                --memory 1g \
                                --security-opt no-new-privileges --cap-drop ALL \
                                -e HOME=/tmp \
                                -v "${WORKSPACE}:/workspace:ro" \
                                -v "${WORKSPACE}/security-report:/out" \
                                "${REPORT_BUILDER_IMAGE}" \
                                --workspace /workspace \
                                --out /out \
                                --product "tb-CyberSIO" \
                                --build-number "${BUILD_NUMBER}" \
                                --branch "${BRANCH_NAME:-unknown}" \
                                --commit "${COMMIT}" \
                                --build-url "${BUILD_URL}" \
                                --result "${BUILD_RESULT}"

                            ls -la security-report
                        ''')
                    }
                    archiveArtifacts artifacts: 'security-report/*.pdf,security-report/summary.txt,security-report/Cursor-Prompt-*.md', allowEmptyArchive: true
                } catch (err) {
                    echo "⚠️ Consolidated report failed: ${err.message}"
                }
            }
        }
        success {
            echo "🎉 BUILD SUCCESSFUL"
            sh 'docker images | grep -E "root-config|root-container|shared-lib|tb-rbac|tb-cybersio|tb-thirdparty|dist-api|ai-soc" || true'
            script { notifyEmail('Build SUCCESSFUL.') }
        }
        unstable {
            echo "⚠️ BUILD UNSTABLE — a scanner or check had a tooling problem; see the warnings above"
            script { notifyEmail('Build finished UNSTABLE: a scanner or check had a tooling problem, so some results are incomplete.') }
        }
        failure {
            echo "❌ BUILD FAILED"
            echo "📋 Check logs above for details; diagnostics/ is archived with the build"
            script { notifyEmail('Build FAILED.') }
        }
        aborted {
            echo "🛑 BUILD ABORTED (manual abort or timeout)"
            script { notifyEmail('Build was ABORTED (manual abort or timeout).') }
        }

        // cleanup runs AFTER all stage-level post blocks, the report and the
        // e-mails, so artifacts are never wiped early. (Previously cleanWs()
        // sat in always{}, which would have removed the workspace before the
        // report step.)
        cleanup {
            script {
                try {
                    ciSh('''
                        section "Docker housekeeping"
                        # Only dangling images / build cache older than 7 days.
                        # Running and tagged images are never touched.
                        # NEVER run `docker system prune -a --volumes`.
                        docker image prune -f --filter "until=168h" >/dev/null 2>&1 || true
                        
                        # We removed `docker builder prune` from here.
                        # Pruning on every build destroys the cache and makes the next build slow.
                        # Run a separate weekly cron job for `docker builder prune`.
                        
                        docker system df || true
                    ''')
                } catch (err) {
                    echo "⚠️ Docker housekeeping failed: ${err.message}"
                }
            }
            
            script {
                // Deleting a large .git history (unshallowed by Gitleaks) via 
                // the Jenkins cleanWs plugin is extremely slow. Do it natively.
                sh 'rm -rf .git || true'
            }
            cleanWs(deleteDirs: true, notFailBuild: true)
        }
    }
}
