-- Seed products, resources, actions, permissions.
-- Extend with full FRS §6 catalog as implementation progresses.

INSERT INTO products (code, name, description)
VALUES
  ('tbsiem', 'tbSIEM', 'Security information and event management'),
  ('tbsoar', 'tbSOAR', 'Security orchestration and response'),
  ('tbpam', 'tbPAM', 'Privileged access management'),
  ('tbnac', 'tbNAC', 'Network access control'),
  ('tbsyslog', 'tbSyslog', 'Syslog management'),
  ('patch', 'Patch Management', 'Patch management'),
  ('tbva', 'tbVA', 'Vulnerability assessment')
ON CONFLICT (code) DO NOTHING;

INSERT INTO actions (code, description)
VALUES
  ('read', 'Read access'),
  ('create', 'Create access'),
  ('update', 'Update access'),
  ('delete', 'Delete access'),
  ('execute', 'Execute access')
ON CONFLICT (code) DO NOTHING;
