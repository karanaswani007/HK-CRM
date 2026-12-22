import { createServerFn } from "@tanstack/react-start";
import type { Sql } from "@/lib/db";
import { scoreLead } from "./score";
import { isValidEmail, isValidPhone, normalizePhone } from "./phone";
import { dayKey, listDays, rangeBounds } from "./range";
import {
  assertConfigure,
  assertManage,
  audit,
  authMiddleware,
  canConfigure,
  canManage,
  insertDefaultStages,
  insertStarterContent,
  isRole,
  iso,
  loadCtx,
  nid,
  num,
  sqlOf,
  workspacePayload,
  type CrmCtx,
} from "./ctx";

export { authMiddleware };
import type {
  Activity,
  DashboardData,
  FollowUp,
  ImportIssue,
  ImportRow,
  LeadCard,
  LeadRow,
} from "./types";

export class Args {
  params: unknown[] = [];
  add(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }
}

export function orgWhere(c: CrmCtx, a: Args, alias = "l"): string {
  let clause = `${alias}.organization_id = ${a.add(c.orgId)}`;
  if (c.role === "executive") {
    clause += ` and (${alias}.assigned_membership_id = ${a.add(c.membershipId)} or ${alias}.created_by = ${a.add(c.userId)})`;
  }
  return clause;
}

export async function must(userId: string): Promise<CrmCtx> {
  const c = await loadCtx(userId);
  if (!c) throw new Error("Create a workspace before using this.");
  return c;
}

export type DbLead = {
  id: string;
  full_name: string;
  phone: string;
  whatsapp: string;
  email: string;
  city: string;
  state: string;
  country: string;
  education: string;
  profession: string;
  age: number | null;
  source: string;
  campaign: string;
  product_interest: string;
  priority: string;
  stage_id: string;
  outcome: string;
  assigned_membership_id: string | null;
  notes: string;
  expected_value: unknown;
  collected_amount: unknown;
  do_not_contact: boolean;
  last_contacted_at: unknown;
  next_follow_up_at: unknown;
  converted_at: unknown;
  created_at: unknown;
  updated_at: unknown;
  stage_name: string;
  stage_outcome: string;
  assigned_name: string | null;
  activity_count: number;
  attended: boolean;
  registered: boolean;
};

const LEAD_FROM = `
  from leads l
  join stages s on s.id = l.stage_id and s.organization_id = l.organization_id
  left join memberships m on m.id = l.assigned_membership_id
`;

export function mapLead(row: DbLead): LeadRow & { score: number; band: string; reasons: string[]; nextAction: string } {
  const scored = scoreLead({
    source: row.source,
    stageName: row.stage_name,
    stageOutcome: row.stage_outcome,
    priority: row.priority,
    hasPhone: Boolean(row.phone),
    hasEmail: Boolean(row.email),
    doNotContact: Boolean(row.do_not_contact),
    outcome: row.outcome,
    lastContactedAt: iso(row.last_contacted_at),
    nextFollowUpAt: iso(row.next_follow_up_at),
    activityCount: num(row.activity_count),
    attendedWebinar: Boolean(row.attended),
    registeredWebinar: Boolean(row.registered),
  });
  return {
    id: row.id,
    fullName: row.full_name,
    city: row.city,
    priority: row.priority,
    phone: row.phone,
    email: row.email,
    source: row.source,
    stageId: row.stage_id,
    assignedName: row.assigned_name ?? "Unassigned",
    score: scored.score,
    nextFollowUpAt: iso(row.next_follow_up_at),
    doNotContact: Boolean(row.do_not_contact),
    whatsapp: row.whatsapp,
    state: row.state,
    country: row.country,
    education: row.education,
    profession: row.profession,
    age: row.age == null ? null : num(row.age),
    campaign: row.campaign,
    productInterest: row.product_interest,
    outcome: row.outcome,
    stageName: row.stage_name,
    notes: row.notes,
    expectedValue: num(row.expected_value),
    collectedAmount: num(row.collected_amount),
    lastContactedAt: iso(row.last_contacted_at),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
    convertedAt: iso(row.converted_at),
    assignedMembershipId: row.assigned_membership_id,
    band: scored.band,
    reasons: scored.reasons,
    nextAction: scored.next,
  };
}

