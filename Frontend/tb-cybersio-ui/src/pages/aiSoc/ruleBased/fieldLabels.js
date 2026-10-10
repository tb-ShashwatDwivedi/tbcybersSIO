const FIELD_LABELS = {
  timestamp: 'Time (IST)',
  'rule.level': 'Alert level',
  'rule.description': 'Rule description',
  'rule.id': 'Rule ID',
  'rule.groups': 'Rule groups',
  'agent.name': 'Agent name',
  'agent.id': 'Agent ID',
  'agent.ip': 'Agent IP',
  doc_count: 'Event count',
  event_count: 'Event count',
  category: 'Category',
};

export function formatFieldLabel(field) {
  if (!field) return '';
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  return String(field)
    .split('.')
    .map((part) => part.replace(/_/g, ' '))
    .join(' · ');
}
