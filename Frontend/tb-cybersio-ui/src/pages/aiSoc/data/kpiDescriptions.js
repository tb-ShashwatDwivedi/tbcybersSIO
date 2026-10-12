/** Long-form KPI copy for tooltips, drawer headers, and info icons. */

/** Matches Backend ai-soc `AISOC3_RISKY_MIN_SCORE` default (env override is server-only). */
export const AISOC3_RISKY_MIN_SCORE = 40;

export function riskyEntityDrillSubtitle(entityLabel = 'Entity-risk') {
  return `${entityLabel} score ≥ ${AISOC3_RISKY_MIN_SCORE} · last_seen in window`;
}

const AISOC3_RISKY_KPI_IDS = new Set(['03', '04', '12']);

export function securityKpiDescriptionAisoc3(id) {
  const key = String(id).padStart(2, '0');
  const text = SECURITY_KPI_DESCRIPTIONS[key] || '';
  if (!text || !AISOC3_RISKY_KPI_IDS.has(key)) return text;
  return text.replace(/\b30\b/g, String(AISOC3_RISKY_MIN_SCORE));
}

export const HERO_KPI_DESCRIPTIONS = {
  eps:
    'Events Per Second (EPS) measures how many alerts OpenSearch is indexing right now. The live counter and sparkline reflect the last minute of ingest, with peak rate and time shown when available. Use this to spot pipeline slowdowns, ingestion gaps, or sudden log floods that may precede a large-scale attack or SIEM overload.',
  modelActiveAlerts:
    'Counts all active AI model-based detections in your selected time window — behavioral anomalies, UEBA rarity signals, peer-group outliers, and other machine-learned alerts from Astra AI. These are not SIEM correlation-rule hits. Use this KPI to gauge how much ML-driven workload your SOC must triage alongside traditional rule alerts.',
  ruleBasedAlerts:
    'Counts SIEM rule hits in the selected window — alerts fired when ingested logs match predefined rules. This reflects known-bad patterns, compliance checks, and signature-driven detections. Click through to review raw security events, filter fields, and tune rule coverage.',
  ruleCriticalAlerts:
    'Shows rule-based alerts where the SIEM rule level is 12 or higher — your critical tier on the rule severity scale. These are the highest-priority classical detections and often map to well-understood attack patterns. Use this to jump straight to events that likely need immediate escalation or containment.',
  modelCriticalAlerts:
    'Counts model-based detections classified as critical severity in the selected window. These are the highest-priority AI alerts — likely active compromise, severe policy violations, or rare high-confidence attack patterns. Use this to jump straight to threats that need immediate escalation or containment.',
};

export const SECURITY_KPI_DESCRIPTIONS = {
  '01':
    'Tracks every model-based detection stored as high severity in the selected time window. High-severity alerts represent activity the AI engine considers urgent — such as rare privileged commands, suspicious authentication patterns, or strong peer-group deviations. Use this KPI to prioritize triage when alert volume is high and response time matters.',
  '02':
    'Shows what share of incidents created in the window are still open versus already closed by an analyst. The donut compares active workload (open) against resolved cases (closed). A rising open share signals backlog growth; use it to decide if you need more staffing, automation, or playbook coverage in tbSOAR.',
  '03':
    'Lists user accounts whose composite entity-risk score is 30 or higher with activity in the selected window. The score blends multiple detector hits, behavior signals, and peer comparisons into one rankable number per user. Drill down to see which modules fired and which alerts tie to each account — ideal for insider-threat and account-compromise investigations.',
  '04':
    'Lists hosts (endpoints/servers) with entity-risk score ≥ 30 and recent activity in the window. Hosts accumulate risk when multiple detectors fire on the same machine — malware, lateral movement, misconfiguration, or rare processes. Use this to prioritize containment, patching, or forensic collection on the noisiest assets.',
  '05':
    'Measures how many peer-group members behave significantly differently from others in their cohort (outlier rate). Peer groups are built from similar roles, departments, or access patterns; outliers may indicate compromised accounts or policy violations. Use this to catch subtle anomalies that single-entity baselines can miss.',
  '06':
    'Counts detections in the window that are tagged with a specific MITRE ATT&CK technique ID (e.g. T1059 Command and Scripting Interpreter). Each detection is counted once per technique mapping. Use this to see which attack techniques are most active and align threat-hunting or blocking controls to real observed behavior.',
  '07':
    'Groups MITRE-tagged detections by tactic — the adversary\'s strategic goal such as Initial Access, Execution, or Privilege Escalation. Tactic view shows where in the kill chain your environment is under pressure. Use it to choose response playbooks and communicate risk in framework terms executives and hunters understand.',
  '08':
    'Breaks down all detections in the window by severity: critical, high, medium, low, and informational. The headline total combines critical and high counts; the bars show the full mix. Use this to understand alert pressure — a flood of medium alerts may still overwhelm analysts even when critical counts look low.',
  '09':
    'Shows total detection volume in the selected window with an hourly or daily trend line (IST). The sparkline reveals whether alerts are spiking, steady, or declining compared with earlier in the period. Use this for situational awareness — distinguish a one-hour burst from a sustained multi-day campaign before deep-diving individual alerts.',
  '10':
    'Reports the average percentage of alerts that progressed to incidents (or confirmed true positives) across behavior-analysis, peer-group, and string-comparator modules. Higher conversion means detectors are producing actionable signal, not noise. Use this to tune detector thresholds and justify automation or playbook investment.',
  '11':
    'Surfaces high-risk behavior-analysis detections on user accounts — unusual login times, abnormal volumes, peer outliers, and similar UEBA signals in the window. These patterns often precede account takeover or insider misuse and rarely appear in static SIEM rules. Drill down to review each user event and link to related entity-risk context.',
  '12':
    'Lists source IP addresses with entity-risk score ≥ 30 and activity in the window. Risky IPs may represent external attackers, lateral movement hops, or misconfigured scanners. Use this to drive blocking decisions, geo policies, and correlation with firewall or proxy logs during incident response.',
  '13':
    'Counts critical or high severity alerts from the event-rarity module — activity that is rarely or never seen for that user, host, or process in learned baselines. First-seen behaviors are strong indicators of novel malware, living-off-the-land techniques, or compromised entities. Prioritize these for hunting and rapid containment.',
  '14':
    'Tracks detections from brute-force and credential-stuffing detectors (MITRE T1110 Brute Force). Shows authentication attack volume against your identities and services in the window. Use this to trigger MFA reviews, account lockouts, and perimeter hardening when credential attacks spike.',
  '15':
    'Counts detections tagged with the MITRE privilege-escalation tactic — attempts to obtain higher permissions than originally granted. Often appears during lateral movement and post-exploitation. Use this KPI to catch elevation early, before an attacker establishes persistence or domain dominance.',
};