export function cardOf(lead: LeadRow & { score: number }): LeadCard {
  return {
    id: lead.id,
    fullName: lead.fullName,
    city: lead.city,
    priority: lead.priority,
    phone: lead.phone,
    email: lead.email,
    source: lead.source,
    stageId: lead.stageId,
    assignedName: lead.assignedName,
    score: lead.score,
    nextFollowUpAt: lead.nextFollowUpAt,
    doNotContact: lead.doNotContact,
  };
}

export async function queryLeads(sql: Sql, where: string, params: unknown[]): Promise<DbLead[]> {
  return sql.query<DbLead>(
    `select l.*, s.name as stage_name, s.outcome as stage_outcome, m.display_name as assigned_name,
        (select count(*) from activities a where a.lead_id = l.id) as activity_count,
        exists(select 1 from webinar_regs r where r.lead_id = l.id and r.attended is true) as attended,
        exists(select 1 from webinar_regs r where r.lead_id = l.id) as registered
     ${LEAD_FROM}
     where ${where}`,
    params,
  );
}

export const getWorkspace = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await loadCtx(context.userId);
    if (!c) return { ready: false as const };
    return workspacePayload(c);
  });

export const createWorkspace = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name?: string; industry?: string; withSample?: boolean }) => {
    const name = (input?.name ?? "").trim();
    if (name.length < 2 || name.length > 80) throw new Error("Workspace name must be 2–80 characters.");
    return {
      name,
      industry: (input?.industry ?? "").trim().slice(0, 80),
      withSample: Boolean(input?.withSample),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await sqlOf();
    const users = await sql<{ name: string; email: string }>`
      select name, email from "user" where id = ${context.userId} limit 1
    `;
    const user = users[0];
    if (!user) throw new Error("Account not found.");
    const orgId = nid();
    const membershipId = nid();
    await sql`insert into organizations (id, name, owner_user_id, industry)
      values (${orgId}, ${data.name}, ${context.userId}, ${data.industry})`;
    await sql`insert into memberships (id, organization_id, user_id, email, display_name, role)
      values (${membershipId}, ${orgId}, ${context.userId}, ${user.email}, ${user.name || user.email}, 'owner')`;
    const stages = await insertDefaultStages(sql, orgId);
    await insertStarterContent(sql, orgId);
    await sql`insert into user_settings (user_id, active_organization_id, display_name)
      values (${context.userId}, ${orgId}, ${user.name || ""})
      on conflict (user_id) do update set active_organization_id = ${orgId}`;
    if (data.withSample) {
      const { seedSample } = await import("./seed");
      await seedSample(sql, { orgId, userId: context.userId, ownerMembershipId: membershipId, stages });
    }
    const c = await loadCtx(context.userId);
    if (!c) throw new Error("Workspace could not be opened.");
    await audit(sql, c, "create", "organization", orgId, data.withSample ? "Created with sample book" : "Created empty");
    return workspacePayload(c);
  });

export const switchOrganization = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { organizationId?: string }) => {
    const organizationId = (input?.organizationId ?? "").trim();
    if (!organizationId) throw new Error("Choose a workspace.");
    return { organizationId };
  })
  .handler(async ({ context, data }) => {
    const sql = await sqlOf();
    const rows = await sql<{ id: string }>`
      select id from memberships
      where user_id = ${context.userId} and organization_id = ${data.organizationId} and active = true
      limit 1
    `;
    if (!rows.length) throw new Error("You are not a member of that workspace.");
    await sql`insert into user_settings (user_id, active_organization_id)
      values (${context.userId}, ${data.organizationId})
      on conflict (user_id) do update set active_organization_id = ${data.organizationId}`;
    const c = await must(context.userId);
    return workspacePayload(c);
  });

