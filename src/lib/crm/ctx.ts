import { authMiddleware } from "@/lib/auth/middleware";
import type { Sql } from "@/lib/db";
import { STAGE_PRESETS } from "./constants";
import type { Member, Role, Stage, Workspace } from "./types";

export { authMiddleware };

export type CrmCtx = {
  userId: string;
  email: string;
  accountName: string;
  orgId: string;
  orgName: string;
  plan: string;
  industry: string;
  timezone: string;
  webinarSlots: string;
  ownerUserId: string;
  membershipId: string;
  role: Role;
  displayName: string;
  theme: string;
};

type MemberJoin = {
  id: string;
  organization_id: string;
  user_id: string | null;
  email: string;
  display_name: string;
  role: string;
  active: boolean;
  org_name: string;
  plan: string;
  industry: string;
  timezone: string;
  webinar_slots: string;
  owner_user_id: string;
};

export function nid(): string {
  return crypto.randomUUID();
}

export function iso(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return value.toISOString();
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toISOString();
}

export function num(value: unknown): number {
  if (value == null || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export async function sqlOf(): Promise<Sql> {
  const { getSql } = await import("@/lib/db");
  return getSql();
}

export function isRole(value: string): value is Role {
  return value === "owner" || value === "admin" || value === "manager" || value === "executive";
}

export function canManage(role: Role): boolean {
  return role === "owner" || role === "admin" || role === "manager";
}

export function canConfigure(role: Role): boolean {
  return role === "owner" || role === "admin";
}

export async function audit(
  sql: Sql,
  c: CrmCtx,
  action: string,
  entity: string,
  entityId: string,
  detail: string,
) {
  await sql`insert into audit_logs (id, organization_id, user_id, action, entity, entity_id, detail)
    values (${nid()}, ${c.orgId}, ${c.userId}, ${action}, ${entity}, ${entityId}, ${detail.slice(0, 500)})`;
}

export async function loadCtx(userId: string): Promise<CrmCtx | null> {
  const sql = await sqlOf();
  const users = await sql<{ id: string; name: string; email: string }>`
    select id, name, email from "user" where id = ${userId} limit 1
  `;
  const user = users[0];
  if (!user) return null;

  const invites = await sql<{ id: string; organization_id: string; role: string }>`
    select id, organization_id, role from invitations
    where status = 'pending' and lower(email) = lower(${user.email})
  `;
  for (const inv of invites) {
    const existing = await sql<{ id: string }>`
      select id from memberships where organization_id = ${inv.organization_id} and user_id = ${userId} limit 1
    `;
    const role = isRole(inv.role) ? inv.role : "executive";
    if (!existing.length) {
      await sql`insert into memberships (id, organization_id, user_id, email, display_name, role)
        values (${nid()}, ${inv.organization_id}, ${userId}, ${user.email}, ${user.name || user.email}, ${role})`;
    }
    await sql`update invitations set status = 'accepted' where id = ${inv.id}`;
  }

  const rows = await sql<MemberJoin>`
    select m.id, m.organization_id, m.user_id, m.email, m.display_name, m.role, m.active,
           o.name as org_name, o.plan, o.industry, o.timezone, o.webinar_slots, o.owner_user_id
    from memberships m
    join organizations o on o.id = m.organization_id
    where m.user_id = ${userId} and m.active = true
    order by m.created_at asc
  `;
  if (!rows.length) return null;

  const settings = await sql<{
    active_organization_id: string | null;
    theme: string;
    display_name: string;
  }>`select active_organization_id, theme, display_name from user_settings where user_id = ${userId} limit 1`;
  const preferred = settings[0]?.active_organization_id;
  const member = rows.find((r) => r.organization_id === preferred) ?? rows[0];
  const role: Role = isRole(member.role) ? member.role : "executive";
  return {
    userId,
    email: user.email,
    accountName: user.name,
    orgId: member.organization_id,
    orgName: member.org_name,
    plan: member.plan,
    industry: member.industry,
    timezone: member.timezone || "Asia/Kolkata",
    webinarSlots: member.webinar_slots,
    ownerUserId: member.owner_user_id,
    membershipId: member.id,
    role,
    displayName: settings[0]?.display_name || member.display_name || user.name,
    theme: settings[0]?.theme || "light",
  };
}

function scopeSql(c: CrmCtx, alias = "l"): { sql: string; params: unknown[] } {
  if (c.role === "executive") {
    return {
      sql: ` and (${alias}.assigned_membership_id = $SCOPE_M or ${alias}.created_by = $SCOPE_U)`,
      params: [c.membershipId, c.userId],
    };
  }
  return { sql: "", params: [] };
}

export function leadWhere(c: CrmCtx, alias = "l"): { clause: string; params: unknown[] } {
  const scope = scopeSql(c, alias);
  const params: unknown[] = [c.orgId, ...scope.params];
  let clause = `${alias}.organization_id = $1`;
  if (scope.sql) {
    clause += scope.sql.replace("$SCOPE_M", "$2").replace("$SCOPE_U", "$3");
  }
  return { clause, params };
}

export async function workspacePayload(c: CrmCtx): Promise<Workspace> {
  const sql = await sqlOf();
  const stageRows = await sql<{
    id: string;
    name: string;
    position: number;
    tone: string;
    outcome: string;
  }>`select id, name, position, tone, outcome from stages where organization_id = ${c.orgId} order by position asc`;
  const memberRows = await sql<{
    id: string;
    user_id: string | null;
    email: string;
    display_name: string;
    role: string;
    active: boolean;
    organization_id: string;
    org_name: string;
  }>`
    select m.id, m.user_id, m.email, m.display_name, m.role, m.active, m.organization_id, o.name as org_name
    from memberships m
    join organizations o on o.id = m.organization_id
    where m.user_id = ${c.userId} and m.active = true
    order by m.created_at asc
  `;
  const follow = await sql<{ n: number }>`
    select count(*) as n from follow_ups f
    where f.organization_id = ${c.orgId} and f.status = 'open' and f.due_at <= now() + interval '1 day'
      and (${c.role} <> 'executive' or f.membership_id = ${c.membershipId} or f.membership_id is null)
  `;
  const taskN = await sql<{ n: number }>`
    select count(*) as n from tasks t
    where t.organization_id = ${c.orgId} and t.status = 'open'
      and (${c.role} <> 'executive' or t.membership_id = ${c.membershipId} or t.membership_id is null)
  `;
  const noteN = await sql<{ n: number }>`
    select count(*) as n from notifications where user_id = ${c.userId} and organization_id = ${c.orgId} and read_at is null
  `;
  const meRow = memberRows.find((m) => m.organization_id === c.orgId);
  const me: Member = {
    id: c.membershipId,
    userId: c.userId,
    email: c.email,
    displayName: c.displayName,
    role: c.role,
    active: true,
  };
  void meRow;
  return {
    ready: true,
    org: {
      id: c.orgId,
      name: c.orgName,
      plan: c.plan,
      industry: c.industry,
      timezone: c.timezone,
      webinarSlots: c.webinarSlots.split(",").map((s) => s.trim()).filter(Boolean),
      ownerUserId: c.ownerUserId,
    },
    me,
    displayName: c.displayName,
    email: c.email,
    theme: c.theme,
    organizations: memberRows.map((m) => ({
      id: m.organization_id,
      name: m.org_name,
      role: m.role,
    })),
    stages: stageRows.map((s) => ({
      id: s.id,
      name: s.name,
      position: num(s.position),
      tone: s.tone,
      outcome: s.outcome,
    })),
    badges: {
      followups: num(follow[0]?.n),
      tasks: num(taskN[0]?.n),
      notifications: num(noteN[0]?.n),
    },
  };
}

export async function insertDefaultStages(sql: Sql, orgId: string): Promise<Stage[]> {
  const stages: Stage[] = [];
  for (let i = 0; i < STAGE_PRESETS.length; i += 1) {
    const preset = STAGE_PRESETS[i];
    const id = nid();
    await sql`insert into stages (id, organization_id, name, position, tone, outcome)
      values (${id}, ${orgId}, ${preset.name}, ${i}, ${preset.tone}, ${preset.outcome})`;
    stages.push({ id, name: preset.name, position: i, tone: preset.tone, outcome: preset.outcome });
  }
  return stages;
}

export async function insertStarterContent(sql: Sql, orgId: string) {
  const templates: [string, string, string, string][] = [
    [
      "Initial outreach",
      "initial",
      "english",
      "Hi {{name}}, this is {{sender}} from {{org}}. We help with {{package}}. Can I share a 2-minute overview, or is another time better?",
    ],
    [
      "Webinar invitation",
      "webinar",
      "english",
      "Hi {{name}}, we are hosting a session at {{webinar_time}} on {{package}}. I can reserve a seat if you want the details. No payment is needed to attend.",
    ],
    [
      "Follow-up",
      "followup",
      "hinglish",
      "Hi {{name}}, main {{sender}} bol raha hoon. Last time we spoke about {{package}}. Kya aaj 10 minute nikaal sakte ho, ya kal better rahega?",
    ],
    [
      "Payment reminder",
      "payment",
      "english",
      "Hi {{name}}, sharing a reminder for {{package}}. The amount we discussed is still pending. Tell me if you want the payment steps, or if you would rather pause.",
    ],
  ];
  for (const [name, category, language, body] of templates) {
    await sql`insert into templates (id, organization_id, name, category, language, body)
      values (${nid()}, ${orgId}, ${name}, ${category}, ${language}, ${body})`;
  }
  for (const source of ["Website", "Social Media", "Referral", "Others"]) {
    await sql`insert into catalogs (id, organization_id, name, kind) values (${nid()}, ${orgId}, ${source}, 'source')`;
  }
}

export function assertManage(c: CrmCtx) {
  if (!canManage(c.role)) throw new Error("You do not have permission to manage leads for the team.");
}

export function assertConfigure(c: CrmCtx) {
  if (!canConfigure(c.role)) throw new Error("Only an owner or admin can change this setting.");
}
