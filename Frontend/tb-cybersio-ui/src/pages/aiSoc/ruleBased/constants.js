/** Same module key as SIEM Security Events — shared saved views. */
export const RULE_ALERTS_MODULE_KEY = 'securityevents';

export const RULE_PRESET_RANGES = ['24h', '7d', '30d'];

export function isRulePresetRange(range) {
  return RULE_PRESET_RANGES.includes(range);
}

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
