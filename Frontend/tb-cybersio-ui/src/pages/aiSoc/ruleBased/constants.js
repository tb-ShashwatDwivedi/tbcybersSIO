/** Same module key as SIEM Security Events — shared saved views. */
export const RULE_ALERTS_MODULE_KEY = 'securityevents';

/** Threat hunting filter for rule.level >= 12 (critical rule alerts). */
export const RULE_CRITICAL_FILTERS = [
  {
    field: 'rule.level',
    operator: 'greater than or equal',
    value: 12,
    query: 'rule.level: >= 12',
    customLabel: 'rule.level',
  },
];
