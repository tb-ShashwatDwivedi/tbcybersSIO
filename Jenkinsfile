// =============================================================================
//  tb-CyberSIO CI  —  hardened pipeline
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
//  * Every ciSh step records its wall-clock time in build-info/timings.txt
//    (archived), so the next optimisation round is driven by numbers.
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
//  Security & reporting
//  --------------------
//    Secret Detection (Gitleaks) -> Trivy -> SonarQube (10 components) ->
//    Docker Run & Validate (deploy the CI stack) -> frontend asset scan + ZAP UI
//    scan -> ZAP API scan -> consolidated PDF (incl. the ZAP UI scan) + Cursor
//    prompt. E-mail goes out for SUCCESSFUL builds only; every outcome (success,
//    unstable, failure, aborted) is posted to Microsoft Teams. The runtime checks
//    need product endpoints: search this file for "CONFIRM". Until they are set,
//    those steps report UNSTABLE ("not configured") instead of guessing.
//
//  Speed-ups
//  ---------
//    * Build+Trivy, SonarQube(+export) and Gitleaks run as parallel branches.
//    * Docker Build skips services whose sources have not changed since the
//      last image built from them (state kept OUTSIDE the workspace in
//      ${CI_STATE_DIR}); --pull is refreshed every PULL_MAX_AGE_DAYS.
//    * Sonar: 2 concurrent analyses, truststore cached across builds,
//      ONE polling loop for all CE tasks.
//    * Frontend static scan runs next to the ZAP UI scan (HTTP GETs only).
//    * ZAP: bounded scans (real caps, see the ZAP_* variables) + UI scan.
//    * Pipeline durability tuned for a step-heavy job (see options{}).
//
//  Hardening in this revision
//  --------------------------
//    * Every scanner container has a CPU and PID cap, so one runaway tool cannot
//      starve the build or fork-bomb the shared Docker daemon.
//    * ZAP UI credentials env-file must be mode 600/400 or the stage refuses.
//
//  New in revision 3
//  -----------------
//    * ORDER FIX: Docker Run & Validate now runs BEFORE the frontend asset scan and
//      both ZAP scans. They used to run first, i.e. against the containers of the
//      PREVIOUS build (or failed with "unreachable" on a fresh agent).
//    * ZAP_MODE parameter: full (default, as before) | baseline (passive, minutes)
//      | off. How the scan ran is written to zap-reports/*-meta.json and shown in
//      the PDF, so a baseline or unauthenticated result never reads as a full one.
//    * The PDF now includes the ZAP UI scan (report-builder reads ui-scan.json).
//    * Docker Build: rebuild decision uses a hash of each service's build
//      definition (not the whole compose file), and Jenkinsfile/new_docs edits no
//      longer count as "repo-level change".
//    * Sonar: a component whose directory is unchanged since its last successful
//      analysis is not re-scanned (refreshed every SONAR_REFRESH_DAYS, or with
//      FORCE_FULL_BUILD). The server keeps its last analysis, which is exported.
//    * auth-v2 is now covered by Preflight and by Trivy in Backend-only runs.
//    * Gitleaks, keytool and report-builder containers run with --network none.
//    * E-mail: success only. Teams: all outcomes (counts and links, no findings).
//
//  Still deferred (see INFRA-XXX)
//  ------------------------------
//    * Unit tests inside the Dockerfiles: no backend has a `coverage` script,
//      ai-soc has no test framework, tb-rbac-backend is on jest 25 (EOL).
//      The report simply shows "Not run" for this area until that is fixed.
//    * Trivy still mounts /var/run/docker.sock (root-equivalent on the host).
//      The alternative (docker save | trivy --input) costs minutes per run.
//
//  Prerequisite in the repo: Infrastructure/report-builder (copied from
//  tb-SOAR and adapted). Without it the PDF/Cursor prompt step is skipped
//  with a warning; the build itself is unaffected.
//
//  Required plugins: Timestamper, Workspace Cleanup, Lockable Resources,
//  SonarQube Scanner, HTML Publisher, Email Extension (emailext), Credentials
//  Binding. Teams needs NO plugin: a "Secret text" credential holding the
//  Teams Workflows webhook URL (id: see TEAMS_CREDENTIAL_ID) and agent egress
//  to that webhook's host.
//  Remove `lock(resource: ...)` from options{} if Lockable Resources is
//  absent; the pipeline will not parse without the plugin.
// =============================================================================

def FRONTEND_SERVICES = ["shared-lib", "root-config", "root-container", "tb-cybersio-ui", "tb-thirdparty-ui", "tb-rbac"]
def BACKEND_SERVICES  = ["dist-api-gateway", "tb-rbac-backend", "ai-soc", "auth-v2"]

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

# Wall-clock of this step, appended to build-info/timings.txt (absolute path:
# some steps cd away from the workspace). Never changes the step's exit code.
_timing() {
    mkdir -p "${WORKSPACE:-.}/build-info" 2>/dev/null || return 0
    echo "${STAGE_NAME:-step} | ${SECONDS}s" >> "${WORKSPACE:-.}/build-info/timings.txt" 2>/dev/null || true
}
trap '_timing; echo "⏱  ${STAGE_NAME:-step}: ${SECONDS}s"' EXIT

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
    // label: shows the stage name on the step in the Pipeline Steps view
    def rc = sh(script: prelude + body, returnStatus: true, label: (env.STAGE_NAME ?: 'shell'))
    if (rc == 10) {
        // Remembered for the Teams message (several parallel stages may add to it).
        env.UNSTABLE_STAGES = (env.UNSTABLE_STAGES ? env.UNSTABLE_STAGES + ', ' : '') + (env.STAGE_NAME ?: 'shell')
        unstable('Tooling problem in this step (see log); results are incomplete')
    } else if (rc != 0) {
        if (!env.FAILED_STAGE) { env.FAILED_STAGE = env.STAGE_NAME ?: 'shell' }
        error("Shell step failed with exit code ${rc}")
    }
}

/**
 * Send the build e-mail (Email Extension, same SMTP setup as tb-SOAR).
 * Called ONLY from post{ success }: unstable, failed and aborted builds are
 * reported on Teams instead (see notifyTeams).
 * Never fails the build: a mail problem is only logged.
 * Called AFTER the security report was generated and BEFORE cleanWs(), so the
 * PDF is still in the workspace to be attached.
 */