export const updateOrganization = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name?: string; industry?: string; timezone?: string; slots?: string; plan?: string }) => ({
    name: (input?.name ?? "").trim(),
    industry: (input?.industry ?? "").trim().slice(0, 80),
    timezone: (input?.timezone ?? "").trim() || "Asia/Kolkata",
    slots: (input?.slots ?? "").trim(),
    plan: input?.plan === "pro" ? "pro" : input?.plan === "free" ? "free" : "",
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    assertConfigure(c);
    if (data.plan && c.role !== "owner") throw new Error("Only the owner can change the plan flag.");
    const sql = await sqlOf();
    if (data.name.length >= 2) {
      await sql`update organizations set name = ${data.name}, industry = ${data.industry}, timezone = ${data.timezone},
        webinar_slots = ${data.slots || c.webinarSlots}
        where id = ${c.orgId} and owner_user_id = ${c.ownerUserId}`;
    }
    if (data.plan && c.role === "owner") {
      await sql`update organizations set plan = ${data.plan} where id = ${c.orgId} and owner_user_id = ${c.userId}`;
    }
    await audit(sql, c, "update", "organization", c.orgId, "Updated workspace settings");
    return workspacePayload(await must(context.userId));
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { displayName?: string; theme?: string }) => ({
    displayName: (input?.displayName ?? "").trim().slice(0, 80),
    theme: input?.theme === "dark" ? "dark" : "light",
  }))
  .handler(async ({ context, data }) => {
    const sql = await sqlOf();
    await sql`insert into user_settings (user_id, display_name, theme)
      values (${context.userId}, ${data.displayName}, ${data.theme})
      on conflict (user_id) do update set display_name = ${data.displayName}, theme = ${data.theme}`;
    if (data.displayName) {
      await sql`update "user" set name = ${data.displayName} where id = ${context.userId}`;
      await sql`update memberships set display_name = ${data.displayName} where user_id = ${context.userId}`;
    }
    const c = await loadCtx(context.userId);
    if (!c) return { ready: false as const };
    return workspacePayload(c);
  });

