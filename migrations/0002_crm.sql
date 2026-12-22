-- HK CRM tenant schema. Per-user access is enforced in server functions
-- (membership.user_id = verified session), not by exposing a service role.

create table if not exists organizations (
  id text primary key,
  name text not null,
  owner_user_id text not null,
  plan text not null default 'free',
  industry text not null default '',
  timezone text not null default 'Asia/Kolkata',
  webinar_slots text not null default '14:00,20:00',
  created_at timestamptz not null default now()
);

create table if not exists memberships (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  user_id text,
  email text not null default '',
  display_name text not null,
  role text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists memberships_org_user_uq
  on memberships (organization_id, user_id);

create index if not exists memberships_user_idx on memberships (user_id);

create table if not exists user_settings (
  user_id text primary key,
  active_organization_id text,
  theme text not null default 'light',
  display_name text not null default ''
);

create table if not exists invitations (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  email text not null,
  role text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create index if not exists invitations_email_idx on invitations (email);

create table if not exists stages (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  name text not null,
  position integer not null,
  tone text not null default 'slate',
  outcome text not null default 'open',
  created_at timestamptz not null default now()
);

create index if not exists stages_org_idx on stages (organization_id, position);

create table if not exists leads (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  full_name text not null,
  phone text not null default '',
  phone_norm text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  email_norm text not null default '',
  city text not null default '',
  state text not null default '',
  country text not null default '',
  education text not null default '',
  profession text not null default '',
  age integer,
  source text not null default '',
  campaign text not null default '',
  product_interest text not null default '',
  priority text not null default 'medium',
  stage_id text not null,
  outcome text not null default 'open',
  assigned_membership_id text,
  notes text not null default '',
  expected_value numeric not null default 0,
  collected_amount numeric not null default 0,
  do_not_contact boolean not null default false,
  last_contacted_at timestamptz,
  next_follow_up_at timestamptz,
  converted_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_org_idx on leads (organization_id, created_at desc);
create index if not exists leads_phone_idx on leads (organization_id, phone_norm);
create index if not exists leads_email_idx on leads (organization_id, email_norm);
create index if not exists leads_stage_idx on leads (organization_id, stage_id);
create index if not exists leads_assignee_idx on leads (assigned_membership_id);

create table if not exists activities (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  lead_id text,
  membership_id text,
  kind text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists activities_lead_idx on activities (lead_id, created_at desc);

create table if not exists stage_transitions (
  id text primary key,
  organization_id text not null,
  lead_id text not null,
  from_stage_id text,
  to_stage_id text not null,
  membership_id text,
  created_at timestamptz not null default now()
);

create table if not exists follow_ups (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  lead_id text,
  membership_id text,
  kind text not null,
  due_at timestamptz not null,
  notes text not null default '',
  status text not null default 'open',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists followups_org_idx on follow_ups (organization_id, status, due_at);

create table if not exists tasks (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  lead_id text,
  membership_id text,
  title text not null,
  notes text not null default '',
  due_at timestamptz,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create index if not exists tasks_org_idx on tasks (organization_id, status);

create table if not exists products (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  name text not null,
  price numeric not null default 0,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists templates (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  name text not null,
  category text not null,
  language text not null default 'english',
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists webinars (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  title text not null,
  slot_label text not null,
  starts_at timestamptz not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists webinar_regs (
  id text primary key,
  organization_id text not null,
  webinar_id text not null references webinars(id) on delete cascade,
  lead_id text not null,
  attended boolean,
  created_at timestamptz not null default now(),
  unique (webinar_id, lead_id)
);

create table if not exists notifications (
  id text primary key,
  organization_id text not null,
  user_id text not null,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

create table if not exists imports (
  id text primary key,
  organization_id text not null,
  user_id text not null,
  filename text not null,
  total_rows integer not null default 0,
  imported integer not null default 0,
  updated integer not null default 0,
  duplicates integer not null default 0,
  invalid integer not null default 0,
  skipped integer not null default 0,
  error_report text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id text primary key,
  organization_id text not null,
  user_id text not null,
  action text not null,
  entity text not null,
  entity_id text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists audit_org_idx on audit_logs (organization_id, created_at desc);

create table if not exists custom_fields (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  label text not null,
  key text not null,
  field_type text not null default 'text',
  created_at timestamptz not null default now()
);

create table if not exists lead_custom_values (
  lead_id text not null,
  field_id text not null references custom_fields(id) on delete cascade,
  value text not null default '',
  primary key (lead_id, field_id)
);

create table if not exists catalogs (
  id text primary key,
  organization_id text not null references organizations(id) on delete cascade,
  name text not null,
  kind text not null default 'source'
);

create index if not exists catalogs_org_idx on catalogs (organization_id, kind);