export const VULN_KPI_DESCRIPTION =
  'Aggregates vulnerability findings from all connected VA scanners (e.g. Nessus, Qualys, OpenVAS) in the selected interval, split by critical, high, medium, low, and informational severity. Unlike live attack detections, this reflects exposure and misconfiguration risk on assets. Use it alongside threat KPIs to prioritize patching and remediation on hosts that are both vulnerable and actively targeted.';

export const SUMMARY_KPI_DESCRIPTIONS = {
  recentAlerts:
    'The newest model-based detections from the last few minutes of your selected window. Each row shows severity, detector, and affected entity so you can jump into triage without opening the full alert list. Use View All when you need the complete backlog for the period.',
  detectionSummary:
    'A quick read on detection quality for the selected window — how much of your alert stream the AI rates as high-confidence versus noisy or low-signal.',
  highConfidenceRate:
    'Percentage of detections in the window that the AI engine classified as high-confidence — meaning strong model agreement and supporting evidence. A higher rate suggests cleaner signal and less analyst fatigue; a lower rate may indicate tuning is needed or the environment is generating ambiguous events.',
};

export const DRAWER_DESCRIPTIONS = {
  user:
    'Full risk profile for this user in the selected window: composite entity-risk score, which detectors fired, related alerts, and supporting activity. Use this view to decide if an account is compromised, violating policy, or a false positive before opening a formal incident.',
  host:
    'Full risk profile for this host in the selected window: entity-risk score, detector history, and linked alerts. Use it to understand whether a machine is under active attack, misconfigured, or running rare processes that need isolation or imaging.',
  ip:
    'Risk context for this IP address in the selected window: score, detectors that flagged it, and related alerts. Helpful for blocking decisions, tracing C2 or exfil paths, and correlating with firewall or proxy telemetry.',
  alert:
    'Detailed view of a single detection: why it fired, the entity involved, severity, detector name, and supporting evidence fields. Use this as the primary triage screen before escalating to an incident or closing as benign.',
  baseline:
    'Shows normal behavior learned for this entity over time — typical logins, processes, or peers. Detections fire when live activity deviates from this baseline. Use this to judge whether an alert is truly anomalous or expected drift after a role change.',
  'peer-group':
    'Entities grouped by similar behavior (role, department, access). Members far from the group average are flagged as outliers. Use this to spot compromised accounts mimicking peers poorly or insiders abusing legitimate access differently from their cohort.',
  entities:
    'Ranked list of entities (users, hosts, IPs) with detections in the window, ordered by risk score. Use this as a work queue when you need to clear the highest-impact identities and assets first.',
  incidents:
    'Incidents opened or updated in the selected window from tbSOAR — cases analysts are actively working. Use this to align live detections with formal response workflow and track what has already been escalated.',
  'mitre-pick':
    'All detections in the window matching the MITRE ATT&CK selection you chose (technique or tactic). Use this to hunt or respond within a specific attack technique without manually filtering the full alert index.',
  'vuln-summary':
    VULN_KPI_DESCRIPTION,
};

export function securityKpiDescription(id) {
  const key = String(id).padStart(2, '0');
  return SECURITY_KPI_DESCRIPTIONS[key] || '';
}
