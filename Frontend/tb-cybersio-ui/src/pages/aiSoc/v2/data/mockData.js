export const recentAlerts = [{
  id: 'a1',
  severity: 'critical',
  title: 'Brute Force Login Detection',
  detector: 'behavior_login_failure_ratio',
  entity: 'DC-SERVER-01',
  host: 'DC-SERVER-01',
  user: 'admin',
  sourceIp: '10.10.20.45',
  timestamp: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1110',
  mitreTactic: 'Credential Access',
  howItFired: 'Multiple failed authentication attempts exceeded the configured behavioral threshold of 15 failures per hour. The ratio of failed to successful logins reached 8.4x the peer-group baseline.',
  evidence: ['T1110 Brute Force', 'High Confidence', '42 failures', 'Entropy: 7.2'],
  confidence: 'High',
  eventCount: 42,
  entropy: 7.2,
  peerComparison: 'User activity is significantly above peer baseline (8.4x).',
  department: 'IT',
  module: 'behavior_analysis'
}, {
  id: 'a2',
  severity: 'high',
  title: 'Privilege Escalation Detected',
  detector: 'behavior_privilege_abuse',
  entity: 'admin-user',
  host: 'WS-102',
  user: 'admin-user',
  sourceIp: '10.10.20.12',
  timestamp: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1548',
  mitreTactic: 'Privilege Escalation',
  howItFired: 'Privilege escalation event detected. admin-user exercised elevated privileges 3.2x above historical baseline, with 12 privilege events in 1 hour vs. peer average of 3.',
  evidence: ['T1548 Privilege Escalation', 'High Confidence', '12 privilege events', '3.2x baseline'],
  confidence: 'High',
  eventCount: 12,
  peerComparison: 'Current activity is 3.2x above historical baseline.',
  department: 'Security',
  module: 'behavior_analysis'
}, {
  id: 'a3',
  severity: 'medium',
  title: 'Unusual User Activity',
  detector: 'peer_group_analysis',
  entity: 'john.smith',
  host: 'WS-045',
  user: 'john.smith',
  sourceIp: '10.10.30.78',
  timestamp: new Date(Date.now() - 10 * 3600 * 1000).toISOString(),
  status: 'closed',
  mitreTechnique: 'T1078',
  mitreTactic: 'Valid Accounts',
  howItFired: 'User activity pattern deviated from peer-group baseline. Login times and resource access patterns flagged as anomalous by peer group analysis module.',
  evidence: ['T1078 Valid Accounts', 'Medium Confidence', 'Anomaly score: 0.82'],
  confidence: 'Medium',
  eventCount: 7,
  peerComparison: 'Activity 2.1x above peer average for IT department.',
  department: 'IT',
  module: 'peer_group_analysis'
}, {
  id: 'a4',
  severity: 'high',
  title: 'Rare Event Detection',
  detector: 'event_rarity',
  entity: 'ravi.kumar',
  host: 'FIN-WS-03',
  user: 'ravi.kumar',
  sourceIp: '10.10.40.91',
  timestamp: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1059',
  mitreTactic: 'Execution',
  howItFired: 'Rare event sequence detected. User executed a command-line tool that has not been observed in the peer group in the last 90 days.',
  evidence: ['T1059 Command & Scripting', 'Medium Confidence', 'Rarity: 0.95'],
  confidence: 'Medium',
  eventCount: 3,
  entropy: 5.1,
  peerComparison: 'Event rarity 0.95 - extremely rare for Finance department.',
  department: 'Finance',
  module: 'event_rarity'
}, {
  id: 'a5',
  severity: 'critical',
  title: 'Malware Command & Control Beacon',
  detector: 'sequence_analysis',
  entity: 'WS-102',
  host: 'WS-102',
  user: 'svc-account',
  sourceIp: '192.168.1.50',
  timestamp: new Date(Date.now() - 15 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1055',
  mitreTactic: 'Defense Evasion',
  howItFired: 'Process injection followed by C2 beacon pattern detected via sequence analysis. Scheduled task creation and network beaconing to suspicious domain observed.',
  evidence: ['T1055 Process Injection', 'High Confidence', 'C2 beacon detected', 'Domain: algo-generated'],
  confidence: 'High',
  eventCount: 5,
  entropy: 6.8,
  peerComparison: 'No prior C2 activity from this host.',
  department: 'Engineering',
  module: 'sequence_analysis'
}, {
  id: 'a6',
  severity: 'low',
  title: 'Unusual Login Location',
  detector: 'robotic_behavior',
  entity: 'neha.singh',
  host: 'HR-WS-01',
  user: 'neha.singh',
  sourceIp: '203.0.113.22',
  timestamp: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
  status: 'closed',
  mitreTechnique: 'T1078',
  mitreTactic: 'Initial Access',
  howItFired: 'Login from new geographic location flagged by robotic behavior detector. Pattern suggests automated login tool usage.',
  evidence: ['T1078 Valid Accounts', 'Low Confidence', 'New geo: Mumbai'],
  confidence: 'Low',
  eventCount: 2,
  peerComparison: 'First login from this location in 180 days.',
  department: 'HR',
  module: 'robotic_behavior'
}];
export const allAlerts = [...recentAlerts, {
  id: 'a7',
  severity: 'critical',
  title: 'Brute Force Login Detection',
  detector: 'behavior_login_failure_ratio',
  entity: 'DC-SERVER-02',
  host: 'DC-SERVER-02',
  user: 'svc-backup',
  sourceIp: '10.10.20.55',
  timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1110',
  mitreTactic: 'Credential Access',
  howItFired: '35 failed login attempts in 20 minutes.',
  evidence: ['T1110 Brute Force', 'High Confidence', '35 failures'],
  confidence: 'High',
  eventCount: 35,
  entropy: 6.9,
  peerComparison: '5.2x above peer baseline.',
  department: 'IT',
  module: 'behavior_analysis'
}, {
  id: 'a8',
  severity: 'high',
  title: 'Privilege Abuse via Scheduled Task',
  detector: 'behavior_privilege_abuse',
  entity: 'system-svc',
  host: 'APP-01',
  user: 'system-svc',
  sourceIp: '10.10.50.10',
  timestamp: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1548',
  mitreTactic: 'Privilege Escalation',
  howItFired: 'Service account created scheduled task with elevated token.',
  evidence: ['T1548', 'High Confidence', '8 privilege events'],
  confidence: 'High',
  eventCount: 8,
  peerComparison: '2.8x above baseline.',
  department: 'Engineering',
  module: 'behavior_analysis'
}, {
  id: 'a9',
  severity: 'medium',
  title: 'Suspicious DNS Query Pattern',
  detector: 'algo_generated_domain',
  entity: 'WS-077',
  host: 'WS-077',
  user: 'guest-user',
  sourceIp: '10.10.60.33',
  timestamp: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1071',
  mitreTactic: 'Command & Control',
  howItFired: 'Algorithmically generated domain queries detected.',
  evidence: ['T1071 Application Layer Protocol', 'Medium Confidence', '12 queries'],
  confidence: 'Medium',
  eventCount: 12,
  peerComparison: 'No prior algo-generated domain queries.',
  department: 'Marketing',
  module: 'algo_generated_domain'
}, {
  id: 'a10',
  severity: 'high',
  title: 'Credential Dumping via Mimikatz',
  detector: 'string_comparators',
  entity: 'DC-SERVER-01',
  host: 'DC-SERVER-01',
  user: 'admin',
  sourceIp: '10.10.20.45',
  timestamp: new Date(Date.now() - 1.5 * 3600 * 1000).toISOString(),
  status: 'active',
  mitreTechnique: 'T1003',
  mitreTactic: 'Credential Access',
  howItFired: 'Credential dumping behavior matched via string comparator signatures.',
  evidence: ['T1003 OS Credential Dumping', 'High Confidence', 'LSASS access'],
  confidence: 'High',
  eventCount: 4,
  peerComparison: 'First observed LSASS access from this entity.',
  department: 'IT',
  module: 'string_comparators'
}, ...Array.from({
  length: 70
}, (_, i) => ({
  id: `gen-${i}`,
  severity: ['critical', 'high', 'medium', 'low'][i % 4],
  title: ['Brute Force Login Detection', 'Privilege Escalation Detected', 'Unusual Network Connection', 'Rare Event Detection', 'Suspicious Process Execution', 'Anomalous Data Access', 'C2 Beacon Pattern', 'Credential Abuse'][i % 8],
  detector: ['behavior_login_failure_ratio', 'behavior_privilege_abuse', 'peer_group_analysis', 'event_rarity', 'sequence_analysis', 'robotic_behavior', 'algo_generated_domain', 'string_comparators'][i % 8],
  entity: `host-${100 + i}`,
  host: `host-${100 + i}`,
  user: `user-${i}`,
  sourceIp: `10.10.${Math.floor(i / 10)}.${i % 10}`,
  timestamp: new Date(Date.now() - i * 1200 * 1000).toISOString(),
  status: i % 3 === 0 ? 'closed' : 'active',
  mitreTechnique: `T${1000 + i}`,
  mitreTactic: ['Credential Access', 'Execution', 'Persistence', 'Defense Evasion'][i % 4],
  howItFired: 'Automated detection triggered by behavioral anomaly threshold.',
  evidence: [`T${1000 + i}`, 'Medium Confidence', `${i + 1} events`],
  confidence: 'Medium',
  eventCount: i + 1,
  peerComparison: 'Above peer baseline.',
  department: ['IT', 'Finance', 'Security', 'HR', 'Engineering'][i % 5],
  module: ['behavior_analysis', 'string_comparators', 'peer_group_analysis', 'robotic_behavior', 'sequence_analysis', 'event_rarity', 'algo_generated_domain'][i % 7]
}))];
export const incidents = [{
  id: 'inc1',
  title: 'Brute Force Campaign Against DC Infrastructure',
  severity: 'critical',
  status: 'open',
  openedAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
  alertCount: 42,
  entity: 'DC-SERVER-01'
}, {
  id: 'inc2',
  title: 'Privilege Escalation via Service Account',
  severity: 'high',
  status: 'open',
  openedAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
  alertCount: 12,
  entity: 'admin-user'
}, {
  id: 'inc3',
  title: 'Malware C2 Beacon Detected',
  severity: 'critical',
  status: 'open',
  openedAt: new Date(Date.now() - 15 * 3600 * 1000).toISOString(),
  alertCount: 5,
  entity: 'WS-102'
}, {
  id: 'inc4',
  title: 'Credential Dumping Attempt',
  severity: 'high',
  status: 'open',
  openedAt: new Date(Date.now() - 1.5 * 3600 * 1000).toISOString(),
  alertCount: 4,
  entity: 'DC-SERVER-01'
}, {
  id: 'inc5',
  title: 'Rare Event - Suspicious CLI Usage',
  severity: 'medium',
  status: 'closed',
  openedAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
  closedAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
  alertCount: 3,
  entity: 'ravi.kumar'
}, {
  id: 'inc6',
  title: 'Unusual Login Location',
  severity: 'low',
  status: 'closed',
  openedAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
  closedAt: new Date(Date.now() - 10 * 3600 * 1000).toISOString(),
  alertCount: 2,
  entity: 'neha.singh'
}];
export const riskyUsers = [{
  id: 'u1',
  name: 'John Smith',
  score: 92,
  department: 'IT',
  reason: 'Rare login pattern, brute force source',
  status: 'outlier',
  loginFailures: 42,
  privilegeEvents: 5,
  rareEvents: 7
}, {
  id: 'u2',
  name: 'Admin User',
  score: 87,
  department: 'Security',
  reason: 'Privilege escalation abuse',
  status: 'outlier',
  loginFailures: 8,
  privilegeEvents: 12,
  rareEvents: 2
}, {
  id: 'u3',
  name: 'Ravi Kumar',
  score: 81,
  department: 'Finance',
  reason: 'Anomalous activity, rare events',
  status: 'outlier',
  loginFailures: 3,
  privilegeEvents: 1,
  rareEvents: 9
}, {
  id: 'u4',
  name: 'Amit Sharma',
  score: 64,
  department: 'Engineering',
  reason: 'Elevated privilege usage',
  status: 'outlier',
  loginFailures: 5,
  privilegeEvents: 8,
  rareEvents: 1
}, {
  id: 'u5',
  name: 'Neha Singh',
  score: 41,
  department: 'HR',
  reason: 'Normal behavior',
  status: 'normal',
  loginFailures: 1,
  privilegeEvents: 0,
  rareEvents: 0
}, {
  id: 'u6',
  name: 'Priya Patel',
  score: 38,
  department: 'Marketing',
  reason: 'Normal behavior',
  status: 'normal',
  loginFailures: 2,
  privilegeEvents: 1,
  rareEvents: 0
}];
export const riskyHosts = [{
  id: 'h1',
  hostname: 'DC-SERVER-01',
  ip: '10.10.20.45',
  score: 95,
  signals: 'Brute force, credential dumping, C2 beacon'
}, {
  id: 'h2',
  hostname: 'WS-102',
  ip: '10.10.30.12',
  score: 88,
  signals: 'Process injection, malware C2'
}, {
  id: 'h3',
  hostname: 'APP-01',
  ip: '10.10.50.10',
  score: 76,
  signals: 'Privilege abuse via scheduled task'
}, {
  id: 'h4',
  hostname: 'FIN-WS-03',
  ip: '10.10.40.91',
  score: 72,
  signals: 'Rare event, anomalous CLI usage'
}, {
  id: 'h5',
  hostname: 'DC-SERVER-02',
  ip: '10.10.20.55',
  score: 68,
  signals: 'Brute force against backup service'
}];
export const riskyIPs = [{
  id: 'ip1',
  ip: '10.10.20.45',
  score: 95,
  country: 'Internal',
  attackType: 'Brute Force, Credential Dumping'
}, {
  id: 'ip2',
  ip: '203.0.113.22',
  score: 82,
  country: 'Unknown (Mumbai)',
  attackType: 'Automated Login'
}, {
  id: 'ip3',
  ip: '198.51.100.7',
  score: 78,
  country: 'Tor Exit Node',
  attackType: 'C2 Beacon'
}, {
  id: 'ip4',
  ip: '10.10.20.55',
  score: 71,
  country: 'Internal',
  attackType: 'Brute Force'
}, {
  id: 'ip5',
  ip: '192.0.2.99',
  score: 65,
  country: 'Unknown',
  attackType: 'Algo-generated DNS'
}];
export const mitreTechniques = [{
  id: 'm1',
  techniqueId: 'T1110',
  name: 'Brute Force',
  count: 42,
  tactic: 'Credential Access'
}, {
  id: 'm2',
  techniqueId: 'T1059',
  name: 'Command & Scripting',
  count: 31,
  tactic: 'Execution'
}, {
  id: 'm3',
  techniqueId: 'T1078',
  name: 'Valid Accounts',
  count: 27,
  tactic: 'Initial Access'
}, {
  id: 'm4',
  techniqueId: 'T1055',
  name: 'Process Injection',
  count: 18,
  tactic: 'Defense Evasion'
}, {
  id: 'm5',
  techniqueId: 'T1548',
  name: 'Privilege Escalation',
  count: 15,
  tactic: 'Privilege Escalation'
}, {
  id: 'm6',
  techniqueId: 'T1003',
  name: 'Credential Dumping',
  count: 9,
  tactic: 'Credential Access'
}, {
  id: 'm7',
  techniqueId: 'T1071',
  name: 'Application Layer Protocol',
  count: 7,
  tactic: 'Command & Control'
}];
export const mitreTactics = [{
  id: 't1',
  name: 'Initial Access',
  count: 52,
  techniqueCount: 3
}, {
  id: 't2',
  name: 'Credential Access',
  count: 49,
  techniqueCount: 2
}, {
  id: 't3',
  name: 'Privilege Escalation',
  count: 41,
  techniqueCount: 2
}, {
  id: 't4',
  name: 'Persistence',
  count: 34,
  techniqueCount: 4
}, {
  id: 't5',
  name: 'Execution',
  count: 31,
  techniqueCount: 2
}, {
  id: 't6',
  name: 'Defense Evasion',
  count: 28,
  techniqueCount: 3
}];
export const peerGroups = [{
  id: 'pg1',
  name: 'SOC Analysts',
  members: 24,
  outliers: 4,
  riskScore: 78,
  adSync: true,
  membersList: [{
    id: 'u1',
    name: 'John Smith',
    score: 92,
    department: 'IT',
    reason: 'Rare login pattern',
    status: 'outlier',
    loginFailures: 42,
    privilegeEvents: 5,
    rareEvents: 7
  }, {
    id: 'u2',
    name: 'Admin User',
    score: 87,
    department: 'Security',
    reason: 'Privilege abuse',
    status: 'outlier',
    loginFailures: 8,
    privilegeEvents: 12,
    rareEvents: 2
  }, {
    id: 'u3',
    name: 'Ravi Kumar',
    score: 81,
    department: 'Finance',
    reason: 'Anomaly',
    status: 'outlier',
    loginFailures: 3,
    privilegeEvents: 1,
    rareEvents: 9
  }, {
    id: 'u4',
    name: 'Amit Sharma',
    score: 64,
    department: 'Engineering',
    reason: 'Elevated privileges',
    status: 'outlier',
    loginFailures: 5,
    privilegeEvents: 8,
    rareEvents: 1
  }, {
    id: 'u5',
    name: 'Neha Singh',
    score: 41,
    department: 'HR',
    reason: 'Normal',
    status: 'normal',
    loginFailures: 1,
    privilegeEvents: 0,
    rareEvents: 0
  }, {
    id: 'u6',
    name: 'Priya Patel',
    score: 38,
    department: 'Marketing',
    reason: 'Normal',
    status: 'normal',
    loginFailures: 2,
    privilegeEvents: 1,
    rareEvents: 0
  }]
}, {
  id: 'pg2',
  name: 'Domain Administrators',
  members: 12,
  outliers: 2,
  riskScore: 84,
  adSync: true,
  membersList: riskyUsers.slice(0, 4)
}, {
  id: 'pg3',
  name: 'Finance Team',
  members: 48,
  outliers: 5,
  riskScore: 61,
  adSync: false,
  membersList: riskyUsers.slice(2, 6)
}];
export const sparklineData = {
  critical: [3, 4, 3, 5, 6, 5, 7, 8, 7, 8],
  openClosed: [45, 42, 40, 38, 35, 34, 33, 32, 32, 32],
  riskyUsers: [18, 19, 20, 21, 22, 22, 23, 24, 24, 24],
  riskyHosts: [12, 13, 14, 14, 15, 15, 16, 16, 17, 17],
  outliers: [6.2, 6.8, 7.1, 7.5, 7.8, 8.0, 8.1, 8.3, 8.4, 8.4],
  mitreTech: [8, 9, 10, 11, 12, 12, 13, 13, 14, 14],
  mitreTactics: [5, 6, 6, 7, 7, 7, 8, 8, 8, 8],
  severity: [120, 130, 135, 140, 138, 142, 145, 142, 142, 142],
  alertTrend: [80, 100, 120, 140, 160, 170, 160, 170, 155, 142],
  conversion: [12, 14, 13, 15, 16, 15, 17, 18, 17, 18],
  unusual: [5, 7, 6, 8, 9, 8, 10, 11, 10, 12],
  riskyIPs: [8, 9, 10, 11, 10, 12, 13, 14, 14, 15],
  rareEvents: [3, 4, 5, 4, 6, 7, 6, 8, 9, 10],
  bruteForce: [25, 30, 28, 35, 38, 36, 40, 42, 41, 42],
  privilege: [8, 9, 10, 11, 12, 11, 13, 14, 15, 15]
};
export const kpis = [{
  number: '01',
  title: 'Critical Security Incidents',
  value: 8,
  unit: 'open',
  change: 12,
  trend: 'up',
  status: 'critical',
  sparkline: sparklineData.critical,
  footer: 'See what fired',
  visualType: 'number-trend'
}, {
  number: '02',
  title: 'Open vs Closed Incidents',
  value: '32%',
  unit: 'open',
  change: -4,
  trend: 'down',
  status: 'normal',
  sparkline: sparklineData.openClosed,
  footer: 'See what fired',
  visualType: 'donut'
}, {
  number: '03',
  title: 'Risky Users',
  value: 24,
  unit: 'users',
  change: 8,
  trend: 'up',
  status: 'elevated',
  sparkline: sparklineData.riskyUsers,
  footer: 'See what fired',
  visualType: 'score-rank'
}, {
  number: '04',
  title: 'Risky Assets (Hosts)',
  value: 17,
  unit: 'hosts',
  change: 14,
  trend: 'up',
  status: 'elevated',
  sparkline: sparklineData.riskyHosts,
  footer: 'See what fired',
  visualType: 'score-rank'
}, {
  number: '05',
  title: 'Peer Group Outliers',
  value: '8.4%',
  unit: 'outlier rate',
  change: 6,
  trend: 'up',
  status: 'warning',
  sparkline: sparklineData.outliers,
  footer: 'See what fired',
  visualType: 'percentage-outliers'
}, {
  number: '06',
  title: 'MITRE ATT&CK Techniques',
  value: 14,
  unit: 'techniques',
  change: 8,
  trend: 'up',
  status: 'elevated',
  sparkline: sparklineData.mitreTech,
  footer: 'See what fired',
  visualType: 'mitre-count'
}, {
  number: '07',
  title: 'Top MITRE Tactics',
  value: 8,
  unit: 'tactics',
  change: 14,
  trend: 'up',
  status: 'elevated',
  sparkline: sparklineData.mitreTactics,
  footer: 'See what fired',
  visualType: 'mitre-count'
}, {
  number: '08',
  title: 'Alert Severity Distribution',
  value: '60',
  unit: 'crit+high',
  change: 4.2,
  trend: 'up',
  status: 'warning',
  sparkline: sparklineData.severity,
  footer: 'See what fired',
  visualType: 'severity-bars'
}, {
  number: '09',
  title: 'Security Alert Trend',
  value: 142,
  unit: 'alerts',
  change: 12.4,
  trend: 'up',
  status: 'elevated',
  sparkline: sparklineData.alertTrend,
  footer: 'See what fired',
  visualType: 'line-chart'
}, {
  number: '10',
  title: 'Alert → Incident Conversion',
  value: '18%',
  unit: 'conversion',
  change: 3,
  trend: 'up',
  status: 'warning',
  sparkline: sparklineData.conversion,
  footer: 'See what fired',
  visualType: 'percentage-bars'
}, {
  number: '11',
  title: 'Unusual User Activities',
  value: 12,
  unit: 'high-risk',
  change: 9,
  trend: 'up',
  status: 'elevated',
  sparkline: sparklineData.unusual,
  footer: 'See what fired',
  visualType: 'timeline'
}, {
  number: '12',
  title: 'Top Risky IPs',
  value: 15,
  unit: 'IPs',
  change: 7,
  trend: 'up',
  status: 'elevated',
  sparkline: sparklineData.riskyIPs,
  footer: 'See what fired',
  visualType: 'score-rank'
}, {
  number: '13',
  title: 'High-Risk Rare Events',
  value: 10,
  unit: 'rare events',
  change: 25,
  trend: 'up',
  status: 'critical',
  sparkline: sparklineData.rareEvents,
  footer: 'See what fired',
  visualType: 'timeline'
}, {
  number: '14',
  title: 'Brute-Force Attacks',
  value: 42,
  unit: 'T1110',
  change: 20,
  trend: 'up',
  status: 'critical',
  sparkline: sparklineData.bruteForce,
  footer: 'See what fired',
  visualType: 'number-trend'
}, {
  number: '15',
  title: 'Privilege Escalation',
  value: 15,
  unit: 'T1548',
  change: 15,
  trend: 'up',
  status: 'warning',
  sparkline: sparklineData.privilege,
  footer: 'See what fired',
  visualType: 'baseline-indicator'
}];
export const alertTrendData = [82, 78, 65, 70, 85, 110, 135, 155, 170, 162, 148, 155, 168, 175, 160, 145, 130, 120, 135, 155, 172, 165, 148, 142];
export const heatmapData = Array.from({
  length: 24
}, (_, hour) => Array.from({
  length: 7
}, (_, day) => {
  if (hour >= 8 && hour <= 18 && day < 5) return Math.floor(Math.random() * 15) + 5;
  if (hour >= 12 && hour <= 14 && day < 5) return Math.floor(Math.random() * 20) + 15;
  if (hour >= 22 || hour <= 4) return Math.floor(Math.random() * 5) + 1;
  return Math.floor(Math.random() * 8) + 1;
}));
export const severityDistribution = {
  critical: 18,
  high: 42,
  medium: 55,
  low: 27
};
export const conversionByModule = [{
  module: 'behavior_analysis',
  count: 28,
  conversion: 22
}, {
  module: 'string_comparators',
  count: 19,
  conversion: 15
}, {
  module: 'peer_group_analysis',
  count: 22,
  conversion: 18
}, {
  module: 'robotic_behavior',
  count: 12,
  conversion: 8
}, {
  module: 'sequence_analysis',
  count: 16,
  conversion: 14
}, {
  module: 'event_rarity',
  count: 14,
  conversion: 12
}, {
  module: 'algo_generated_domain',
  count: 10,
  conversion: 7
}];
export const incidentTrendData = [{
  day: 'Mon',
  count: 8
}, {
  day: 'Tue',
  count: 12
}, {
  day: 'Wed',
  count: 10
}, {
  day: 'Thu',
  count: 15
}, {
  day: 'Fri',
  count: 18
}, {
  day: 'Sat',
  count: 6
}, {
  day: 'Sun',
  count: 4
}];
export const unusualActivityTimeline = [{
  time: '00:00',
  type: 'behavior',
  description: 'Off-hours access by john.smith',
  severity: 'medium'
}, {
  time: '03:15',
  type: 'rarity',
  description: 'Rare CLI command by ravi.kumar',
  severity: 'high'
}, {
  time: '06:42',
  type: 'peer',
  description: 'Peer outlier: admin-user privilege spike',
  severity: 'high'
}, {
  time: '09:18',
  type: 'behavior',
  description: 'Login failure burst on DC-SERVER-01',
  severity: 'critical'
}, {
  time: '12:10',
  type: 'behavior',
  description: 'Privilege escalation by admin-user',
  severity: 'critical'
}, {
  time: '14:33',
  type: 'rarity',
  description: 'First-ever scheduled task creation',
  severity: 'high'
}, {
  time: '17:55',
  type: 'peer',
  description: 'Peer outlier: Amit Sharma elevated privileges',
  severity: 'medium'
}, {
  time: '20:12',
  type: 'rarity',
  description: 'Rare network connection from FIN-WS-03',
  severity: 'medium'
}];
export const rareEventTimeline = [{
  time: '01:20',
  description: 'Rare process: mimikatz.exe on WS-102',
  severity: 'critical'
}, {
  time: '04:45',
  description: 'Rare registry modification by system-svc',
  severity: 'high'
}, {
  time: '08:10',
  description: 'Rare DLL load: suspicious.dll on APP-01',
  severity: 'high'
}, {
  time: '11:30',
  description: 'Rare PowerShell encoded command',
  severity: 'critical'
}, {
  time: '15:22',
  description: 'Rare service installation on DC-02',
  severity: 'medium'
}, {
  time: '19:05',
  description: 'Rare WMI query by guest-user',
  severity: 'medium'
}];