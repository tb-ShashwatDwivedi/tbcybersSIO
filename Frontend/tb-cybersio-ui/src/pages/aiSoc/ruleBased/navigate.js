export const AI_SOC_DASHBOARD_PATH = '/cybersio/ai-soc';
export const RULE_ALERTS_PATH = '/cybersio/ai-soc/rule-alerts';

export function ruleAlertsNavState({
  date_from,
  date_to,
  range,
  critical = false,
} = {}) {
  const state = {};
  if (date_from) state.date_from = date_from;
  if (date_to) state.date_to = date_to;
  if (range) state.range = range;
  if (critical) state.critical = true;
  return state;
}

/** Path only — pass window via `state` so back nav stays query-free. */
export function buildRuleAlertsPath() {
  return RULE_ALERTS_PATH;
}

export function navigateToRuleAlerts(navigate, opts = {}) {
  navigate(RULE_ALERTS_PATH, { state: ruleAlertsNavState(opts) });
}