const INTERESTED = [
  "Interested",
  "Webinar Registered",
  "Webinar Attended",
  "Follow-up",
  "Payment Pending",
  "Converted",
];

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { range?: string; from?: string; to?: string } | undefined) => ({
    range: input?.range || "30d",
    from: input?.from || "",
    to: input?.to || "",
  }))
  .handler(async ({ context, data }): Promise<DashboardData> => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const bounds = rangeBounds(data.range, c.timezone, data.from, data.to);
    const stages = await sql<{ id: string; name: string; tone: string; outcome: string; position: number }>`
      select id, name, tone, outcome, position from stages where organization_id = ${c.orgId} order by position
    `;

    const countWhere = (column: string, start: string | null, end: string | null) => {
      const a = new Args();
      let w = orgWhere(c, a);
      if (start && end) w += ` and ${column} >= ${a.add(start)} and ${column} < ${a.add(end)}`;
      return { w, params: a.params };
    };

    async function count(column: string, start: string | null, end: string | null, extra = "") {
      const { w, params } = countWhere(column, start, end);
      const rows = await sql.query<{ n: number }>(`select count(*) as n from leads l where ${w} ${extra}`, params);
      return num(rows[0]?.n);
    }

    const interestedList = INTERESTED.map((n) => `'${n.replace(/'/g, "")}'`).join(",");
    const stageFilter = `and l.stage_id in (select id from stages sx where sx.organization_id = l.organization_id and sx.name in (${interestedList}))`;
    const days = listDays(bounds.start, bounds.end, c.timezone).slice(-30);
    const preferred = ["New Lead", "Connected", "Interested", "Webinar Registered"];
    let columns = preferred
      .map((name) => stages.find((s) => s.name === name))
      .filter((s): s is (typeof stages)[number] => Boolean(s));
    if (columns.length < 4) columns = stages.filter((s) => s.outcome === "open").slice(0, 4);

    const stampA = new Args();
    let stampW = orgWhere(c, stampA);
    if (bounds.start) stampW += ` and (l.created_at >= ${stampA.add(bounds.prevStart ?? bounds.start)} or l.converted_at >= ${stampA.add(bounds.prevStart ?? bounds.start)})`;

    const regA = new Args();
    let regW = `r.organization_id = ${regA.add(c.orgId)}`;
    if (c.role === "executive") regW += ` and l.assigned_membership_id = ${regA.add(c.membershipId)}`;
    if (bounds.start && bounds.end) regW += ` and r.created_at >= ${regA.add(bounds.start)} and r.created_at < ${regA.add(bounds.end)}`;

    const prevRegA = new Args();
    let prevRegW = `r.organization_id = ${prevRegA.add(c.orgId)}`;
    if (c.role === "executive") prevRegW += ` and l.assigned_membership_id = ${prevRegA.add(c.membershipId)}`;
    if (bounds.prevStart && bounds.start) {
      prevRegW += ` and r.created_at >= ${prevRegA.add(bounds.prevStart)} and r.created_at < ${prevRegA.add(bounds.start)}`;
    }

    const srcA = new Args();
    let srcW = orgWhere(c, srcA);
    if (bounds.start && bounds.end) srcW += ` and l.created_at >= ${srcA.add(bounds.start)} and l.created_at < ${srcA.add(bounds.end)}`;

    const teamA2 = new Args();
    const orgP = teamA2.add(c.orgId);
    const assignScope = c.role === "executive" ? `l.assigned_membership_id = ${teamA2.add(c.membershipId)}` : "true";
    const teamScope = c.role === "executive" ? `m.id = ${teamA2.add(c.membershipId)}` : "true";

    const fuA = new Args();
    let fuW = `f.organization_id = ${fuA.add(c.orgId)} and f.status = 'open'`;
    if (c.role === "executive") fuW += ` and (f.membership_id = ${fuA.add(c.membershipId)} or f.membership_id is null)`;

    const moneyA = new Args();
    let moneyW = orgWhere(c, moneyA);
    if (bounds.start && bounds.end) {
      moneyW += ` and l.converted_at >= ${moneyA.add(bounds.start)} and l.converted_at < ${moneyA.add(bounds.end)}`;
    }
    const pipeA = new Args();
    const pipeW = `${orgWhere(c, pipeA)} and s.outcome = 'open'`;

    const [
      curTotal,
      prevTotal,
      curContacted,
      prevContacted,
      curInterested,
      prevInterested,
      curWon,
      prevWon,
      regRows,
      prevRegRows,
      stamps,
      srcRows,
      teamRows2,
      followRows,
      money,
      pipe,
      overdue,
      pipeline,
    ] = await Promise.all([
      count("l.created_at", bounds.start, bounds.end),
      bounds.prevStart && bounds.start ? count("l.created_at", bounds.prevStart, bounds.start) : 0,
      count("l.last_contacted_at", bounds.start, bounds.end),
      bounds.prevStart && bounds.start ? count("l.last_contacted_at", bounds.prevStart, bounds.start) : 0,
      count("l.created_at", bounds.start, bounds.end, stageFilter),
      bounds.prevStart && bounds.start ? count("l.created_at", bounds.prevStart, bounds.start, stageFilter) : 0,
      count("l.converted_at", bounds.start, bounds.end),
      bounds.prevStart && bounds.start ? count("l.converted_at", bounds.prevStart, bounds.start) : 0,
      sql.query<{ n: number }>(
        `select count(*) as n from webinar_regs r join leads l on l.id = r.lead_id where ${regW}`,
        regA.params,
      ),
      bounds.prevStart
        ? sql.query<{ n: number }>(
            `select count(*) as n from webinar_regs r join leads l on l.id = r.lead_id where ${prevRegW}`,
            prevRegA.params,
          )
        : Promise.resolve([{ n: 0 }]),
      sql.query<{ created_at: unknown; converted_at: unknown; last_contacted_at: unknown; stage_name: string }>(
        `select l.created_at, l.converted_at, l.last_contacted_at, s.name as stage_name ${LEAD_FROM} where ${stampW}`,
        stampA.params,
      ),
      sql.query<{ source: string; n: number }>(
        `select coalesce(nullif(l.source, ''), 'Unspecified') as source, count(*) as n from leads l where ${srcW} group by 1 order by n desc`,
        srcA.params,
      ),
      sql.query<{ id: string; name: string; total: number; converted: number }>(
        `select m.id, m.display_name as name,
                count(l.id) filter (where l.id is not null and ${assignScope}) as total,
                count(l.converted_at) filter (where ${assignScope}) as converted
         from memberships m
         left join leads l on l.assigned_membership_id = m.id and l.organization_id = m.organization_id
         where m.organization_id = ${orgP} and m.active = true
           and (${teamScope})
         group by m.id, m.display_name
         order by converted desc, total desc`,
        teamA2.params,
      ),
      sql.query<{
        id: string;
        due_at: unknown;
        notes: string;
        kind: string;
        full_name: string | null;
        priority: string | null;
      }>(
        `select f.id, f.due_at, f.notes, f.kind, l.full_name, l.priority
         from follow_ups f
         left join leads l on l.id = f.lead_id
         where ${fuW}
         order by f.due_at asc
         limit 4`,
        fuA.params,
      ),
      sql.query<{ collected: unknown }>(
        `select coalesce(sum(l.collected_amount), 0) as collected from leads l where ${moneyW}`,
        moneyA.params,
      ),
      sql.query<{ pipeline: unknown }>(
        `select coalesce(sum(l.expected_value), 0) as pipeline ${LEAD_FROM} where ${pipeW}`,
        pipeA.params,
      ),
      sql.query<{ n: number }>(
        `select count(*) as n from follow_ups f where f.organization_id = $1 and f.status = 'open' and f.due_at < now()
         ${c.role === "executive" ? "and f.membership_id = $2" : ""}`,
        c.role === "executive" ? [c.orgId, c.membershipId] : [c.orgId],
      ),
      Promise.all(
        columns.map(async (stage) => {
          const a = new Args();
          const w = `${orgWhere(c, a)} and l.stage_id = ${a.add(stage.id)}`;
          const [countRows, leads] = await Promise.all([
            sql.query<{ n: number }>(`select count(*) as n from leads l where ${w}`, a.params),
            queryLeads(sql, `${w} order by l.updated_at desc limit 3`, a.params),
          ]);
          return {
            stageId: stage.id,
            name: stage.name,
            tone: stage.tone,
            count: num(countRows[0]?.n),
            leads: leads.map((row) => cardOf(mapLead(row))),
          };
        }),
      ),
    ]);
    const bucket = (pick: (row: (typeof stamps)[number]) => unknown, allowed?: (row: (typeof stamps)[number]) => boolean) => {
      const map = new Map<string, number>();
      for (const day of days) map.set(day, 0);
      for (const row of stamps) {
        if (allowed && !allowed(row)) continue;
        const value = pick(row);
        if (!value) continue;
        const key = dayKey(iso(value) ?? "", c.timezone);
        if (map.has(key)) map.set(key, (map.get(key) ?? 0) + 1);
      }
      return days.map((d) => map.get(d) ?? 0);
    };

    const delta = (cur: number, prev: number): number | null => {
      if (!bounds.start) return null;
      if (prev === 0) return cur === 0 ? 0 : 100;
      return Math.round(((cur - prev) / prev) * 100);
    };

    const chart = days.map((day, i) => ({
      day,
      label: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: c.timezone }).format(
        new Date(`${day}T12:00:00Z`),
      ),
      leads: bucket((r) => r.created_at)[i] ?? 0,
      conversions: bucket((r) => r.converted_at)[i] ?? 0,
    }));

    const srcTotal = srcRows.reduce((sum, row) => sum + num(row.n), 0) || 1;
    const sources = srcRows.map((row) => ({
      name: row.source,
      count: num(row.n),
      pct: Math.round((num(row.n) / srcTotal) * 100),
    }));

    const leadSeries = bucket((r) => r.created_at);
    const contactSeries = bucket((r) => r.last_contacted_at);
    const interestSeries = bucket(
      (r) => r.created_at,
      (r) => INTERESTED.includes(r.stage_name),
    );
    const convSeries = bucket((r) => r.converted_at);

    return {
      range: data.range,
      kpis: [
        { key: "total", label: "Total Leads", value: curTotal, delta: delta(curTotal, prevTotal), series: leadSeries },
        { key: "contacted", label: "Contacted Leads", value: curContacted, delta: delta(curContacted, prevContacted), series: contactSeries },
        { key: "interested", label: "Interested Leads", value: curInterested, delta: delta(curInterested, prevInterested), series: interestSeries },
        { key: "webinar", label: "Webinar Registrations", value: num(regRows[0]?.n), delta: delta(num(regRows[0]?.n), num(prevRegRows[0]?.n)), series: leadSeries.map(() => 0) },
        { key: "converted", label: "Conversions", value: curWon, delta: delta(curWon, prevWon), series: convSeries },
      ],
      pipeline,
      chart,
      sources,
      team: teamRows2.map((row) => {
        const total = num(row.total);
        const converted = num(row.converted);
        return {
          id: row.id,
          name: row.name,
          total,
          converted,
          rate: total === 0 ? 0 : Math.round((converted / total) * 100),
        };
      }),
      followups: followRows.map((row) => ({
        id: row.id,
        dueAt: iso(row.due_at) ?? new Date().toISOString(),
        label: row.notes || row.kind,
        priority: row.priority || "medium",
        kind: row.kind,
        leadName: row.full_name || "No lead",
      })),
      totals: {
        collected: num(money[0]?.collected),
        pipelineValue: num(pipe[0]?.pipeline),
        conversionRate: curTotal === 0 ? 0 : Math.round((curWon / curTotal) * 1000) / 10,
        overdue: num(overdue[0]?.n),
      },
    };
  });

