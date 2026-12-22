-- Hot paths for the dashboard and lead lists under a busy workspace.
create index if not exists leads_converted_idx on leads (organization_id, converted_at);
create index if not exists leads_contacted_idx on leads (organization_id, last_contacted_at);
create index if not exists leads_assignee_org_idx on leads (organization_id, assigned_membership_id);