def notifyEmail(String headline) {
    try {
        def result  = currentBuild.currentResult
        def summary = currentBuild.description ?: 'n/a'
        def body = """${headline}

Job:         ${env.JOB_NAME}
Build:       #${env.BUILD_NUMBER}
Branch:      ${env.BRANCH_NAME ?: env.GIT_BRANCH_NAME ?: 'unknown'}
Scope:       ${params.BUILD_TYPE}
Result:      ${result}
Duration:    ${currentBuild.durationString}

Security:    ${summary}

Build page:  ${env.BUILD_URL}
Console:     ${env.BUILD_URL}console
Report PDF:  ${env.BUILD_URL}artifact/security-report/DevSecOps-Report-${env.BUILD_NUMBER}.pdf
Cursor fix:  ${env.BUILD_URL}artifact/security-report/Cursor-Prompt-${env.BUILD_NUMBER}.md
"""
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

/**
 * Post the build outcome to a Microsoft Teams channel (Workflows webhook, Adaptive Card).
 *  - The webhook URL is a Jenkins "Secret text" credential (TEAMS_CREDENTIAL_ID), never in
 *    Git. It reaches curl through a config on stdin, so it never shows up in a command line.
 *  - Counts, ratings and links only: no finding text, no secret values (safe for a chat channel).
 *  - Card: header (status), commit, scope/images/trigger, failed/incomplete stages, security
 *    posture counters, a Show/Hide details toggle (results by area + 3 slowest steps), links.
 *  - NEVER changes the build result: a missing credential, a blocked egress or a Teams outage
 *    is only logged.
 * Called from the outcome blocks of post{}, after the report exists and before cleanWs().
 */
def notifyTeams(String status) {
    if ((env.TEAMS_ENABLED ?: 'true') != 'true' || params.NOTIFY_TEAMS == false) {
        echo "ℹ️ Teams notification is switched off (TEAMS_ENABLED / NOTIFY_TEAMS)"
        return
    }
    try {
        // "Started by user X", "Started by timer", ... (best effort, never fatal)
        def trigger = 'n/a'
        try {
            trigger = currentBuild.getBuildCauses().collect { it.shortDescription }.join('; ') ?: 'n/a'
        } catch (ignored) {
            trigger = 'n/a'
        }
        withCredentials([string(credentialsId: env.TEAMS_CREDENTIAL_ID, variable: 'TEAMS_WEBHOOK_URL')]) {
            withEnv([
                "TEAMS_STATUS=${status}",
                "TEAMS_TRIGGER=${trigger}",
                "TEAMS_RESULT=${currentBuild.currentResult}",
                "TEAMS_DURATION=${currentBuild.durationString.replace(' and counting', '')}",
                "TEAMS_FAILED_STAGE=${env.FAILED_STAGE ?: ''}",
                "TEAMS_UNSTABLE_STAGES=${env.UNSTABLE_STAGES ?: ''}",
                "TEAMS_SUMMARY=${currentBuild.description ?: ''}"
            ]) {
                ciSh('''
                    section "Teams notification"
                    mkdir -p security-report build-info

                    # Inputs. Every file is optional: a missing one becomes /dev/null and the
                    # card shows the fallback (counts and links only, never finding text).
                    POSTURE_FILE="security-report/posture.json"
                    HAS_REPORT=false
                    P_LEVEL="na"
                    if [ -s "${POSTURE_FILE}" ] && jq empty "${POSTURE_FILE}" 2>/dev/null; then
                        HAS_REPORT=true
                        P_LEVEL=$(jq -r '.posture.level // "na"' "${POSTURE_FILE}")
                    else
                        POSTURE_FILE=/dev/null
                    fi
                    SUMMARY_FILE="build-info/build-summary.json"
                    { [ -s "${SUMMARY_FILE}" ] && jq empty "${SUMMARY_FILE}" 2>/dev/null; } || SUMMARY_FILE=/dev/null
                    TIMINGS_FILE="build-info/timings.txt"
                    [ -s "${TIMINGS_FILE}" ] || TIMINGS_FILE=/dev/null

                    # "Fix prompt" button: only when something needs action AND the prompt file exists
                    # (it is archived with the build, so Jenkins' own login protects it).
                    HAS_PROMPT=false
                    if [ "${P_LEVEL}" = "action" ] && [ -s "security-report/Cursor-Prompt-${BUILD_NUMBER}.md" ]; then
                        HAS_PROMPT=true
                    fi

                    SHA=$(git rev-parse --short=8 HEAD 2>/dev/null || echo unknown)
                    SUBJECT=$(git log -1 --format=%s 2>/dev/null || true)

                    # Adaptive Card 1.4. Every status carries a shape-distinct emoji next to its
                    # colour, so the card also reads correctly without colour vision.
                    if ! jq -cn \\
                        --arg status "${TEAMS_STATUS}" \\
                        --arg job "${JOB_NAME}" \\
                        --arg result "${TEAMS_RESULT}" \\
                        --arg build "${BUILD_NUMBER}" \\
                        --arg branch "${BRANCH_NAME:-${GIT_BRANCH_NAME:-unknown}}" \\
                        --arg duration "${TEAMS_DURATION}" \\
                        --arg sha "${SHA}" \\
                        --arg subject "${SUBJECT}" \\
                        --arg scope "${BUILD_TYPE:-Default}" \\
                        --arg trigger "${TEAMS_TRIGGER:-n/a}" \\
                        --arg failed "${TEAMS_FAILED_STAGE:-}" \\
                        --arg unstable "${TEAMS_UNSTABLE_STAGES:-}" \\
                        --arg desc "${TEAMS_SUMMARY:-the report stage did not run}" \\
                        --arg url "${BUILD_URL}" \\
                        --arg hasprompt "${HAS_PROMPT}" \\
                        --slurpfile posture "${POSTURE_FILE}" \\
                        --slurpfile images "${SUMMARY_FILE}" \\
                        --rawfile timings "${TIMINGS_FILE}" \\
                        '
                        def lvl: {
                          action: {e: "❌", w: "FIX",    c: "Attention"},
                          review: {e: "⚠️", w: "REVIEW", c: "Warning"},
                          clean:  {e: "✅", w: "PASS",   c: "Good"},
                          na:     {e: "➖", w: "N/A",    c: "Default"}
                        }[.] // {e: "➖", w: "N/A", c: "Default"};
                        def tb($t): {type: "TextBlock", text: $t, wrap: true};
                        def eyebrow($t): tb($t) + {size: "Small", weight: "Bolder", isSubtle: true};
                        def mmss: (. / 60 | floor | tostring) + "m " + (. % 60 | tostring) + "s";
                        def counter($n; $label; $color):
                          {type: "Column", width: "stretch", items: [
                            tb($n | tostring) + {size: "ExtraLarge", weight: "Bolder", horizontalAlignment: "Center"}
                              + (if $n > 0 and $color != "Default" then {color: $color} else {} end),
                            tb($label) + {size: "Small", isSubtle: true, horizontalAlignment: "Center", spacing: "None"}
                          ]};
                        def toggle($id; $label; $visible):
                          {type: "Container", id: $id, isVisible: $visible,
                           selectAction: {type: "Action.ToggleVisibility", targetElements: ["details_show", "details_hide", "details_body"]},
                           items: [tb($label) + {color: "Accent", size: "Small", weight: "Bolder"}]};

                        ($result | {
                          SUCCESS:  {e: "✅", t: "Build succeeded",                             s: "good"},
                          UNSTABLE: {e: "⚠️", t: "Build unstable: some results are incomplete", s: "warning"},
                          FAILURE:  {e: "❌", t: "Build failed",                                s: "attention"}
                        }[.] // {e: "➖", t: ("Build " + .), s: "default"}) as $st

                        | ($posture[0] // null) as $p
                        | ($p.rows // []) as $rows
                        | ($p.posture // {level: "na", label: "Security report not available", detail: $desc}) as $pv
                        | ([$rows[] | .level] | {
                            action: (map(select(. == "action")) | length),
                            review: (map(select(. == "review")) | length),
                            clean:  (map(select(. == "clean"))  | length),
                            na:     (map(select(. != "action" and . != "review" and . != "clean")) | length)
                          }) as $cnt

                        | ($images[0] // null) as $img
                        | (if $img == null then "n/a"
                           elif ($img.built | length) == 0 then
                             (if ($img.skipped | length) == 0 then "n/a"
                              else "All " + ($img.skipped | length | tostring) + " unchanged, no rebuild needed" end)
                           else ($img.built | length | tostring) + " rebuilt (" + ($img.built | join(", ")) + "), "
                                + ($img.skipped | length | tostring) + " unchanged"
                           end) as $imgtxt

                        | ([$timings | split([10] | implode)[]
                            | select(length > 0)
                            | capture("^(?<s>.+) [|] (?<n>[0-9]+)s$")?
                            | select(.s | startswith("Declarative") | not)
                            | {s, n: (.n | tonumber)}]
                           | group_by(.s) | map(max_by(.n)) | sort_by(-.n) | .[0:3]) as $slow

                        | ([
                            {type: "Container", style: $st.s, bleed: true, items: [
                              eyebrow("TB-CYBERSIO  ·  CI PIPELINE"),
                              tb($st.e + "  " + $st.t) + {size: "Large", weight: "Bolder", spacing: "Small"},
                              tb("Build #" + $build + "   |   " + $branch + "   |   " + $duration) + {size: "Small", isSubtle: true, spacing: "None"}
                            ]},
                            {type: "ColumnSet", spacing: "Medium", columns: [
                              {type: "Column", width: "auto", items: [tb($sha) + {fontType: "Monospace", weight: "Bolder"}]},
                              {type: "Column", width: "stretch", items: [tb($subject[0:90]) + {maxLines: 2}]}
                            ]},
                            {type: "FactSet", facts: [
                              {title: "Scope", value: $scope},
                              {title: "Images", value: $imgtxt},
                              {title: "Trigger", value: $trigger}
                            ]}
                          ]
                          + (if $result == "FAILURE" and $failed != "" then
                              [{type: "Container", style: "attention", items: [tb("❌  **Failed stage:** " + $failed)]}] else [] end)
                          + (if $unstable != "" then
                              [{type: "Container", style: "warning", items: [tb("⚠️  **Incomplete results:** " + $unstable)]}] else [] end)
                          + [
                            {type: "Container", separator: true, spacing: "Large", items: (
                              [eyebrow("SECURITY POSTURE"),
                               tb(($pv.level | lvl.e) + "  " + ($pv.label // "n/a")) + {size: "Medium", weight: "Bolder", color: ($pv.level | lvl.c), spacing: "Small"}]
                              + (if $p == null then
                                  [tb($pv.detail // "") + {size: "Small", isSubtle: true, spacing: "Small"}]
                                 else
                                  [{type: "Container", style: "emphasis", spacing: "Small", items: [
                                    {type: "ColumnSet", columns: [
                                      counter($cnt.action; "❌  To fix";    "Attention"),
                                      counter($cnt.review; "⚠️  To review"; "Warning"),
                                      counter($cnt.clean;  "✅  Passed";    "Good"),
                                      counter($cnt.na;     "➖  Not run";   "Default")
                                    ]}]}]
                                 end))}
                          ]
                          + (if ($rows | length) > 0 or ($slow | length) > 0 then
                              [toggle("details_show"; "▸  Show security details"; true),
                               toggle("details_hide"; "▾  Hide security details"; false),
                               {type: "Container", id: "details_body", isVisible: false, items: (
                                 (if ($rows | length) > 0 then
                                   [eyebrow("RESULTS BY AREA")]
                                   + [$rows[] | (.level | lvl) as $l |
                                       {type: "ColumnSet", separator: true, spacing: "Small", columns: [
                                         {type: "Column", width: "96px", verticalContentAlignment: "Center", items: [
                                           tb($l.e + "  " + $l.w) + {size: "Small", weight: "Bolder", color: $l.c}]},
                                         {type: "Column", width: "stretch", items: [
                                           tb(.short // "") + {weight: "Bolder"},
                                           tb(.tool // "") + {size: "Small", isSubtle: true, spacing: "None"}]},
                                         {type: "Column", width: "auto", items: [
                                           tb(.metric // "") + {weight: "Bolder", color: $l.c, horizontalAlignment: "Right"},
                                           tb(.caption // "") + {size: "Small", isSubtle: true, horizontalAlignment: "Right", spacing: "None"}]}
                                       ]}]
                                  else [] end)
                                 + (if ($slow | length) > 0 then
                                     [eyebrow("SLOWEST STEPS") + {separator: true, spacing: "Medium"}]
                                     + [$slow[] | tb(.s + "   " + (.n | mmss)) + {size: "Small", spacing: "None"}]
                                    else [] end)
                               )}]
                             else [] end))
                          as $body

                        | ([{type: "Action.OpenUrl", title: "Open build", url: $url, style: "positive"}]
                          + (if $p != null then [{type: "Action.OpenUrl", title: "Security report", url: ($url + "artifact/security-report/DevSecOps-Report-" + $build + ".pdf")}] else [] end)
                          + (if $hasprompt == "true" then
                              [{type: "Action.OpenUrl", title: "Fix prompt", url: ($url + "artifact/security-report/Cursor-Prompt-" + $build + ".md")}] else [] end)
                          + [{type: "Action.OpenUrl", title: "Console", url: ($url + "console")}])
                          as $actions

                        | {type: "message", attachments: [{
                            contentType: "application/vnd.microsoft.card.adaptive", contentUrl: null,
                            content: {
                              "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
                              type: "AdaptiveCard", version: "1.4", msteams: {width: "Full"},
                              fallbackText: ($status + ": " + $job + " #" + $build),
                              body: $body, actions: $actions
                            }}]}
                        ' > build-info/teams-payload.json; then
                        warn "Could not build the Teams card (jq error above); nothing was sent"
                        exit 0
                    fi
                    log "Teams card: $(wc -c < build-info/teams-payload.json) bytes (report: ${HAS_REPORT})"

                    # The URL goes to curl through a config on stdin (never argv). --max-time keeps a
                    # blocked egress from stalling the build. Workflows webhooks answer 200 or 202.
                    HTTP=$(curl -sS --max-time 20 --config - \\
                        -H 'Content-Type: application/json' \\
                        -d @build-info/teams-payload.json \\
                        -o /dev/null -w '%{http_code}' \\
                        <<< "url = \\"${TEAMS_WEBHOOK_URL}\\"" || true)

                    case "${HTTP:-000}" in
                        2*)  ok "Teams notified (HTTP ${HTTP})" ;;
                        000) warn "Teams webhook not reachable from the agent (egress allowlist? the webhook host must be allowed)" ;;
                        *)   warn "Teams webhook answered HTTP ${HTTP}; the message was not delivered" ;;
                    esac
                    exit 0
                ''')
            }
        }
    } catch (err) {
        echo "⚠️ Could not send Teams notification: ${err.message}"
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
        // This job owns agent-local Docker state (running stack, host ports,
        // scanner containers). After a controller restart a resumed build would
        // continue against a state it no longer controls: abort instead.
        disableResume()
        // Hundreds of sh steps and parallel branches: skipping the per-step
        // durable state writes is measurably faster. Safe together with
        // disableResume(): a controller crash aborts the build either way.
        durabilityHint('PERFORMANCE_OPTIMIZED')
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
            description: 'Run Gitleaks, Trivy, SonarQube, frontend asset scan and ZAP (UI + API)'
        )
        booleanParam(
            name: 'FORCE_FULL_BUILD',
            defaultValue: false,
            description: 'Rebuild every in-scope image with --pull and re-analyse every SonarQube component, ignoring the unchanged-source skips'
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
            description: 'Fail the build if ZAP (UI or API scan) reports any High-risk alert'
        )
        booleanParam(
            name: 'GATE_SECRETS',
            defaultValue: false,
            description: 'Fail the build if Gitleaks detects any secret in the git history'
        )
        choice(
            name: 'ZAP_MODE',
            choices: ['full', 'baseline', 'off'],
            description: 'full = active scans (UI up to ~40 min, API up to ~45 min). baseline = passive UI scan + safe-mode API scan, no attacks sent (minutes). off = skip both ZAP scans'
        )
        booleanParam(
            name: 'NOTIFY_TEAMS',
            defaultValue: true,
            description: 'Post the build outcome to the Teams channel (needs the webhook credential, see TEAMS_CREDENTIAL_ID)'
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
        // The path is /home/jenkins/workspace/tb-CyberSIO on purpose: the
        // shared CD job packages exactly this directory. So anything written
        // here ships to customers (CI state lives in CI_STATE_DIR instead).
        //
        // CONFIRM: no Jenkins job may use this directory as its own workspace
        // (cleanWs/deleteDir would wipe the certs and compose file). This CI
        // job must therefore run under a different job name / workspace.
        //
        // ONE-TIME SETUP ON THE AGENT (as user jenkins):
        //   mkdir -p /home/jenkins/workspace/tb-CyberSIO/{certs,Infra}
        //   mkdir -p /home/jenkins/workspace/tb-CyberSIO/Backend/{ai-soc,tb-rbac-backend,dist-api-gateway}/logs
        //   cp <existing> /home/jenkins/workspace/tb-CyberSIO/docker-compose.yaml
        //   chmod 600 /home/jenkins/workspace/tb-CyberSIO/docker-compose.yaml
        STABLE_DEPLOY_DIR   = "/home/jenkins/workspace/tb-CyberSIO"
        STABLE_COMPOSE_FILE = "${STABLE_DEPLOY_DIR}/docker-compose.yaml"
        CERT_DIR            = "${STABLE_DEPLOY_DIR}/certs"
        INFRA_DIR           = "${STABLE_DEPLOY_DIR}/Infra"

        // Cross-build state (last-built commit per service, Sonar state and
        // truststore cache, patched OpenAPI cache). Kept OUTSIDE
        // STABLE_DEPLOY_DIR so the CD job never packages it, and outside every
        // workspace so it survives cleanWs(). Preflight moves the old
        // ${STABLE_DEPLOY_DIR}/.ci-state here once.
        CI_STATE_DIR        = "/home/jenkins/ci-state/tb-CyberSIO"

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

        // Concurrent service builds. Sized for 8 vCPU / 7.75 GiB while the Sonar
        // branch (2 x ~1.5-2 GiB) runs next to the build: 2 webpack/tsc builds
        // (~1.5 GiB each) + Sonar + Gitleaks stays inside the agent's RAM.
        // Raise to 3 only if SONAR_MAX_PARALLEL is lowered to 1.
        COMPOSE_PARALLEL_LIMIT = "2"

        // Base images are re-pulled (--pull) for a service at most this often.
        // A changed service between pulls is built on the cached base layers;
        // an unchanged one is skipped. The weekly pull keeps upstream security
        // patches flowing in; Trivy still scans every image on every run.
        PULL_MAX_AGE_DAYS = "7"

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

        // The pipeline clones ONCE, at Checkout. "full" fetches the whole history
        // (a leaked-then-deleted secret lives in history, and the unchanged-source
        // build skip needs the last-built commit); a number clones that many
        // commits; "none" clones depth=1 (Gitleaks sees one commit, and the skip
        // logic falls back to a full build when the old commit is missing).
        GITLEAKS_FETCH_DEPTH = "full"

        // Trivy images scanned concurrently (the vulnerability DB is downloaded
        // ONCE before the fan-out, see the Trivy stage).
        TRIVY_PARALLEL = "2"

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
        // Concurrent scanner containers (3g / 2 CPU each). 3 was too many next to a build.
        SONAR_MAX_PARALLEL = "2"
        // A component whose directory is unchanged is not re-analysed (the server keeps
        // its last analysis) - but never for longer than this many days, so new rules and
        // plugin updates still reach every project.
        SONAR_REFRESH_DAYS = "7"
        // ONE budget (seconds) for ALL Compute Engine tasks together, not per project.
        SONAR_CE_TIMEOUT = "300"

        // ------------------------------------------------------------------
        // ZAP bounds (CI-friendly, not an exhaustive pentest)
        // ------------------------------------------------------------------
        // -m: spider minutes (full scan only; zap-api-scan.py has no spider option).
        // -T: max minutes ZAP may take to START and finish PASSIVE scanning. It does
        //     NOT cap active rules, so the real caps are the scanner.max* options below.
        ZAP_SPIDER_MIN        = "5"
        ZAP_T_MIN             = "10"
        // Per-rule and per-scan active-scan caps (minutes), passed via -z.
        ZAP_RULE_MAX_MIN      = "10"
        ZAP_UI_SCAN_MAX_MIN   = "20"
        ZAP_API_SCAN_MAX_MIN  = "25"
        ZAP_UI_TIMEOUT        = "40m"
        // Cap for the passive modes (ZAP_MODE=baseline): spider + passive rules only.
        ZAP_BASELINE_TIMEOUT  = "20m"
        // A patched OpenAPI document is reused while Backend/ is byte-identical
        // (git tree hash) and the cache is younger than this many days.
        OPENAPI_REUSE_MAX_AGE_DAYS = "7"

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
        // The ZAP UI scan targets the origin of the root-config entry.
        FRONTEND_URLS   = "root-config=https://localhost:9000/tb-root-config.js root-container=https://localhost:9001/tb-root-container-cybersio.js shared-lib=https://localhost:9002/tb-shared.js tb-rbac=https://localhost:9003/tb-rbac.js tb-cybersio-ui=https://localhost:9004/tb-cybersio-ui.js tb-thirdparty-ui=https://localhost:9005/tb-thirdParty-ui.js"

        // CONFIRM (ZAP UI authentication): if the UI needs a login, enable these.
        // No credentials in Git: the env file lives on the agent (chmod 600, the
        // stage refuses anything looser) and holds ZAP_UI_USER=... / ZAP_UI_PASS=...
        // for the plan to reference as ${ZAP_UI_USER} / ${ZAP_UI_PASS}. The plan is
        // a ZAP Automation Framework YAML (browser-based authentication, spiderAjax,
        // activeScan, and a report job writing ui-scan.json / ui-scan.html to /zap/wrk).
        // While unset, the UI scan runs UNAUTHENTICATED and says so in the log.
        //   ZAP_UI_AUTH_PLAN     = "zap/ui-auth-plan.yaml"      // relative to STABLE_DEPLOY_DIR
        //   ZAP_UI_AUTH_ENV_FILE = ".zap-ui-auth.env"           // relative to STABLE_DEPLOY_DIR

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

        // Microsoft Teams (Workflows webhook). The URL lives ONLY in this Jenkins
        // "Secret text" credential. Teams is posted for every outcome; set
        // TEAMS_ENABLED to "false" (or untick NOTIFY_TEAMS) to silence it.
        // The agent needs egress to the webhook's host.
        TEAMS_ENABLED       = "true"
        TEAMS_CREDENTIAL_ID = "cybersio-teams-webhook"

        // Parameters exposed to shell steps as strings ("true"/"false").
        GATE_TRIVY       = "${params.GATE_TRIVY}"
        GATE_SONAR       = "${params.GATE_SONAR}"
        GATE_ZAP         = "${params.GATE_ZAP}"
        GATE_SECRETS     = "${params.GATE_SECRETS}"
        DEBUG_SHELL      = "${params.DEBUG_SHELL}"
        FORCE_FULL_BUILD = "${params.FORCE_FULL_BUILD}"
        // Defaults guard the very first run after a parameter was added.
        ZAP_MODE         = "${params.ZAP_MODE ?: 'full'}"
    }

    stages {

        // ==============================================================
        // 1. Checkout  (single clone; depth driven by GITLEAKS_FETCH_DEPTH)
        // ==============================================================
        stage('Checkout') {
            options { timeout(time: 20, unit: 'MINUTES') }
            steps {
                script {
                    deleteDir()

                    def depthCfg = env.GITLEAKS_FETCH_DEPTH ?: 'full'
                    def cloneOpt
                    if (depthCfg == 'full') {
                        cloneOpt = [$class: 'CloneOption', shallow: false, noTags: true, timeout: 30]
                    } else {
                        def d = (depthCfg == 'none') ? 1 : (depthCfg as int)
                        cloneOpt = [$class: 'CloneOption', depth: d, shallow: true, noTags: true, timeout: 30]
                    }
                    echo "🔎 Clone depth: ${depthCfg} (history for Gitleaks and for the unchanged-source build skip)"

                    def scmVars = checkout([
                        $class: 'GitSCM',
                        branches: scm.branches,
                        doGenerateSubmoduleConfigurations: false,
                        extensions: [cloneOpt],
                        submoduleCfg: [],
                        userRemoteConfigs: scm.userRemoteConfigs
                    ])
                    // BRANCH_NAME is only set by multibranch jobs. For this job
                    // take the branch from the checkout ("origin/develop" -> "develop").
                    def gitBranch = (scmVars?.GIT_BRANCH ?: '').replaceFirst(/^(refs\/remotes\/)?origin\//, '')
                    if (gitBranch) {
                        env.GIT_BRANCH_NAME = gitBranch
                    }
                    echo "🌿 Branch: ${env.BRANCH_NAME ?: env.GIT_BRANCH_NAME ?: 'unknown'}"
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

                    # Never overwrite the compose file, certs, .env (if any), the
                    # Infra dir that compose bind-mounts, or the CI state dir (a
                    # mirror with --delete would otherwise wipe the build-skip state).
                    EXCLUDES=(--exclude 'docker-compose.yaml' --exclude 'certs/' --exclude '.env' --exclude 'Infra/' --exclude '.ci-state/' --exclude '.zap-ui-auth.env')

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
              script {
                withEnv([
                    "BACKEND_NAMES=${BACKEND_SERVICES.join(' ')}",
                    "FRONTEND_NAMES=${FRONTEND_SERVICES.join(' ')}"
                ]) {
                ciSh('''
                    section "Preflight checks"

                    # ---- Compose files (both copies must exist) ----
                    [ -f "${DOCKER_COMPOSE_FILE}" ] || die "missing: ${DOCKER_COMPOSE_FILE} (workspace copy)"
                    [ -f "${STABLE_COMPOSE_FILE}" ] || die "missing: ${STABLE_COMPOSE_FILE} (stable dir)"

                    # ---- Per-service build contexts (from the two lists at the top of this file) ----
                    for d in $(for s in ${FRONTEND_NAMES}; do echo "Frontend/${s}"; done) \\
                             $(for s in ${BACKEND_NAMES}; do echo "Backend/${s}"; done) ; do
                        [ -f "${d}/Dockerfile" ]    || die "${d}/Dockerfile missing"
                        [ -f "${d}/.dockerignore" ] || die "${d}/.dockerignore missing"
                        [ -f "${d}/package.json" ]  || die "${d}/package.json missing"
                    done

                    # ---- Backend-only: split system-packages files ----
                    for b in ${BACKEND_NAMES}; do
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
                    # Runs BEFORE the parallel stage, so it can never remove a live scanner.
                    STALE_CONTAINERS=$(docker ps -aq --filter "name=^${CI_PREFIX}-" || true)
                    if [ -n "${STALE_CONTAINERS}" ]; then
                        warn "Removing stale ${CI_PREFIX}-* containers from an earlier aborted build"
                        docker rm -f ${STALE_CONTAINERS} >/dev/null
                    fi

                    mkdir -p "${CI_STATE_DIR}"

                    # ---- One-time move of CI state out of the packaged stable dir ----
                    OLD_CI_STATE="${STABLE_DEPLOY_DIR}/.ci-state"
                    if [ -d "${OLD_CI_STATE}" ] && [ "${OLD_CI_STATE}" != "${CI_STATE_DIR}" ]; then
                        if [ ! -e "${CI_STATE_DIR}/.migrated" ]; then
                            log "Copying CI state ${OLD_CI_STATE} -> ${CI_STATE_DIR}"
                            cp -a "${OLD_CI_STATE}/." "${CI_STATE_DIR}/"
                            date -u +%FT%TZ > "${CI_STATE_DIR}/.migrated"
                        fi
                        # Only removed after the copy above succeeded (set -e).
                        rm -rf "${OLD_CI_STATE}"
                        ok "CI state no longer inside ${STABLE_DEPLOY_DIR} (not packaged by CD)"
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
        // 7. Build & Scan (PARALLEL)
        //
        //    Branch 1  Docker Build -> Trivy      (Trivy needs the built images)
        //    Branch 2  Sonar analysis -> export   (source only, no stack needed)
        //    Branch 3  Gitleaks                   (git history only)
        //
        //    Why this is safe on ONE Docker daemon: the branches use distinct
        //    container names (all CI_PREFIX-<tool>-<key>-<build>), the stack is
        //    not up yet (no host-port use), Preflight already removed stale
        //    containers, and the only shared named volume (trivy-cache) is warmed
        //    once before Trivy fans out. Nothing here prunes images.
        //
        //    failFast is OFF on purpose: a gate failing in one branch must not
        //    discard the other branches' reports (the PDF is built from all).
        //    CPU budget on 8 vCPU: build 2 x ~2, Sonar 2 x 2 (capped), Trivy 2 x 1,
        //    Gitleaks 1: oversubscribed by design, the caps stop any ONE tool from
        //    taking everything. Memory on 7.75 GiB: build 2 x ~1.5, Sonar 2 x ~1.5-2,
        //    Gitleaks ~0.3. Lower SONAR_MAX_PARALLEL to 1 if the OOM killer shows up.
        // ==============================================================
        stage('Build & Scan') {
            failFast false
            parallel {

                // ------------------------------------------------------
                // Branch 1: Docker Build -> Trivy
                // ------------------------------------------------------
                stage('Build + Image Scan') {
                    stages {

                        // ==============================================
                        // Docker Build
                        //   Runs from ${WORKSPACE} so build.context
                        //   (./Frontend/..., ./Backend/...) resolves to the
                        //   fresh checkout. Only services whose sources
                        //   changed since their last SUCCESSFUL image build
                        //   are rebuilt (state: ${CI_STATE_DIR}/built).
                        // ==============================================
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
                                                Frontend) SCOPE="${FRONTEND_NAMES}" ;;
                                                Backend)  SCOPE="${BACKEND_NAMES}" ;;
                                                *)        SCOPE="${FRONTEND_NAMES} ${BACKEND_NAMES}" ;;
                                            esac

                                            # Bake mode (default in Compose 2.37+) loses job tracking
                                            # under load and fails with "NotFound: forwarding Ping".
                                            # Force the classic BuildKit client.
                                            export COMPOSE_BAKE=false
                                            # COMPOSE_PARALLEL_LIMIT comes from environment{} (see there).
                                            export COMPOSE_PARALLEL_LIMIT

                                            STATE_DIR="${CI_STATE_DIR}/built"
                                            mkdir -p "${STATE_DIR}"
                                            HEAD_SHA=$(git rev-parse HEAD)
                                            CFG_JSON=$(docker compose -f "${DOCKER_COMPOSE_FILE}" config --format json)

                                            # Hash of what can change an IMAGE (the service's build + image
                                            # definition). Environment values, ports and volumes do not, so
                                            # editing them in the compose file no longer rebuilds everything.
                                            build_hash_of() {
                                                echo "${CFG_JSON}" | jq -cS --arg s "$1" '.services[$s] | {build: .build, image: .image}' \\
                                                    | md5sum | cut -d' ' -f1
                                            }

                                            # Image tag of a service: its `image:` key, else compose's own
                                            # default <project>-<service> (NOT the bare service name).
                                            img_of() {
                                                echo "${CFG_JSON}" | jq -r --arg s "$1" --arg p "${COMPOSE_PROJECT_NAME}" \
                                                    '.services[$s].image // ($p + "-" + $s)'
                                            }

                                            log "CWD:          $(pwd)"
                                            log "Compose file: ${DOCKER_COMPOSE_FILE}"
                                            log "Scope (${BUILD_TYPE:-Default}): ${SCOPE}"
                                            log "COMPOSE_BAKE=false | COMPOSE_PARALLEL_LIMIT=${COMPOSE_PARALLEL_LIMIT}"

                                            # ---- Which services really need a build? ----
                                            # A service is SKIPPED only when ALL hold: its image exists
                                            # locally, it was last built from commit X (recorded only after a
                                            # successful build), its build definition is unchanged, its
                                            # base images were pulled < PULL_MAX_AGE_DAYS ago, and
                                            # `git diff X HEAD` is empty for its directory AND for any
                                            # repo-level file outside Frontend/, Backend/, Infrastructure/
                                            # (Jenkinsfile, new_docs/ and *.md do not count).
                                            # Any doubt (missing state, unknown commit, git error) = build.
                                            TO_BUILD=""
                                            SKIPPED=""
                                            PULL=""
                                            for s in ${SCOPE}; do
                                                if [ -d "Frontend/${s}" ]; then P="Frontend/${s}"; else P="Backend/${s}"; fi
                                                S="${STATE_DIR}/${s}"
                                                IMG=$(img_of "${s}")
                                                CUR_HASH=$(build_hash_of "${s}")
                                                PREV=""
                                                WHY=""

                                                if [ "${FORCE_FULL_BUILD:-false}" = "true" ]; then
                                                    WHY="FORCE_FULL_BUILD"; PULL="--pull"
                                                elif ! docker image inspect "${IMG}" >/dev/null 2>&1; then
                                                    WHY="image ${IMG} not present locally"
                                                elif [ ! -s "${S}.sha" ]; then
                                                    WHY="no earlier successful build recorded"
                                                elif [ "$(cat "${S}.compose" 2>/dev/null || true)" != "${CUR_HASH}" ]; then
                                                    WHY="build definition changed since its last build"
                                                elif [ ! -f "${S}.pulled" ] || [ -n "$(find "${S}.pulled" -mtime "+${PULL_MAX_AGE_DAYS}" 2>/dev/null || true)" ]; then
                                                    WHY="base images older than ${PULL_MAX_AGE_DAYS} days: refresh with --pull"; PULL="--pull"
                                                else
                                                    PREV=$(cat "${S}.sha")
                                                    if ! git cat-file -e "${PREV}^{commit}" 2>/dev/null; then
                                                        WHY="last built commit ${PREV:0:8} is not in this clone"
                                                    elif ! git diff --quiet "${PREV}" HEAD -- "${P}"; then
                                                        WHY="sources changed since ${PREV:0:8}"
                                                    elif [ -n "$(git diff --name-only "${PREV}" HEAD | grep -vE '^(Frontend|Backend)/|^Infrastructure/|^new_docs/|^Jenkinsfile$|^\\.git|\\.md$' || true)" ]; then
                                                        WHY="repo-level files changed since ${PREV:0:8}"
                                                    fi
                                                fi

                                                if [ -n "${WHY}" ]; then
                                                    log "BUILD  ${s}: ${WHY}"
                                                    TO_BUILD="${TO_BUILD}${TO_BUILD:+ }${s}"
                                                else
                                                    log "SKIP   ${s}: unchanged since ${PREV:0:8}, image ${IMG} present"
                                                    SKIPPED="${SKIPPED}${SKIPPED:+ }${s}"
                                                fi
                                            done

                                            if [ -z "${TO_BUILD}" ]; then
                                                ok "Nothing to build: all ${SCOPE// /, } images are up to date"
                                            else
                                                # Full Default run: let compose build everything it knows,
                                                # exactly like before (covers services outside the two lists).
                                                SERVICES="${TO_BUILD}"
                                                if [ "${BUILD_TYPE:-Default}" = "Default" ] && [ -z "${SKIPPED}" ]; then SERVICES=""; fi

                                                log "Building: ${TO_BUILD} ${PULL:+(with --pull)}"
                                                # --pull only when due (see above): it re-checks every base layer
                                                # on every run otherwise. retry covers transient registry/network
                                                # failures and the occasional BuildKit "forwarding Ping" hiccup.
                                                # shellcheck disable=SC2086
                                                retry 2 docker compose -f "${DOCKER_COMPOSE_FILE}" build \
                                                    ${PULL} \
                                                    --progress=plain \
                                                    ${SERVICES}

                                                # Recorded ONLY after the whole build succeeded.
                                                for s in ${TO_BUILD}; do
                                                    echo "${HEAD_SHA}"   > "${STATE_DIR}/${s}.sha"
                                                    build_hash_of "${s}" > "${STATE_DIR}/${s}.compose"
                                                    if [ -n "${PULL}" ]; then touch "${STATE_DIR}/${s}.pulled"; fi
                                                done
                                                ok "Build complete (built: ${TO_BUILD}; skipped: ${SKIPPED:-none})"
                                            fi

                                            # For the Teams card: which images were rebuilt / left unchanged.
                                            mkdir -p "${WORKSPACE}/build-info"
                                            jq -n --arg b "${TO_BUILD}" --arg s "${SKIPPED}" \\
                                                '{built: ($b | split(" ") | map(select(length > 0))), skipped: ($s | split(" ") | map(select(length > 0)))}' \\
                                                > "${WORKSPACE}/build-info/build-summary.json"

                                            docker images | grep -E 'root-config|root-container|shared-lib|tb-rbac|tb-cybersio|tb-thirdparty|dist-api|ai-soc' || true
                                        ''')
                                    }
                                }
                            }
                        }

                        // ==============================================
                        // Trivy Container Scan (images from Docker Build, pre-deploy)
                        //   EVERY in-scope image is scanned, built or skipped:
                        //   the vulnerability DB changes daily even when the code
                        //   does not. Filtered by BUILD_TYPE.
                        // ==============================================
                        stage('VAPT- Trivy Container Scan') {
                            when { expression { params.RUN_SECURITY_SCANS != false } }
                            options { timeout(time: 60, unit: 'MINUTES') }
                            steps {
                              script {
                                withEnv([
                                    "BACKEND_NAMES=${BACKEND_SERVICES.join(' ')}",
                                    "FRONTEND_NAMES=${FRONTEND_SERVICES.join(' ')}"
                                ]) {
                                ciSh('''
                                    section "Trivy container scan"

                                    # World-writable: Trivy runs as root inside its container, so report
                                    # files are root-owned. An open directory lets cleanWs() (running as
                                    # jenkins) still delete them afterwards.
                                    mkdir -p trivy-reports trivy-logs build-info
                                    chmod 777 trivy-reports
                                    log "Trivy image: ${TRIVY_IMAGE}"

                                    # Service -> image tag: the `image:` key, else compose's default
                                    # <project>-<service> (same rule as the Docker Build stage).
                                    CFG_JSON=$(docker compose -f "${DOCKER_COMPOSE_FILE}" config --format json)
                                    img_of() {
                                        echo "${CFG_JSON}" | jq -r --arg s "$1" --arg p "${COMPOSE_PROJECT_NAME}" \
                                            '.services[$s].image // ($p + "-" + $s)'
                                    }

                                    case "${BUILD_TYPE:-Default}" in
                                        Frontend) NAMES="${FRONTEND_NAMES}" ;;
                                        Backend)  NAMES="${BACKEND_NAMES}" ;;
                                        *)        NAMES="" ;;
                                    esac
                                    if [ -n "${NAMES}" ]; then
                                        IMAGES=""
                                        for s in ${NAMES}; do IMAGES="${IMAGES}${IMAGES:+ }$(img_of "${s}")"; done
                                    else
                                        IMAGES=$(docker compose -f "${DOCKER_COMPOSE_FILE}" config --images | sort -u)
                                    fi

                                    [ -n "${IMAGES}" ] || die "No images found in ${DOCKER_COMPOSE_FILE}"

                                    log "Images to scan:"
                                    echo "${IMAGES}" | tr ' ' '\\n' | sed 's/^/   - /'

                                    TOOL_ERR=0
                                    TOTAL_CRIT=0
                                    TOTAL_HIGH=0
                                    : > build-info/images.txt

                                    # Warm the shared trivy-cache volume ONCE. Parallel scans below run
                                    # with --skip-db-update, so they never race on the DB download. If
                                    # the download fails the cached (possibly stale) DB is used and the
                                    # stage goes UNSTABLE: results may be out of date, never silently.
                                    docker rm -f "${CI_PREFIX}-trivy-db-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                                    if ! retry 3 timeout --kill-after=30s 10m docker run --rm \\
                                            --name "${CI_PREFIX}-trivy-db-${BUILD_NUMBER}" \\
                                            --security-opt no-new-privileges \\
                                            -v trivy-cache:/root/.cache \\
                                            "${TRIVY_IMAGE}" image --download-db-only; then
                                        warn "Trivy DB refresh failed; scanning with the cached DB (may be stale)"
                                        docker rm -f "${CI_PREFIX}-trivy-db-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                                        TOOL_ERR=1
                                    fi

                                    # trivy_one <image>: one container per image, unique name, own log.
                                    # No --exit-code on purpose: with --exit-code 1 "found vulnerabilities"
                                    # and "scanner crashed" are both exit 1. The gate below decides from
                                    # the report instead (GATE_TRIVY). The Docker socket lets Trivy read
                                    # the locally built image layers (see the header note on this risk).
                                    trivy_one() {
                                        local IMAGE="$1" SAFE C
                                        SAFE=$(echo "${IMAGE}" | sed 's#/#__#g; s#:#__#g')
                                        C="${CI_PREFIX}-trivy-${SAFE}-${BUILD_NUMBER}"
                                        rm -f "trivy-reports/${SAFE}.json"
                                        docker rm -f "${C}" >/dev/null 2>&1 || true
                                        section "Scanning ${IMAGE} (image id: $(docker image inspect --format '{{.Id}}' "${IMAGE}" 2>/dev/null || echo not-local))"
                                        if ! retry 2 timeout --kill-after=30s 20m docker run --rm \\
                                                --name "${C}" \\
                                                --memory 2g --cpus 1 --pids-limit 1024 \\
                                                --security-opt no-new-privileges \\
                                                -v /var/run/docker.sock:/var/run/docker.sock \\
                                                -v trivy-cache:/root/.cache \\
                                                -v "${WORKSPACE}/trivy-reports:/reports" \\
                                                "${TRIVY_IMAGE}" image \\
                                                --skip-db-update \\
                                                --severity HIGH,CRITICAL \\
                                                --scanners vuln \\
                                                --timeout 15m \\
                                                --format json \\
                                                --output "/reports/${SAFE}.json" \\
                                                "${IMAGE}"; then
                                            warn "Trivy failed for ${IMAGE}"
                                            docker rm -f "${C}" >/dev/null 2>&1 || true
                                            return 1
                                        fi
                                    }

                                    # Record exactly which image (by ID) was scanned
                                    for IMAGE in ${IMAGES}; do
                                        echo "${IMAGE} $(docker image inspect --format '{{.Id}}' "${IMAGE}" 2>/dev/null || echo not-local)" >> build-info/images.txt
                                    done

                                    # Fan out, TRIVY_PARALLEL at a time. Failures are detected from the
                                    # missing/invalid report below, so wait statuses are not needed.
                                    job_count=0
                                    for IMAGE in ${IMAGES}; do
                                        SAFE=$(echo "${IMAGE}" | sed 's#/#__#g; s#:#__#g')
                                        trivy_one "${IMAGE}" > "trivy-logs/${SAFE}.log" 2>&1 &
                                        job_count=$((job_count + 1))
                                        if [ "${job_count}" -ge "${TRIVY_PARALLEL:-2}" ]; then
                                            wait -n || true
                                            job_count=$((job_count - 1))
                                        fi
                                    done
                                    while [ "${job_count}" -gt 0 ]; do
                                        wait -n || true
                                        job_count=$((job_count - 1))
                                    done

                                    for IMAGE in ${IMAGES}; do
                                        SAFE=$(echo "${IMAGE}" | sed 's#/#__#g; s#:#__#g')
                                        REPORT="trivy-reports/${SAFE}.json"
                                        cat "trivy-logs/${SAFE}.log" 2>/dev/null || true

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
                              }
                            }
                            post {
                                always {
                                    archiveArtifacts artifacts: 'trivy-reports/*.json,build-info/*', allowEmptyArchive: true
                                }
                            }
                        }
                    }
                }

                // ------------------------------------------------------
                // Branch 2: SonarQube analysis -> report export
                // ------------------------------------------------------
                stage('Static Analysis') {
                    when { expression { params.RUN_SECURITY_SCANS != false } }
                    stages {

                        // ==============================================
                        // SonarQube Static Analysis (SAST)
                        //   Source code only, no running app needed.
                        //   One Sonar project per component, SONAR_MAX_PARALLEL
                        //   at a time. The CE task id of each scan is written by
                        //   the scanner itself (metadataFilePath), so collecting
                        //   it never blocks the next component's analysis.
                        // ==============================================
                        stage('SonarQube Analysis') {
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
                                                mkdir -p sonar-trust sonar-meta sonar-reports "${CI_STATE_DIR}/sonar-trust"
                                                chmod 777 sonar-trust sonar-meta sonar-reports

                                                # The token is only ever sent over TLS.
                                                case "${SONAR_HOST_URL:-}" in
                                                    https://*) ;;
                                                    *)  warn "SONAR_HOST_URL must be an https:// URL (got '${SONAR_HOST_URL:-<unset>}'); SonarQube analysis skipped"
                                                        TOOL_ERR=1
                                                        finish "SonarQube skipped" ;;
                                                esac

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
                                                # The chain is ALWAYS fetched and its CA fingerprint ALWAYS checked
                                                # (1 s); only the keytool container runs are cached.
                                                # s_client may exit non-zero even when it printed the chain.
                                                # Its stderr is kept so a failure can be diagnosed.
                                                { openssl s_client -showcerts \
                                                    -connect "${SONAR_HOSTNAME}:${SONAR_PORT}" \
                                                    -servername "${SONAR_HOSTNAME}" </dev/null 2>sonar-trust/s_client.err || true; } \
                                                  | awk '/-----BEGIN CERTIFICATE-----/,/-----END CERTIFICATE-----/' \
                                                  > sonar-trust/sonarqube-chain.pem

                                                CERT_COUNT=$(grep -c 'BEGIN CERTIFICATE' sonar-trust/sonarqube-chain.pem || true)
                                                if [ "${CERT_COUNT:-0}" -eq 0 ]; then
                                                    warn "No certificate received from SonarQube; analysis skipped (other scans continue)"
                                                    warn "Server URL: ${SONAR_HOST_URL} (connect ${SONAR_HOSTNAME}:${SONAR_PORT})"
                                                    warn "DNS (getent hosts ${SONAR_HOSTNAME}): $(getent hosts "${SONAR_HOSTNAME}" || echo 'no answer')"
                                                    warn "openssl s_client stderr:"
                                                    sed 's/^/     /' sonar-trust/s_client.err >&2 || true
                                                    TOOL_ERR=1
                                                    finish "SonarQube skipped"
                                                fi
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

                                                PINNED="false"
                                                if [ -n "${SONAR_CA_SHA256:-}" ]; then
                                                    [ "${ACTUAL_SHA^^}" = "${SONAR_CA_SHA256^^}" ] \
                                                        || die "SonarQube CA fingerprint mismatch (got ${ACTUAL_SHA}); refusing to send the token"
                                                    ok "CA fingerprint matches the pinned value; trusting ONLY that CA"
                                                    CERT_FILES=("${PIN_CERT}")
                                                    PINNED="true"
                                                else
                                                    warn "SONAR_CA_SHA256 is not set; the chain is trusted on first use. Pin it by setting SONAR_CA_SHA256 to: ${ACTUAL_SHA}"
                                                    CERT_FILES=(sonar-trust/cert-*.pem)
                                                fi

                                                # Truststore cache: only with a pinned CA (a trust-on-first-use
                                                # chain is never cached), and only when the cached store was
                                                # built for exactly this CA fingerprint.
                                                TRUST_CACHE="${CI_STATE_DIR}/sonar-trust"
                                                if [ "${PINNED}" = "true" ] \
                                                   && [ -s "${TRUST_CACHE}/truststore.p12" ] \
                                                   && [ "$(cat "${TRUST_CACHE}/ca.sha256" 2>/dev/null || true)" = "${ACTUAL_SHA^^}" ]; then
                                                    cp "${TRUST_CACHE}/truststore.p12" sonar-trust/truststore.p12
                                                    ok "Truststore reused from cache (CA fingerprint unchanged)"
                                                else
                                                    # Import each cert with a unique alias into a fresh PKCS12 store
                                                    for f in "${CERT_FILES[@]}"; do
                                                        ALIAS="sonarqube-$(basename "${f}" .pem)"
                                                        log "Importing $(basename "${f}") as ${ALIAS}"
                                                        docker run --rm \
                                                                                                                        --network none \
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
                                                                                                                --network none \
                                                        --security-opt no-new-privileges --cap-drop ALL \
                                                        -v "${WORKSPACE}/sonar-trust:/certs" \
                                                        --entrypoint keytool \
                                                        "${SONAR_SCANNER_IMAGE}" \
                                                        -list -keystore /certs/truststore.p12 \
                                                        -storetype PKCS12 -storepass changeit

                                                    if [ "${PINNED}" = "true" ]; then
                                                        cp sonar-trust/truststore.p12 "${TRUST_CACHE}/truststore.p12"
                                                        echo "${ACTUAL_SHA^^}" > "${TRUST_CACHE}/ca.sha256"
                                                    fi
                                                fi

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
                                                # --memory 3g (was 4g) / --cpus 2: two scanners run next to the build.
                                                # Returns 1 on failure: errexit is suspended inside a function that
                                                # is called from an `if`, so the failure must be returned explicitly.
                                                run_scan() {
                                                    local key="$1" name="$2" dir="$3"; shift 3
                                                    section "SonarQube analysis: ${key}"
                                                    docker rm -f "${CI_PREFIX}-sonar-${key}-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                                                    if ! retry 2 docker run --rm \
                                                            --name "${CI_PREFIX}-sonar-${key}-${BUILD_NUMBER}" \
                                                            --network host \
                                                            --memory 3g --cpus 2 --pids-limit 1024 \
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
                                                    # Recorded ONLY after the analysis succeeded (skip state, see above).
                                                    git rev-parse HEAD > "${SONAR_STATE}/${key}.sha"
                                                    echo "${SONAR_CFG}" > "${SONAR_STATE}/${key}.cfg"
                                                    ok "${key} analysis complete"
                                                }
                                                export -f run_scan

                                                # One project per component. Sources: src/ when it exists, else the
                                                # component root. No lcov report: no component produces coverage yet.
                                                TOOL_ERR=0
                                                MAX_PARALLEL="${SONAR_MAX_PARALLEL:-2}"
                                                job_count=0
                                                : > sonar-meta/projects.txt
                                                : > sonar-meta/skipped.txt

                                                # ---- Skip components that did not change ----
                                                # A component is skipped only when ALL hold: it was analysed
                                                # successfully before (state recorded AFTER the scan succeeded),
                                                # that analysis is younger than SONAR_REFRESH_DAYS, the scanner
                                                # image and the settings below are unchanged, the commit is in
                                                # this clone, and `git diff` is empty for its directory.
                                                # Any doubt = analyse. The SonarQube server keeps the last
                                                # analysis, so the export below still reports it.
                                                SONAR_STATE="${CI_STATE_DIR}/sonar"
                                                mkdir -p "${SONAR_STATE}"
                                                SONAR_CFG=$(printf '%s' "${SONAR_SCANNER_IMAGE}|maxspace=2048|excl=node_modules/**,dist/**,build/**,coverage/**,**/*.test.*,**/*.spec.*,**/*.stories.*" | md5sum | cut -d' ' -f1)
                                                sonar_unchanged() {   # <projectKey> <dir>
                                                    local prev
                                                    [ "${FORCE_FULL_BUILD:-false}" != "true" ] || return 1
                                                    [ -s "${SONAR_STATE}/$1.sha" ] || return 1
                                                    [ "$(cat "${SONAR_STATE}/$1.cfg" 2>/dev/null || true)" = "${SONAR_CFG}" ] || return 1
                                                    [ -z "$(find "${SONAR_STATE}/$1.sha" -mtime "+${SONAR_REFRESH_DAYS:-7}" 2>/dev/null || true)" ] || return 1
                                                    prev=$(cat "${SONAR_STATE}/$1.sha")
                                                    git cat-file -e "${prev}^{commit}" 2>/dev/null || return 1
                                                    git diff --quiet "${prev}" HEAD -- "$2"
                                                }

                                                for DIR in ${COMPONENT_DIRS}; do
                                                    NAME=$(basename "${DIR}")
                                                    KEY="${SONAR_KEY_PREFIX}${NAME}"
                                                    if [ ! -d "${DIR}" ]; then
                                                        warn "Component directory missing: ${DIR}"
                                                        TOOL_ERR=1
                                                        continue
                                                    fi
                                                    echo "${KEY}|${DIR}" >> sonar-meta/projects.txt

                                                    if sonar_unchanged "${KEY}" "${DIR}"; then
                                                        log "SKIP   ${KEY}: ${DIR} unchanged since $(cut -c1-8 "${SONAR_STATE}/${KEY}.sha"); the server keeps its last analysis"
                                                        echo "${KEY}" >> sonar-meta/skipped.txt
                                                        continue
                                                    fi

                                                    SOURCES="."
                                                    if [ -d "${DIR}/src" ]; then SOURCES="src"; fi

                                                    # Run in background; the scanner writes its own CE task file.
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

                                                log "Sonar: analysed $(( $(wc -l < sonar-meta/projects.txt) - $(wc -l < sonar-meta/skipped.txt) )) component(s), skipped $(wc -l < sonar-meta/skipped.txt) unchanged"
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

                        // ==============================================
                        // SonarQube Report Export
                        //   ONE polling loop over ALL Compute Engine tasks, so the
                        //   stage ends when the slowest project finishes (the CE
                        //   already worked through most of them while later scans
                        //   were still running). One shared SONAR_CE_TIMEOUT budget.
                        // ==============================================
                        stage('SonarQube Report Export') {
                            options { timeout(time: 30, unit: 'MINUTES') }
                            steps {
                                withSonarQubeEnv('SonarQube') {
                                    ciSh('''
                                        section "SonarQube report export"
                                        mkdir -p sonar-reports
                                        chmod 777 sonar-reports

                                        # The token goes to curl through a config on stdin, never argv.
                                        # sq_get  = strict (fails on HTTP errors, retries transient ones)
                                        # sq_code = <outfile> <url>: prints only the HTTP status (polling)
                                        sq_get() {
                                            curl -fsS --max-time 60 --retry 3 --retry-delay 2 --config - "$@" \
                                                <<< "user = \\"${SONAR_AUTH_TOKEN}:\\""
                                        }
                                        sq_code() {
                                            local out="$1"; shift
                                            curl -sS --max-time 15 --config - -o "${out}" -w "%{http_code}" "$@" \
                                                <<< "user = \\"${SONAR_AUTH_TOKEN}:\\"" || true
                                        }

                                        TOOL_ERR=0
                                        GATE_ERRORS=0

                                        # The analysis stage writes the project list; if it never got that far,
                                        # an empty file keeps the loops below valid and the step goes UNSTABLE.
                                        mkdir -p sonar-meta
                                        touch sonar-meta/projects.txt sonar-meta/skipped.txt
                                        if [ ! -s sonar-meta/projects.txt ]; then
                                            warn "sonar-meta/projects.txt missing or empty; nothing to export"
                                            TOOL_ERR=1
                                        fi

                                        # ---- 1. Collect every CE task id ----
                                        declare -A TASK_OF
                                        PENDING=()
                                        EXPORT_LIST=()
                                        # fd 3 keeps the project list away from commands that read stdin
                                        while IFS='|' read -r PROJECT DIR <&3; do
                                            # Unchanged component: no new analysis, nothing to wait for. The
                                            # server still holds its last one, which is exported below.
                                            if grep -qxF "${PROJECT}" sonar-meta/skipped.txt 2>/dev/null; then
                                                log "${PROJECT}: analysis skipped (unchanged); exporting the server's current data"
                                                EXPORT_LIST+=("${PROJECT}")
                                                continue
                                            fi
                                            META="sonar-meta/${PROJECT}-report-task.txt"
                                            CE_TASK_ID=$(grep '^ceTaskId=' "${META}" 2>/dev/null | cut -d= -f2 || true)
                                            if [ -z "${CE_TASK_ID}" ]; then
                                                warn "No ceTaskId for ${PROJECT} (analysis failed?); skipping its export"
                                                tail -n 30 "sonar-meta/${PROJECT}.log" 2>/dev/null || true
                                                TOOL_ERR=1
                                                continue
                                            fi
                                            TASK_OF["${PROJECT}"]="${CE_TASK_ID}"
                                            PENDING+=("${PROJECT}")
                                            EXPORT_LIST+=("${PROJECT}")
                                        done 3< sonar-meta/projects.txt

                                        # ---- 2. One loop, all tasks ----
                                        log "Waiting for ${#PENDING[@]} CE task(s) concurrently (budget ${SONAR_CE_TIMEOUT:-300}s)..."
                                        START=${SECONDS}
                                        while [ "${#PENDING[@]}" -gt 0 ] && [ $((SECONDS - START)) -lt "${SONAR_CE_TIMEOUT:-300}" ]; do
                                            NEXT=()
                                            for P in "${PENDING[@]}"; do
                                                OUT="sonar-meta/${P}-ce-task.json"
                                                HTTP=$(sq_code "${OUT}" "${SONAR_HOST_URL}/api/ce/task?id=${TASK_OF[${P}]}")

                                                # Any non-200 will not fix itself by waiting
                                                if [ "${HTTP}" != "200" ]; then
                                                    warn "${P}: ce/task returned HTTP ${HTTP:-000}; exporting without waiting"
                                                    TOOL_ERR=1
                                                    continue
                                                fi

                                                STATUS=$(jq -r '.task.status // "UNKNOWN"' "${OUT}")
                                                if [ "${STATUS}" = "SUCCESS" ]; then
                                                    ok "${P}: processing finished after $((SECONDS - START))s"
                                                elif [ "${STATUS}" = "FAILED" ] || [ "${STATUS}" = "CANCELED" ]; then
                                                    warn "${P}: task ${STATUS} on the server; exporting whatever is available"
                                                    # Forget the skip state, so the next build analyses it again.
                                                    rm -f "${CI_STATE_DIR}/sonar/${P}.sha"
                                                    TOOL_ERR=1
                                                else
                                                    NEXT+=("${P}")
                                                fi
                                            done
                                            PENDING=("${NEXT[@]}")
                                            if [ "${#PENDING[@]}" -gt 0 ]; then
                                                log "still processing: ${PENDING[*]} ($((SECONDS - START))s)"
                                                sleep 3
                                            fi
                                        done
                                        if [ "${#PENDING[@]}" -gt 0 ]; then
                                            warn "Timed out waiting for: ${PENDING[*]}; exported data may be stale"
                                            TOOL_ERR=1
                                        fi

                                        # ---- 3. Export ----
                                        for PROJECT in "${EXPORT_LIST[@]}"; do
                                            section "${PROJECT}"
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
                                        done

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
                    }
                }

                // ------------------------------------------------------
                // Branch 3: Secret Detection (Gitleaks)
                //   Scans the git history for hardcoded credentials, API keys,
                //   tokens and private keys. Non-gating unless GATE_SECRETS is
                //   set. Findings are redacted in the report. Handle false
                //   positives with .gitleaks.toml (allowlist) or .gitleaksignore
                //   at the repo root; Gitleaks picks both up itself.
                //   The history was fetched once at Checkout.
                // ------------------------------------------------------
                stage('Secret Detection') {
                    when { expression { params.RUN_SECURITY_SCANS != false } }
                    options { timeout(time: 20, unit: 'MINUTES') }
                    steps {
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
                                warn "Clone is shallow: older history is NOT scanned (see GITLEAKS_FETCH_DEPTH)"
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
                                    --memory 2g --cpus 1 --pids-limit 512 --network none \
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
                    post {
                        always {
                            archiveArtifacts artifacts: 'secret-reports/*.json,build-info/tools.txt', allowEmptyArchive: true
                        }
                    }
                }
            }
        }

        // ==============================================================
        // 8. Docker Run & Validate
        //    Runs FROM ${STABLE_DEPLOY_DIR} against ${STABLE_COMPOSE_FILE}
        //    with --no-build. Every relative bind mount in compose
        //    (./certs, ./Infra, ./Backend/*/logs) resolves here, NOT in
        //    WORKSPACE. The explicit `cd` makes this version-independent.
        //
        //    Runs BEFORE the frontend asset scan and both ZAP scans: they need
        //    THIS build's containers (before this fix they scanned the previous
        //    build's stack, or failed with "unreachable" on a fresh agent).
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

                            # One-shot services (restart: "no") are ready only once
                            # they have exited with code 0.
                            ONESHOT=$("${COMPOSE[@]}" config --format json \\
                                | jq -r '.services | to_entries[] | select((.value.restart // "") == "no") | .key' \\
                                | tr '\\n' ' ') || ONESHOT=""
                            [ -n "${ONESHOT// /}" ] && log "One-shot services: ${ONESHOT}"

                            while [ "${ELAPSED}" -lt "${TIMEOUT}" ]; do
                                log "Checking container status... (${ELAPSED}/${TIMEOUT}s)"

                                # -a: a crashed container must stay in the list,
                                # otherwise it silently passes the check.
                                # shellcheck disable=SC2086
                                STATUS=$("${COMPOSE[@]}" ps -a --format json ${SERVICES})

                                # Compose prints NDJSON (v2.21+) or one JSON array (older).
                                ROWS=$(printf '%s\\n' "${STATUS}" | jq -c -s '(if (.[0]|type)=="array" then .[0] else . end) | .[]')

                                # Ready = State == running AND (if a healthcheck
                                # exists) Health == healthy. Containers without a
                                # healthcheck report Health == "" and pass on
                                # State alone. One-shots: exited with code 0.
                                if [ -z "${ROWS}" ]; then
                                    NOT_READY="no containers found for: ${SERVICES:-all services}"
                                else
                                    NOT_READY=$(printf '%s\\n' "${ROWS}" | jq -c --arg oneshot " ${ONESHOT} " '
                                        select(.Service as $svc |
                                            if ($oneshot | contains(" " + $svc + " "))
                                            then (.State != "exited" or (.ExitCode // 1) != 0)
                                            else (.State != "running" or ((.Health // "") != "" and .Health != "healthy"))
                                            end)')
                                fi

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
                            "${COMPOSE[@]}" ps -a ${SERVICES}

                            mkdir -p "${WORKSPACE}/build-info"
                            # shellcheck disable=SC2086
                            "${COMPOSE[@]}" ps -a ${SERVICES} > "${WORKSPACE}/build-info/compose-ps.txt" 2>&1 || true

                            log "Listening ports on host (compose uses network_mode: host):"
                            ss -tlnp 2>/dev/null | grep -E ':(6382|9000|9001|9002|9003|9004|9005|9006|9007|9010|9011)\\b' || warn "ss not available or no matching ports yet"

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
        // 9. Frontend checks (PARALLEL)
        //    The static scan only issues HTTP GETs/HEADs (no heavy memory use),
        //    so it runs next to the ZAP UI scan. The two write different files
        //    in zap-reports/ (frontend-assets.* vs ui-scan*). If ZAP's load ever
        //    makes the static scan's retries fail, it goes UNSTABLE (never a
        //    false pass): move it back in front of the ZAP stage.
        // ==============================================================
        stage('Frontend Checks') {
            failFast false
            parallel {

                // --------------------------------------------------
                // Frontend Static Artifact Scan
                //    The micro-frontends are single-spa bundles (no HTML served), so a
                //    conventional web scan does not apply. Instead we check what a
                //    bundle CAN leak: exposed source maps, plus response security
                //    headers. One entry per FRONTEND_URLS item; results are combined
                //    into the same frontend-assets.json the report builder reads.
                // --------------------------------------------------
                stage('Frontend Static Artifact Scan') {
                    when { expression { params.RUN_SECURITY_SCANS != false } }
                    options { timeout(time: 15, unit: 'MINUTES') }
                    steps {
                        ciSh('''
                            section "Frontend static artifact scan"
                            mkdir -p zap-reports
                            chmod 777 zap-reports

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

                // --------------------------------------------------
                // ZAP UI Scan
                //    Target: the single-spa root-config origin (the shell that loads
                //    every micro-frontend). ACTIVE scan of the UI origin.
                //
                //    Runs SEQUENTIALLY with the API scan on purpose: two --memory 3g ZAP
                //    containers + the nine-service host-network stack do not fit in
                //    7.75 GiB; an OOM kill of an app container would corrupt BOTH
                //    scans. Each ZAP listens on its own port (-P 8092 UI / 8091 API),
                //    so wrapping the two stages in parallel{} is safe on a bigger agent.
                //
                //    Skipped for BUILD_TYPE=Backend: that run does not (re)deploy any
                //    frontend, so there is nothing new to scan and the root-config
                //    container may not even be running.
                // --------------------------------------------------
                stage('VAPT- ZAP UI Scan') {
                    when {
                        allOf {
                            expression { params.RUN_SECURITY_SCANS != false }
                            expression { params.BUILD_TYPE != 'Backend' }
                            expression { (params.ZAP_MODE ?: 'full') != 'off' }
                        }
                    }
                    options { timeout(time: 50, unit: 'MINUTES') }
                    steps {
                        ciSh('''
                            section "ZAP UI scan (single-spa root-config)"
                            mkdir -p zap-reports build-info
                            chmod 777 zap-reports

                            TOOL_ERR=0

                            if [ -z "${FRONTEND_URLS:-}" ] || [ -z "${FRONTEND_URLS//[[:space:]]/}" ]; then
                                warn "FRONTEND_URLS is not configured; ZAP UI scan skipped (see CONFIRM in the environment block)"
                                TOOL_ERR=1
                                finish "ZAP UI scan skipped"
                            fi

                            # ---- Target: root-config origin, else the first FRONTEND_URLS entry ----
                            UI_ENTRY=""
                            for E in ${FRONTEND_URLS}; do
                                if [ "${E%%=*}" = "root-config" ]; then UI_ENTRY="${E}"; break; fi
                            done
                            if [ -z "${UI_ENTRY}" ]; then
                                set -- ${FRONTEND_URLS}
                                UI_ENTRY="$1"
                                warn "No root-config entry in FRONTEND_URLS; falling back to '${UI_ENTRY%%=*}'"
                            fi
                            UI_URL="${UI_ENTRY#*=}"
                            UI_TARGET=$(printf '%s' "${UI_URL}" | sed -E 's#^(https?://[^/]+).*#\\1#')
                            log "ZAP UI target: ${UI_TARGET}  (from ${UI_ENTRY%%=*} -> ${UI_URL})"

                            # ---- Is there an HTML document to render? ----
                            # The AJAX spider drives a browser. If the root serves no HTML, it
                            # has nothing to crawl and the scan would look falsely clean.
                            PROBE=$(curl -ksS --max-time 15 -o /dev/null -w '%{http_code} %{content_type}' "${UI_TARGET}/" || true)
                            PCODE="${PROBE%% *}"
                            PCT="${PROBE#* }"
                            log "Root probe: HTTP ${PCODE:-000}, content-type '${PCT:-?}'"
                            if [ -z "${PCODE}" ] || [ "${PCODE}" = "000" ]; then
                                die "UI unreachable at ${UI_TARGET}"
                            fi
                            case "${PCODE}" in
                                2*|3*) ;;
                                *) warn "Root returned HTTP ${PCODE}: the spiders will find (almost) nothing"; TOOL_ERR=1 ;;
                            esac
                            case "${PCT}" in
                                *text/html*) ;;
                                *) warn "Root does not serve an HTML document (${PCT:-unknown}); an empty result must NOT be read as clean"; TOOL_ERR=1 ;;
                            esac

                            # ---- Why the AJAX spider ----
                            # single-spa/React routes are rendered client-side by JavaScript. The
                            # traditional spider only follows <a href> in the served HTML, so it finds
                            # almost nothing here. The AJAX spider (-j) drives a real browser and is
                            # mandatory. Active scanning covers only the ${UI_TARGET} origin;
                            # the other micro-frontend ports are seen passively (see prerequisites).
                            log "AJAX spider enabled (-j): the traditional spider is insufficient for single-spa"

                            # ---- Authentication ----
                            AUTH="none"; AUTH_BOOL="false"
                            if [ -n "${ZAP_UI_AUTH_PLAN:-}" ]; then
                                ENVF="${STABLE_DEPLOY_DIR}/${ZAP_UI_AUTH_ENV_FILE:-.zap-ui-auth.env}"
                                [ -f "${STABLE_DEPLOY_DIR}/${ZAP_UI_AUTH_PLAN}" ] || die "ZAP_UI_AUTH_PLAN not found: ${STABLE_DEPLOY_DIR}/${ZAP_UI_AUTH_PLAN}"
                                [ -f "${ENVF}" ] || die "ZAP_UI_AUTH_ENV_FILE not found (credentials stay on the agent, never in Git)"
                                PERM=$(stat -c '%a' "${ENVF}")
                                case "${PERM}" in
                                    600|400) ;;
                                    *) die "${ENVF} has mode ${PERM}: it holds credentials, run chmod 600 on it" ;;
                                esac
                                AUTH="automation-framework"; AUTH_BOOL="true"
                                cp "${STABLE_DEPLOY_DIR}/${ZAP_UI_AUTH_PLAN}" zap-reports/ui-auth-plan.yaml
                                chmod 644 zap-reports/ui-auth-plan.yaml
                                ok "UI scan will AUTHENTICATE through the Automation Framework plan"
                            else
                                warn "UI scan runs WITHOUT authentication: login-protected routes are NOT covered. A clean result applies to public routes only."
                            fi

                            # ZAP_MODE: full = active scan (default) | baseline = passive only (minutes).
                            # With an authenticated plan the plan file decides the depth: ZAP_MODE does
                            # not change it. How the scan ran goes into the meta file the PDF reads.
                            ZAP_UI_SCRIPT="zap-full-scan.py"
                            UI_RUN_TIMEOUT="${ZAP_UI_TIMEOUT}"
                            SCAN_KIND="${ZAP_MODE:-full}"
                            if [ "${AUTH}" != "none" ]; then
                                SCAN_KIND="plan"
                                if [ "${ZAP_MODE:-full}" = "baseline" ]; then
                                    warn "ZAP_MODE=baseline does not change an authenticated plan: the plan file decides the scan depth"
                                fi
                            elif [ "${SCAN_KIND}" = "baseline" ]; then
                                ZAP_UI_SCRIPT="zap-baseline.py"
                                UI_RUN_TIMEOUT="${ZAP_BASELINE_TIMEOUT}"
                            fi
                            log "ZAP UI scan type: ${SCAN_KIND} (${ZAP_UI_SCRIPT}, timeout ${UI_RUN_TIMEOUT})"
                            printf '{"authenticated":%s,"mode":"%s","target":"%s","scan":"%s"}\\n' "${AUTH_BOOL}" "${AUTH}" "${UI_TARGET}" "${SCAN_KIND}" > zap-reports/ui-scan-meta.json

                            # Real caps for the ACTIVE scan (the -T flag below is NOT one, see header).
                            ZAP_OPTS="-silent -config scanner.ignoreAllSSLErrors=true -config scanner.maxRuleDurationInMins=${ZAP_RULE_MAX_MIN} -config scanner.maxScanDurationInMins=${ZAP_UI_SCAN_MAX_MIN}"

                            docker rm -f "${CI_PREFIX}-zap-ui-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                            rm -f zap-reports/ui-scan.json zap-reports/ui-scan.html

                            # Exit codes of zap-full-scan.py: 0 clean, 1 FAIL rules, 2 WARN rules,
                            # 3 tool error; 124 = our timeout. Findings are never fatal here.
                            # --shm-size: headless Firefox crashes on Docker's default 64 MB /dev/shm.
                            # --pids-limit 2048: the browser forks many processes; raise it if ZAP
                            # logs "Resource temporarily unavailable".
                            # -P: own listener port, distinct from the API scan's 8091.
                            # -m / -T: spider minutes / ZAP-start+passive-scan wait (minutes).
                            if [ "${AUTH}" = "none" ]; then
                                if timeout --kill-after=30s "${UI_RUN_TIMEOUT}" docker run --rm \
                                        --name "${CI_PREFIX}-zap-ui-${BUILD_NUMBER}" \
                                        --network host \
                                        --memory 3g --cpus 2 --pids-limit 2048 \
                                        --shm-size 1g \
                                        --security-opt no-new-privileges --cap-drop ALL \
                                        -v "${WORKSPACE}/zap-reports:/zap/wrk:rw" \
                                        "${ZAP_IMAGE}" \
                                        "${ZAP_UI_SCRIPT}" \
                                        -t "${UI_TARGET}" \
                                        -j \
                                        -m "${ZAP_SPIDER_MIN}" \
                                        -T "${ZAP_T_MIN}" \
                                        -P 8092 \
                                        -z "${ZAP_OPTS}" \
                                        -r ui-scan.html \
                                        -J ui-scan.json; then
                                    ZAP_RC=0
                                else
                                    ZAP_RC=$?
                                fi
                            else
                                # CONFIRM: the plan must write /zap/wrk/ui-scan.json and ui-scan.html and
                                # reference ${ZAP_UI_USER}/${ZAP_UI_PASS}. Automation Framework exit codes
                                # (0 ok, 2 plan warnings) are mapped like zap-full-scan's; verify on your image.
                                if timeout --kill-after=30s "${ZAP_UI_TIMEOUT}" docker run --rm \
                                        --name "${CI_PREFIX}-zap-ui-${BUILD_NUMBER}" \
                                        --network host \
                                        --memory 3g --cpus 2 --pids-limit 2048 \
                                        --shm-size 1g \
                                        --security-opt no-new-privileges --cap-drop ALL \
                                        --env-file "${ENVF}" \
                                        -v "${WORKSPACE}/zap-reports:/zap/wrk:rw" \
                                        "${ZAP_IMAGE}" \
                                        zap.sh -cmd -port 8092 -autorun /zap/wrk/ui-auth-plan.yaml; then
                                    ZAP_RC=0
                                else
                                    ZAP_RC=$?
                                fi
                            fi
                            docker rm -f "${CI_PREFIX}-zap-ui-${BUILD_NUMBER}" >/dev/null 2>&1 || true

                            case "${ZAP_RC}" in
                                0)   ok "ZAP UI finished: no warnings or failures" ;;
                                1)   warn "ZAP UI finished: at least one FAIL-level rule fired (findings, non-gating)" ;;
                                2)   log "ZAP UI finished: warnings present (expected)" ;;
                                124|137) warn "ZAP UI scan timed out after ${UI_RUN_TIMEOUT}"; TOOL_ERR=1 ;;
                                *)   warn "ZAP UI exited with ${ZAP_RC} (tool error)"; TOOL_ERR=1 ;;
                            esac

                            echo "zap ui scan:  ${ZAP_IMAGE} target=${UI_TARGET} auth=${AUTH} ($(docker image inspect --format '{{index .RepoDigests 0}}' "${ZAP_IMAGE}" 2>/dev/null || echo 'digest unknown'))" >> build-info/tools.txt

                            HIGH=0
                            if [ -s zap-reports/ui-scan.json ] && jq empty zap-reports/ui-scan.json 2>/dev/null; then
                                HIGH=$(jq '[.site[]?.alerts[]? | select(.riskcode == "3")] | length' zap-reports/ui-scan.json)
                                MEDIUM=$(jq '[.site[]?.alerts[]? | select(.riskcode == "2")] | length' zap-reports/ui-scan.json)
                                log "ZAP UI alert types: High=${HIGH} Medium=${MEDIUM} (auth: ${AUTH})"
                            else
                                warn "ui-scan.json missing or invalid; the UI scan did not produce usable results"
                                TOOL_ERR=1
                            fi

                            if [ "${GATE_ZAP:-false}" = "true" ] && [ "${HIGH}" -gt 0 ]; then
                                die "Gate (GATE_ZAP): ${HIGH} High-risk alert type(s) found in the UI scan (not the API scan)"
                            fi
                            finish "ZAP UI scan complete"
                        ''')
                    }
                    post {
                        always {
                            sh 'docker rm -f "${CI_PREFIX}-zap-ui-${BUILD_NUMBER}" >/dev/null 2>&1 || true'
                            publishHTML(target: [
                                allowMissing         : true,
                                alwaysLinkToLastBuild: true,
                                keepAll              : true,
                                reportDir            : 'zap-reports',
                                reportFiles          : 'ui-scan.html',
                                reportName           : 'VAPT- ZAP UI Report'
                            ])
                            archiveArtifacts artifacts: 'zap-reports/ui-scan*.json,zap-reports/ui-scan*.html,build-info/tools.txt',
                                             allowEmptyArchive: true
                        }
                    }
                }
            }
        }

        // ==============================================================
        // 10. ZAP API Scan
        //    The API gateway is the DAST target (API_BASE_URL), driven by its
        //    OpenAPI document (OPENAPI_SPEC). ACTIVE scan: it sends crafted
        //    requests (including POST/DELETE) to every endpoint.
        //    CONFIRM before enabling: the CI stack, in particular ai-soc, must
        //    not be connected to real external systems or paid APIs.
        //
        //    Skipped for BUILD_TYPE=Frontend: no backend is (re)deployed.
        // ==============================================================
        stage('VAPT- ZAP API Scan') {
            when {
                allOf {
                    expression { params.RUN_SECURITY_SCANS != false }
                    expression { params.BUILD_TYPE != 'Frontend' }
                    expression { (params.ZAP_MODE ?: 'full') != 'off' }
                }
            }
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

                    # ---- OpenAPI document: reuse the patched copy while Backend/ is unchanged ----
                    # Key = git TREE hash of Backend/ (+ API_BASE_URL + OPENAPI_SPEC): identical
                    # backend sources produce an identical spec. Never reused past
                    # OPENAPI_REUSE_MAX_AGE_DAYS, so a spec that also depends on runtime config
                    # cannot go stale for long.
                    SPEC_CACHE="${CI_STATE_DIR}/openapi"
                    mkdir -p "${SPEC_CACHE}"

                    # Number of API paths in an OpenAPI document (JSON or YAML); 0 when the file is
                    # empty, is HTML, or cannot be parsed. ZAP imports one URL per path+method, so a
                    # document with 0 paths can only ever give "Number of Imported URLs: 0".
                    spec_paths() {
                        local n
                        n=$(docker run --rm --network none --user "$(id -u):$(id -g)" -v "$(dirname "$1"):/spec:ro" "${YQ_IMAGE}" eval '(.paths // {}) | length' "/spec/$(basename "$1")" 2>/dev/null || true)
                        case "${n}" in ''|*[!0-9]*) echo 0 ;; *) echo "${n}" ;; esac
                    }
                    BACKEND_TREE=$(git rev-parse HEAD:Backend 2>/dev/null || echo none)
                    SPEC_KEY="${BACKEND_TREE}|${API_BASE_URL}|${OPENAPI_SPEC}"
                    REUSE="false"
                    if [ "${BACKEND_TREE}" != "none" ] \
                       && [ -s "${SPEC_CACHE}/openapi-patched.yaml" ] && [ -s "${SPEC_CACHE}/openapi.yaml" ] \
                       && [ "$(cat "${SPEC_CACHE}/key" 2>/dev/null || true)" = "${SPEC_KEY}" ] \
                       && [ -z "$(find "${SPEC_CACHE}/key" -mtime "+${OPENAPI_REUSE_MAX_AGE_DAYS}" 2>/dev/null || true)" ]; then
                        REUSE="true"
                    fi
                    # A cached spec is only trusted when it really lists API paths. This heals a cache
                    # that an earlier run filled with an empty or broken document.
                    if [ "${REUSE}" = "true" ] && [ "$(spec_paths "${SPEC_CACHE}/openapi-patched.yaml")" -eq 0 ]; then
                        warn "Cached OpenAPI spec lists no API paths: discarding it and fetching a fresh copy"
                        rm -f "${SPEC_CACHE}/key" "${SPEC_CACHE}/openapi.yaml" "${SPEC_CACHE}/openapi-patched.yaml"
                        REUSE="false"
                    fi

                    if [ "${REUSE}" = "true" ]; then
                        cp "${SPEC_CACHE}/openapi.yaml"         zap-reports/openapi.yaml
                        cp "${SPEC_CACHE}/openapi-patched.yaml" zap-reports/openapi-patched.yaml
                        chmod 644 zap-reports/openapi.yaml zap-reports/openapi-patched.yaml
                        ok "Backend/ unchanged (tree ${BACKEND_TREE:0:10}): reusing the patched OpenAPI spec"
                    else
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
                        SPEC_BYTES=$(wc -c < zap-reports/openapi.yaml)
                        SPEC_PATHS=$(spec_paths "${WORKSPACE}/zap-reports/openapi.yaml")
                        log "Spec fetched: ${SPEC_BYTES} bytes, ${SPEC_PATHS} API path(s)"
                        if [ "${SPEC_PATHS}" -eq 0 ]; then
                            warn "The OpenAPI document has no API paths, so ZAP would import 0 URLs. Not scanning."
                            case "${OPENAPI_SPEC}" in
                                url:*) warn "Endpoint answered: $(curl -ksS --max-time 10 -o /dev/null -w 'HTTP %{http_code}, content-type %{content_type}' "${OPENAPI_SPEC#url:}" 2>&1 || true)" ;;
                            esac
                            warn "First 200 bytes: $(head -c 200 zap-reports/openapi.yaml | tr -c '[:print:]' ' ')"
                            warn "Open ${OPENAPI_SPEC#url:} from the agent with curl -k and check OPENAPI_SPEC (the path or the container: source)"
                            rm -f "${SPEC_CACHE}/key"
                            TOOL_ERR=1
                            finish "ZAP API scan skipped (no usable OpenAPI spec)"
                        fi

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

                        if [ -s zap-reports/openapi-patched.yaml ] && [ "${BACKEND_TREE}" != "none" ]; then
                            cp zap-reports/openapi.yaml         "${SPEC_CACHE}/openapi.yaml"
                            cp zap-reports/openapi-patched.yaml "${SPEC_CACHE}/openapi-patched.yaml"
                            echo "${SPEC_KEY}" > "${SPEC_CACHE}/key"
                        fi
                    fi

                    log "ZAP API scan (OpenAPI, patched spec) with ${ZAP_IMAGE}"
                    docker rm -f "${CI_PREFIX}-zap-${BUILD_NUMBER}" >/dev/null 2>&1 || true

                    # Real caps for the ACTIVE scan. -T only bounds ZAP start-up + the passive
                    # scan wait. zap-api-scan.py has NO spider option, so there is no -m here
                    # (passing it makes the script print usage and exit 3).
                    ZAP_OPTS="-silent -config scanner.ignoreAllSSLErrors=true -config scanner.maxRuleDurationInMins=${ZAP_RULE_MAX_MIN} -config scanner.maxScanDurationInMins=${ZAP_API_SCAN_MAX_MIN}"

                    # ZAP_MODE=baseline: -S (safe mode) skips the active scan, so no crafted
                    # POST/DELETE is sent to the API. Recorded for the PDF.
                    ZAP_API_EXTRA=()
                    API_RUN_TIMEOUT="45m"
                    API_SCAN_KIND="${ZAP_MODE:-full}"
                    if [ "${API_SCAN_KIND}" = "baseline" ]; then
                        ZAP_API_EXTRA=(-S)
                        API_RUN_TIMEOUT="${ZAP_BASELINE_TIMEOUT}"
                    fi
                    log "ZAP API scan type: ${API_SCAN_KIND} (timeout ${API_RUN_TIMEOUT})"
                    printf '{"target":"%s","scan":"%s"}\\n' "${API_BASE_URL}" "${API_SCAN_KIND}" > zap-reports/api-scan-meta.json

                    # Exit codes of zap-api-scan.py: 0 clean, 1 FAIL rules, 2 WARN rules,
                    # 3 tool error; 124 = our timeout. Findings are never fatal here.
                    # --network host: ZAP reaches the app on localhost; -P keeps ZAP's own
                    # listener off port 8080.
                    if timeout --kill-after=30s "${API_RUN_TIMEOUT}" docker run --rm \
                            --name "${CI_PREFIX}-zap-${BUILD_NUMBER}" \
                            --network host \
                            --memory 3g --cpus 2 --pids-limit 2048 \
                            --security-opt no-new-privileges --cap-drop ALL \
                            -v "${WORKSPACE}/zap-reports:/zap/wrk:rw" \
                            "${ZAP_IMAGE}" \
                            zap-api-scan.py \
                            -t "/zap/wrk/openapi-patched.yaml" \
                            -T "${ZAP_T_MIN}" \
                            -z "${ZAP_OPTS}" \
                            -f openapi \
                            ${ZAP_API_EXTRA[@]+"${ZAP_API_EXTRA[@]}"} \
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
                        124|137) warn "ZAP timed out after ${API_RUN_TIMEOUT}"; TOOL_ERR=1 ;;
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
                        die "Gate (GATE_ZAP): ${HIGH} High-risk alert type(s) found in the API scan"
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
    // post  (always -> outcome handlers -> cleanup)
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

                        # Where did the time go? (one line per ciSh step, parallel steps overlap)
                        if [ -f build-info/timings.txt ]; then
                            section "Step timings (wall-clock)"
                            cat build-info/timings.txt
                        fi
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
                        trivy="n/a"; zap_api="n/a"; zap_ui="n/a"; sonar="n/a"; secrets="n/a"

                        if compgen -G "trivy-reports/*.json" >/dev/null; then
                            trivy=$(jq -s -r '[.[] | .Results[]?.Vulnerabilities[]? | {k: ((.VulnerabilityID // "") + "|" + (.PkgName // "") + "|" + (.InstalledVersion // "")), s: .Severity}] | unique_by(.k) | (map(select(.s == "CRITICAL")) | length | tostring) + "C/" + (map(select(.s == "HIGH")) | length | tostring) + "H"' trivy-reports/*.json 2>/dev/null || echo "n/a")
                        fi

                        if [ -s zap-reports/api-scan.json ]; then
                            zap_api=$(jq -r '[.site[]?.alerts[]? | .riskcode] | (map(select(. == "3")) | length | tostring) + "H/" + (map(select(. == "2")) | length | tostring) + "M" ' zap-reports/api-scan.json 2>/dev/null || echo "n/a")
                        fi
                        if [ -s zap-reports/ui-scan.json ]; then
                            zap_ui=$(jq -r '[.site[]?.alerts[]? | .riskcode] | (map(select(. == "3")) | length | tostring) + "H/" + (map(select(. == "2")) | length | tostring) + "M" ' zap-reports/ui-scan.json 2>/dev/null || echo "n/a")
                            # An unauthenticated UI scan must never read as a full "clean"
                            if [ -s zap-reports/ui-scan-meta.json ] && [ "$(jq -r '.authenticated' zap-reports/ui-scan-meta.json 2>/dev/null)" = "false" ]; then
                                zap_ui="${zap_ui} unauth"
                            fi
                        fi
                        zap="API ${zap_api} | UI ${zap_ui}"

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
                                --memory 1g --cpus 1 --pids-limit 256 --network none \
                                --security-opt no-new-privileges --cap-drop ALL \
                                -e HOME=/tmp \
                                -v "${WORKSPACE}:/workspace:ro" \
                                -v "${WORKSPACE}/security-report:/out" \
                                "${REPORT_BUILDER_IMAGE}" \
                                --workspace /workspace \
                                --out /out \
                                --product "tb-CyberSIO" \
                                --build-number "${BUILD_NUMBER}" \
                                --branch "${BRANCH_NAME:-${GIT_BRANCH_NAME:-unknown}}" \
                                --commit "${COMMIT}" \
                                --build-url "${BUILD_URL}" \
                                --result "${BUILD_RESULT}"

                            ls -la security-report
                        ''')
                    }
                    archiveArtifacts artifacts: 'security-report/*.pdf,security-report/summary.txt,security-report/posture.json,security-report/Cursor-Prompt-*.md', allowEmptyArchive: true
                } catch (err) {
                    echo "⚠️ Consolidated report failed: ${err.message}"
                }
            }
        }
        success {
            echo "🎉 BUILD SUCCESSFUL"
            sh 'docker images | grep -E "root-config|root-container|shared-lib|tb-rbac|tb-cybersio|tb-thirdparty|dist-api|ai-soc" || true'
            script {
                // notifyEmail('Build SUCCESSFUL.')
                // notifyTeams('Build SUCCESSFUL')
            }
        }
        unstable {
            echo "⚠️ BUILD UNSTABLE — a scanner or check had a tooling problem; see the warnings above"
            // No e-mail (success only); Teams carries the unstable stages.
            // script { notifyTeams('Build UNSTABLE: Tooling Issue (Incomplete Results)') }
        }
        failure {
            echo "❌ BUILD FAILED"
            echo "📋 Check logs above for details; diagnostics/ is archived with the build"
            // script { notifyTeams('Build FAILED') }
        }
        aborted {
            echo "🛑 BUILD ABORTED (manual abort or timeout)"
            // script { notifyTeams('Build ABORTED (manual abort or timeout)') }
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
                        # Only dangling images older than 48 hours.
                        # Running and tagged images are never touched (so the
                        # unchanged-source build skip keeps its images).
                        # NEVER run `docker system prune -a --volumes`.
                        docker image prune -f --filter "until=48h" >/dev/null 2>&1 || true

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
                // Re-archive the timings so they include the late steps (summary,
                // report, housekeeping) that ran after the earlier archive.
                try {
                    archiveArtifacts artifacts: 'build-info/timings.txt', allowEmptyArchive: true
                } catch (err) {
                    echo "⚠️ Could not archive timings: ${err.message}"
                }
                // Deleting a large .git history (full clone, needed by Gitleaks) via
                // the Jenkins cleanWs plugin is extremely slow. Do it natively.
                sh 'rm -rf .git || true'
            }
            cleanWs(deleteDirs: true, notFailBuild: true)
        }
    }
}