export const listLeads = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    q?: string;
    stageId?: string;
    priority?: string;
    source?: string;
    assigneeId?: string;
    page?: number;
    sort?: string;
  }) => ({
    q: (input?.q ?? "").trim().slice(0, 120),
    stageId: input?.stageId ?? "",
    priority: input?.priority ?? "",
    source: input?.source ?? "",
    assigneeId: input?.assigneeId ?? "",
    page: Math.max(1, Math.min(500, Number(input?.page) || 1)),
    sort: input?.sort === "name" || input?.sort === "priority" ? input.sort : "updated",
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const a = new Args();
    let where = orgWhere(c, a);
    if (data.q) {
      const like = `%${data.q.replace(/[%_]/g, "")}%`;
      where += ` and (l.full_name ilike ${a.add(like)} or l.email_norm ilike ${a.add(like.toLowerCase())} or l.phone_norm like ${a.add(`%${normalizePhone(data.q) || data.q.replace(/\D/g, "")}%`)})`;
    }
    if (data.stageId) where += ` and l.stage_id = ${a.add(data.stageId)}`;
    if (data.priority) where += ` and l.priority = ${a.add(data.priority)}`;
    if (data.source) where += ` and l.source = ${a.add(data.source)}`;
    if (data.assigneeId) where += ` and l.assigned_membership_id = ${a.add(data.assigneeId)}`;
    const order = data.sort === "name" ? "l.full_name asc" : data.sort === "priority" ? "l.priority asc, l.updated_at desc" : "l.updated_at desc";
    const pageSize = 12;
    const offset = (data.page - 1) * pageSize;
    const [totalRows, rows] = await Promise.all([
      sql.query<{ n: number }>(`select count(*) as n from leads l where ${where}`, a.params),
      queryLeads(sql, `${where} order by ${order} limit ${pageSize} offset ${offset}`, a.params),
    ]);
    return {
      total: num(totalRows[0]?.n),
      page: data.page,
      pageSize,
      leads: rows.map((row) => mapLead(row)),
    };
  });

