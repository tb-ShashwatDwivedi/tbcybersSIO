/** Long-form KPI copy — keep in sync with Frontend/tb-cybersio-ui/src/pages/aiSoc/data/kpiDescriptions.js */

const SECURITY_KPI_DESCRIPTIONS = {
  "01":
    "Tracks every model-based detection stored as high severity in the selected time window. High-severity alerts represent activity the AI engine considers urgent — such as rare privileged commands, suspicious authentication patterns, or strong peer-group deviations. Use this KPI to prioritize triage when alert volume is high and response time matters.",
  "02":
    "Shows what share of incidents created in the window are still open versus already closed by an analyst. The donut compares active workload (open) against resolved cases (closed). A rising open share signals backlog growth; use it to decide if you need more staffing, automation, or playbook coverage in tbSOAR.",
  "03":
    "Lists user accounts whose composite entity-risk score is 30 or higher with activity in the selected window. The score blends multiple detector hits, behavior signals, and peer comparisons into one rankable number per user. Drill down to see which modules fired and which alerts tie to each account — ideal for insider-threat and account-compromise investigations.",
  "04":
    "Lists hosts (endpoints/servers) with entity-risk score ≥ 30 and recent activity in the window. Hosts accumulate risk when multiple detectors fire on the same machine — malware, lateral movement, misconfiguration, or rare processes. Use this to prioritize containment, patching, or forensic collection on the noisiest assets.",
  "05":
    "Measures how many peer-group members behave significantly differently from others in their cohort (outlier rate). Peer groups are built from similar roles, departments, or access patterns; outliers may indicate compromised accounts or policy violations. Use this to catch subtle anomalies that single-entity baselines can miss.",
  "06":
    "Counts detections in the window that are tagged with a specific MITRE ATT&CK technique ID (e.g. T1059 Command and Scripting Interpreter). Each detection is counted once per technique mapping. Use this to see which attack techniques are most active and align threat-hunting or blocking controls to real observed behavior.",
  "07":
    "Groups MITRE-tagged detections by tactic — the adversary's strategic goal such as Initial Access, Execution, or Privilege Escalation. Tactic view shows where in the kill chain your environment is under pressure. Use it to choose response playbooks and communicate risk in framework terms executives and hunters understand.",
  "08":
    "Breaks down all detections in the window by severity: critical, high, medium, low, and informational. The headline total combines critical and high counts; the bars show the full mix. Use this to understand alert pressure — a flood of medium alerts may still overwhelm analysts even when critical counts look low.",
  "09":
    "Shows total detection volume in the selected window with an hourly or daily trend line (IST). The sparkline reveals whether alerts are spiking, steady, or declining compared with earlier in the period. Use this for situational awareness — distinguish a one-hour burst from a sustained multi-day campaign before deep-diving individual alerts.",
  "10":
    "Reports the average percentage of alerts that progressed to incidents (or confirmed true positives) across behavior-analysis, peer-group, and string-comparator modules. Higher conversion means detectors are producing actionable signal, not noise. Use this to tune detector thresholds and justify automation or playbook investment.",
  "11":
    "Surfaces high-risk behavior-analysis detections on user accounts — unusual login times, abnormal volumes, peer outliers, and similar UEBA signals in the window. These patterns often precede account takeover or insider misuse and rarely appear in static SIEM rules. Drill down to review each user event and link to related entity-risk context.",
  "12":
    "Lists source IP addresses with entity-risk score ≥ 30 and activity in the window. Risky IPs may represent external attackers, lateral movement hops, or misconfigured scanners. Use this to drive blocking decisions, geo policies, and correlation with firewall or proxy logs during incident response.",
  "13":
    "Counts critical or high severity alerts from the event-rarity module — activity that is rarely or never seen for that user, host, or process in learned baselines. First-seen behaviors are strong indicators of novel malware, living-off-the-land techniques, or compromised entities. Prioritize these for hunting and rapid containment.",
  "14":
    "Tracks detections from brute-force and credential-stuffing detectors (MITRE T1110 Brute Force). Shows authentication attack volume against your identities and services in the window. Use this to trigger MFA reviews, account lockouts, and perimeter hardening when credential attacks spike.",
  "15":
    "Counts detections tagged with the MITRE privilege-escalation tactic — attempts to obtain higher permissions than originally granted. Often appears during lateral movement and post-exploitation. Use this KPI to catch elevation early, before an attacker establishes persistence or domain dominance.",
};

function securityKpiDescription(id) {
  const key = String(id).padStart(2, "0");
  return SECURITY_KPI_DESCRIPTIONS[key] || "";
}

module.exports = { SECURITY_KPI_DESCRIPTIONS, securityKpiDescription };
