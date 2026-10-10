const RULE_ALERTS_PATH = '/cybersio/ai-soc/rule-alerts';

export function buildRuleAlertsPath({
  date_from,
  date_to,
  range,
  critical = false,
} = {}) {
  const params = new URLSearchParams();
  if (date_from) params.set('date_from', date_from);
  if (date_to) params.set('date_to', date_to);
  if (range) params.set('range', range);
  if (critical) params.set('critical', '1');
  const qs = params.toString();
  return qs ? `${RULE_ALERTS_PATH}?${qs}` : RULE_ALERTS_PATH;
}