export const getLead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string }) => {
    const id = (input?.id ?? "").trim();
    if (!id) throw new Error("Missing lead.");
    return { id };
  })
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const a = new Args();
    const where = `${orgWhere(c, a)} and l.id = ${a.add(data.id)}`;
    const rows = await queryLeads(sql, where, a.params);
    const row = rows[0];
    if (!row) throw new Error("Lead not found.");
    const activities = await sql.query<{ id: string; kind: string; body: string; created_at: unknown; actor: string | null }>(
      `select a.id, a.kind, a.body, a.created_at, m.display_name as actor
       from activities a
       left join memberships m on m.id = a.membership_id
       where a.lead_id = $1 and a.organization_id = $2
       order by a.created_at desc
       limit 80`,
      [data.id, c.orgId],
    );
    const followups = await sql<{
      id: string;
      kind: string;
      due_at: unknown;
      notes: string;
      status: string;
    }>`select id, kind, due_at, notes, status from follow_ups where lead_id = ${data.id} and organization_id = ${c.orgId} order by due_at desc`;
    const regs = await sql<{ title: string; slot_label: string; starts_at: unknown; attended: boolean | null }>`
      select w.title, w.slot_label, w.starts_at, r.attended
      from webinar_regs r join webinars w on w.id = r.webinar_id
      where r.lead_id = ${data.id} and r.organization_id = ${c.orgId}
    `;
    const fields = await sql<{ id: string; label: string; key: string; field_type: string; value: string | null }>`
      select f.id, f.label, f.key, f.field_type, v.value
      from custom_fields f
      left join lead_custom_values v on v.field_id = f.id and v.lead_id = ${data.id}
      where f.organization_id = ${c.orgId}
      order by f.created_at
    `;
    const transitions = await sql<{ created_at: unknown; from_name: string | null; to_name: string }>`
      select t.created_at, sf.name as from_name, st.name as to_name
      from stage_transitions t
      left join stages sf on sf.id = t.from_stage_id
      join stages st on st.id = t.to_stage_id
      where t.lead_id = ${data.id} and t.organization_id = ${c.orgId}
      order by t.created_at desc
      limit 40
    `;
    return {
      lead: mapLead(row),
      activities: activities.map((item) => ({
        id: item.id,
        kind: item.kind,
        body: item.body,
        createdAt: iso(item.created_at) ?? "",
        actor: item.actor ?? "System",
      })) satisfies Activity[],
      followups: followups.map((item) => ({
        id: item.id,
        kind: item.kind,
        dueAt: iso(item.due_at) ?? "",
        notes: item.notes,
        status: item.status,
      })),
      webinars: regs.map((item) => ({
        title: item.title,
        slot: item.slot_label,
        startsAt: iso(item.starts_at) ?? "",
        attended: item.attended,
      })),
      fields: fields.map((item) => ({
        id: item.id,
        label: item.label,
        key: item.key,
        type: item.field_type,
        value: item.value ?? "",
      })),
      transitions: transitions.map((item) => ({
        at: iso(item.created_at) ?? "",
        from: item.from_name,
        to: item.to_name,
      })),
    };
  });

