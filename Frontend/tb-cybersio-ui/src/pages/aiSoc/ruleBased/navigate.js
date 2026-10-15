export const AI_SOC_DASHBOARD_PATH = '/cybersio/ai-soc';
export const RULE_ALERTS_PATH = '/cybersio/rule-alerts';

const HANDOFF_KEY = 'cybersio.ruleAlertsHandoff';

export function saveRuleAlertsHandoff({ date_from, date_to, range, critical = false } = {}) {
  const payload = {};
  if (date_from) payload.date_from = date_from;
  if (date_to) payload.date_to = date_to;
  if (range) payload.range = range;
  if (critical) payload.critical = true;
  localStorage.setItem(HANDOFF_KEY, JSON.stringify(payload));
}

export function loadRuleAlertsHandoff() {
  try {
    const raw = localStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearRuleAlertsHandoff() {
  localStorage.removeItem(HANDOFF_KEY);
}