export type LeadInput = {
  id?: string;
  fullName?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  city?: string;
  state?: string;
  country?: string;
  education?: string;
  profession?: string;
  age?: string;
  source?: string;
  campaign?: string;
  productInterest?: string;
  priority?: string;
  stageId?: string;
  notes?: string;
  expectedValue?: number;
  collectedAmount?: number;
  doNotContact?: boolean;
  assignedMembershipId?: string | null;
  custom?: { fieldId: string; value: string }[];
};

export function cleanLead(input: LeadInput) {
  const fullName = (input.fullName ?? "").trim();
  if (fullName.length < 2) throw new Error("A lead needs a name.");
  const email = (input.email ?? "").trim();
  const phone = (input.phone ?? "").trim();
  if (!isValidEmail(email)) throw new Error("Email looks invalid.");
  if (!isValidPhone(phone)) throw new Error("Phone looks invalid.");
  const priority = input.priority === "high" || input.priority === "low" ? input.priority : "medium";
  const ageNum = input.age ? Number(input.age) : null;
  return {
    fullName,
    phone,
    phoneNorm: normalizePhone(phone),
    whatsapp: (input.whatsapp ?? "").trim(),
    email,
    emailNorm: email.toLowerCase(),
    city: (input.city ?? "").trim().slice(0, 80),
    state: (input.state ?? "").trim().slice(0, 80),
    country: (input.country ?? "").trim().slice(0, 80),
    education: (input.education ?? "").trim().slice(0, 120),
    profession: (input.profession ?? "").trim().slice(0, 120),
    age: ageNum != null && Number.isFinite(ageNum) ? Math.round(ageNum) : null,
    source: (input.source ?? "").trim().slice(0, 80),
    campaign: (input.campaign ?? "").trim().slice(0, 80),
    productInterest: (input.productInterest ?? "").trim().slice(0, 120),
    priority,
    stageId: (input.stageId ?? "").trim(),
    notes: (input.notes ?? "").slice(0, 4000),
    expectedValue: Math.max(0, Number(input.expectedValue) || 0),
    collectedAmount: Math.max(0, Number(input.collectedAmount) || 0),
    doNotContact: Boolean(input.doNotContact),
    assignedMembershipId: input.assignedMembershipId || null,
    custom: Array.isArray(input.custom) ? input.custom.slice(0, 40) : [],
  };
}

export async function assertStage(sql: Sql, c: CrmCtx, stageId: string) {
  const rows = await sql<{ id: string; outcome: string; name: string }>`
    select id, outcome, name from stages where id = ${stageId} and organization_id = ${c.orgId} limit 1
  `;
  if (!rows[0]) throw new Error("That stage is not in this workspace.");
  return rows[0];
}

export async function assertAssignee(sql: Sql, c: CrmCtx, membershipId: string | null) {
  if (!membershipId) return;
  if (c.role === "executive" && membershipId !== c.membershipId) {
    throw new Error("You can only assign leads to yourself.");
  }
  const rows = await sql<{ id: string }>`
    select id from memberships where id = ${membershipId} and organization_id = ${c.orgId} and active = true limit 1
  `;
  if (!rows.length) throw new Error("That teammate is not in this workspace.");
}

