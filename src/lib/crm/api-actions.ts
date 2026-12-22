import { createServerFn } from "@tanstack/react-start";
import {
  Args,
  assertAssignee,
  assertStage,
  authMiddleware,
  cleanLead,
  mapLead,
  must,
  orgWhere,
  queryLeads,
  type LeadInput,
} from "./api";
import { audit, canConfigure, canManage, iso, nid, num, sqlOf, workspacePayload, type CrmCtx } from "./ctx";
import { isValidEmail, isValidPhone, normalizePhone } from "./phone";
import type { ImportIssue, ImportRow } from "./types";
import type { Sql } from "@/lib/db";

async function touchLead(sql: Sql, c: CrmCtx, leadId: string) {
  const a = new Args();
  const where = `${orgWhere(c, a)} and l.id = ${a.add(leadId)}`;
  const rows = await queryLeads(sql, where, a.params);
  if (!rows[0]) throw new Error("Lead not found.");
  return rows[0];
}

async function logAct(sql: Sql, c: CrmCtx, leadId: string, kind: string, body: string) {
  await sql`insert into activities (id, organization_id, lead_id, membership_id, kind, body)
    values (${nid()}, ${c.orgId}, ${leadId}, ${c.membershipId}, ${kind}, ${body.slice(0, 2000)})`;
}

async function refreshNext(sql: Sql, orgId: string, leadId: string) {
  const rows = await sql<{ due_at: unknown }>`
    select due_at from follow_ups
    where lead_id = ${leadId} and organization_id = ${orgId} and status = 'open'
    order by due_at asc limit 1
  `;
  await sql`update leads set next_follow_up_at = ${rows[0] ? iso(rows[0].due_at) : null}, updated_at = now()
    where id = ${leadId} and organization_id = ${orgId}`;
}

async function saveCustom(sql: Sql, orgId: string, leadId: string, custom: { fieldId: string; value: string }[]) {
  for (const item of custom) {
    const fields = await sql<{ id: string }>`
      select id from custom_fields where id = ${item.fieldId} and organization_id = ${orgId} limit 1
    `;
    if (!fields.length) continue;
    const value = item.value.slice(0, 500);
    await sql`insert into lead_custom_values (lead_id, field_id, value)
      values (${leadId}, ${item.fieldId}, ${value})
      on conflict (lead_id, field_id) do update set value = ${value}`;
  }
}

export const saveLead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: LeadInput) => ({ id: (input?.id ?? "").trim(), ...cleanLead(input ?? {}) }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    if (!data.stageId) throw new Error("Choose a stage.");
    const stage = await assertStage(sql, c, data.stageId);
    if (!canManage(c.role) && data.assignedMembershipId && data.assignedMembershipId !== c.membershipId) {
      throw new Error("You can only assign leads to yourself.");
    }
    await assertAssignee(sql, c, data.assignedMembershipId);
    const assignee = c.role === "executive" ? c.membershipId : data.assignedMembershipId;
    const dnc = data.doNotContact || stage.name === "Do Not Contact";
    const won = stage.outcome === "won";
    if (data.id) {
      await touchLead(sql, c, data.id);
      await sql`update leads set
        full_name = ${data.fullName}, phone = ${data.phone}, phone_norm = ${data.phoneNorm},
        whatsapp = ${data.whatsapp}, email = ${data.email}, email_norm = ${data.emailNorm},
        city = ${data.city}, state = ${data.state}, country = ${data.country},
        education = ${data.education}, profession = ${data.profession}, age = ${data.age},
        source = ${data.source}, campaign = ${data.campaign}, product_interest = ${data.productInterest},
        priority = ${data.priority}, stage_id = ${data.stageId}, notes = ${data.notes},
        expected_value = ${data.expectedValue}, collected_amount = ${data.collectedAmount},
        do_not_contact = ${dnc}, assigned_membership_id = ${assignee},
        outcome = ${stage.outcome === "lost" ? "lost" : "open"},
        converted_at = case when ${won} then coalesce(converted_at, now()) else converted_at end,
        updated_at = now()
        where id = ${data.id} and organization_id = ${c.orgId}`;
      await saveCustom(sql, c.orgId, data.id, data.custom);
      await logAct(sql, c, data.id, "update", "Updated lead details");
      await audit(sql, c, "update", "lead", data.id, data.fullName);
      return { id: data.id };
    }
    const id = nid();
    await sql`insert into leads (
      id, organization_id, full_name, phone, phone_norm, whatsapp, email, email_norm,
      city, state, country, education, profession, age, source, campaign, product_interest, priority,
      stage_id, outcome, assigned_membership_id, notes, expected_value, collected_amount, do_not_contact,
      converted_at, created_by
    ) values (
      ${id}, ${c.orgId}, ${data.fullName}, ${data.phone}, ${data.phoneNorm}, ${data.whatsapp}, ${data.email}, ${data.emailNorm},
      ${data.city}, ${data.state}, ${data.country}, ${data.education}, ${data.profession}, ${data.age}, ${data.source}, ${data.campaign},
      ${data.productInterest}, ${data.priority}, ${data.stageId}, ${stage.outcome === "lost" ? "lost" : "open"}, ${assignee ?? c.membershipId},
      ${data.notes}, ${data.expectedValue}, ${data.collectedAmount}, ${dnc}, ${won ? new Date().toISOString() : null}, ${c.userId}
    )`;
    await saveCustom(sql, c.orgId, id, data.custom);
    await logAct(sql, c, id, "create", "Lead created");
    await audit(sql, c, "create", "lead", id, data.fullName);
    return { id };
  });

export const moveLead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; stageId?: string; collectedAmount?: number }) => ({
    id: (input?.id ?? "").trim(),
    stageId: (input?.stageId ?? "").trim(),
    collectedAmount: input?.collectedAmount == null ? null : Math.max(0, Number(input.collectedAmount) || 0),
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!data.id || !data.stageId) throw new Error("Missing lead or stage.");
    const sql = await sqlOf();
    const current = await touchLead(sql, c, data.id);
    const stage = await assertStage(sql, c, data.stageId);
    if (current.stage_id === stage.id) return { ok: true };
    const won = stage.outcome === "won";
    const dnc = stage.name === "Do Not Contact" ? true : current.do_not_contact && stage.name !== "Do Not Contact" ? false : current.do_not_contact;
    await sql`update leads set stage_id = ${stage.id},
      outcome = ${stage.outcome === "lost" ? "lost" : stage.outcome === "won" ? "open" : "open"},
      do_not_contact = ${dnc},
      converted_at = ${won ? iso(current.converted_at) ?? new Date().toISOString() : iso(current.converted_at)},
      collected_amount = ${data.collectedAmount == null ? num(current.collected_amount) : data.collectedAmount},
      updated_at = now()
      where id = ${data.id} and organization_id = ${c.orgId}`;
    await sql`insert into stage_transitions (id, organization_id, lead_id, from_stage_id, to_stage_id, membership_id)
      values (${nid()}, ${c.orgId}, ${data.id}, ${current.stage_id}, ${stage.id}, ${c.membershipId})`;
    await logAct(sql, c, data.id, "stage", `Moved from ${current.stage_name} to ${stage.name}`);
    return { ok: true };
  });

export const bulkLeads = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { ids?: string[]; stageId?: string; assigneeId?: string; priority?: string }) => ({
    ids: (input?.ids ?? []).map(String).slice(0, 100),
    stageId: (input?.stageId ?? "").trim(),
    assigneeId: (input?.assigneeId ?? "").trim(),
    priority: input?.priority === "high" || input?.priority === "low" || input?.priority === "medium" ? input.priority : "",
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canManage(c.role) && data.assigneeId && data.assigneeId !== c.membershipId) {
      throw new Error("You can only assign leads to yourself.");
    }
    const sql = await sqlOf();
    if (data.stageId) await assertStage(sql, c, data.stageId);
    if (data.assigneeId) await assertAssignee(sql, c, data.assigneeId);
    let changed = 0;
    for (const id of data.ids) {
      try {
        await touchLead(sql, c, id);
      } catch {
        continue;
      }
      if (data.stageId) {
        await sql`update leads set stage_id = ${data.stageId}, updated_at = now() where id = ${id} and organization_id = ${c.orgId}`;
        await sql`insert into stage_transitions (id, organization_id, lead_id, from_stage_id, to_stage_id, membership_id)
          values (${nid()}, ${c.orgId}, ${id}, ${null}, ${data.stageId}, ${c.membershipId})`;
      }
      if (data.assigneeId) {
        await sql`update leads set assigned_membership_id = ${data.assigneeId}, updated_at = now() where id = ${id} and organization_id = ${c.orgId}`;
      }
      if (data.priority) {
        await sql`update leads set priority = ${data.priority}, updated_at = now() where id = ${id} and organization_id = ${c.orgId}`;
      }
      changed += 1;
    }
    await audit(sql, c, "bulk", "lead", "", `Updated ${changed} leads`);
    return { changed };
  });

export const logTouch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { leadId?: string; kind?: string; body?: string }) => ({
    leadId: (input?.leadId ?? "").trim(),
    kind: input?.kind === "whatsapp" || input?.kind === "call" || input?.kind === "note" ? input.kind : "note",
    body: (input?.body ?? "").trim().slice(0, 2000),
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!data.leadId || !data.body) throw new Error("Add a note before saving.");
    const sql = await sqlOf();
    const lead = await touchLead(sql, c, data.leadId);
    if ((data.kind === "whatsapp" || data.kind === "call") && (lead.do_not_contact || lead.stage_name === "Do Not Contact")) {
      throw new Error("This lead is do-not-contact. Outreach is blocked.");
    }
    await logAct(sql, c, data.leadId, data.kind, data.body);
    if (data.kind !== "note") {
      await sql`update leads set last_contacted_at = now(), updated_at = now() where id = ${data.leadId} and organization_id = ${c.orgId}`;
    }
    return { ok: true };
  });

export const saveFollowUp = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; leadId?: string; kind?: string; dueAt?: string; notes?: string; membershipId?: string }) => ({
    id: (input?.id ?? "").trim(),
    leadId: (input?.leadId ?? "").trim(),
    kind: ["phone", "whatsapp", "webinar", "presentation", "general"].includes(input?.kind ?? "") ? (input?.kind as string) : "general",
    dueAt: (input?.dueAt ?? "").trim(),
    notes: (input?.notes ?? "").trim().slice(0, 1000),
    membershipId: (input?.membershipId ?? "").trim(),
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const due = new Date(data.dueAt);
    if (Number.isNaN(due.getTime())) throw new Error("Choose a follow-up date.");
    const sql = await sqlOf();
    if (data.leadId) await touchLead(sql, c, data.leadId);
    const assignee = data.membershipId || c.membershipId;
    if (!canManage(c.role) && assignee !== c.membershipId) throw new Error("You can only schedule your own follow-ups.");
    await assertAssignee(sql, c, assignee);
    if (data.id) {
      const existing = await sql<{ id: string }>`
        select id from follow_ups where id = ${data.id} and organization_id = ${c.orgId} limit 1
      `;
      if (!existing.length) throw new Error("Follow-up not found.");
      await sql`update follow_ups set lead_id = ${data.leadId || null}, kind = ${data.kind}, due_at = ${due.toISOString()},
        notes = ${data.notes}, membership_id = ${assignee}
        where id = ${data.id} and organization_id = ${c.orgId} and status = 'open'`;
    } else {
      await sql`insert into follow_ups (id, organization_id, lead_id, membership_id, kind, due_at, notes, status)
        values (${nid()}, ${c.orgId}, ${data.leadId || null}, ${assignee}, ${data.kind}, ${due.toISOString()}, ${data.notes}, 'open')`;
    }
    if (data.leadId) await refreshNext(sql, c.orgId, data.leadId);
    return { ok: true };
  });

export const completeFollowUp = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; confirm?: boolean }) => ({
    id: (input?.id ?? "").trim(),
    confirm: input?.confirm === true,
  }))
  .handler(async ({ context, data }) => {
    if (!data.confirm) throw new Error("Confirm before completing a follow-up.");
    const c = await must(context.userId);
    const sql = await sqlOf();
    const rows = await sql<{ id: string; lead_id: string | null; membership_id: string | null }>`
      select id, lead_id, membership_id from follow_ups where id = ${data.id} and organization_id = ${c.orgId} limit 1
    `;
    const row = rows[0];
    if (!row) throw new Error("Follow-up not found.");
    if (c.role === "executive" && row.membership_id && row.membership_id !== c.membershipId) {
      throw new Error("That follow-up is assigned to someone else.");
    }
    await sql`update follow_ups set status = 'completed', completed_at = now()
      where id = ${data.id} and organization_id = ${c.orgId} and status = 'open'`;
    if (row.lead_id) {
      await logAct(sql, c, row.lead_id, "followup", "Follow-up marked complete");
      await refreshNext(sql, c.orgId, row.lead_id);
    }
    return { ok: true };
  });

export const listFollowUps = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { filter?: string }) => ({ filter: input?.filter || "open" }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const a = new Args();
    let where = `f.organization_id = ${a.add(c.orgId)}`;
    if (c.role === "executive") where += ` and (f.membership_id = ${a.add(c.membershipId)} or f.membership_id is null)`;
    if (data.filter === "overdue") where += " and f.status = 'open' and f.due_at < now()";
    else if (data.filter === "upcoming") where += " and f.status = 'open' and f.due_at >= now()";
    else if (data.filter === "completed") where += " and f.status = 'completed'";
    else where += " and f.status = 'open'";
    const rows = await sql.query<{
      id: string;
      lead_id: string | null;
      kind: string;
      due_at: unknown;
      notes: string;
      status: string;
      full_name: string | null;
      priority: string | null;
      membership_id: string | null;
      assignee: string | null;
    }>(
      `select f.id, f.lead_id, f.kind, f.due_at, f.notes, f.status, l.full_name, l.priority, f.membership_id, m.display_name as assignee
       from follow_ups f
       left join leads l on l.id = f.lead_id
       left join memberships m on m.id = f.membership_id
       where ${where}
       order by f.due_at asc
       limit 200`,
      a.params,
    );
    return rows.map((row) => ({
      id: row.id,
      leadId: row.lead_id,
      leadName: row.full_name ?? "No lead",
      kind: row.kind,
      dueAt: iso(row.due_at) ?? "",
      notes: row.notes,
      status: row.status,
      priority: row.priority ?? "medium",
      membershipId: row.membership_id,
      assignee: row.assignee ?? "Unassigned",
    }));
  });

export const listTasks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const a = new Args();
    let where = `t.organization_id = ${a.add(c.orgId)}`;
    if (c.role === "executive") where += ` and (t.membership_id = ${a.add(c.membershipId)} or t.membership_id is null)`;
    const rows = await sql.query<{
      id: string;
      title: string;
      notes: string;
      due_at: unknown;
      status: string;
      lead_id: string | null;
      full_name: string | null;
    }>(
      `select t.id, t.title, t.notes, t.due_at, t.status, t.lead_id, l.full_name
       from tasks t left join leads l on l.id = t.lead_id
       where ${where}
       order by t.status asc, t.due_at asc nulls last
       limit 200`,
      a.params,
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      notes: row.notes,
      dueAt: iso(row.due_at),
      status: row.status,
      leadId: row.lead_id,
      leadName: row.full_name,
    }));
  });

export const saveTask = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; title?: string; notes?: string; dueAt?: string; leadId?: string; done?: boolean }) => ({
    id: (input?.id ?? "").trim(),
    title: (input?.title ?? "").trim().slice(0, 160),
    notes: (input?.notes ?? "").trim().slice(0, 1000),
    dueAt: (input?.dueAt ?? "").trim(),
    leadId: (input?.leadId ?? "").trim(),
    done: input?.done === true,
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!data.title) throw new Error("A task needs a title.");
    const sql = await sqlOf();
    if (data.leadId) await touchLead(sql, c, data.leadId);
    const due = data.dueAt ? new Date(data.dueAt).toISOString() : null;
    if (data.id) {
      await sql`update tasks set title = ${data.title}, notes = ${data.notes}, due_at = ${due},
        lead_id = ${data.leadId || null}, status = ${data.done ? "completed" : "open"}
        where id = ${data.id} and organization_id = ${c.orgId}`;
    } else {
      await sql`insert into tasks (id, organization_id, lead_id, membership_id, title, notes, due_at, status)
        values (${nid()}, ${c.orgId}, ${data.leadId || null}, ${c.membershipId}, ${data.title}, ${data.notes}, ${due}, ${data.done ? "completed" : "open"})`;
    }
    return { ok: true };
  });

export const listPipeline = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const stages = await sql<{ id: string; name: string; tone: string; outcome: string; position: number }>`
      select id, name, tone, outcome, position from stages where organization_id = ${c.orgId} order by position
    `;
    const columns = [];
    for (const stage of stages) {
      const a = new Args();
      const where = `${orgWhere(c, a)} and l.stage_id = ${a.add(stage.id)}`;
      const countRows = await sql.query<{ n: number }>(`select count(*) as n from leads l where ${where}`, a.params);
      const leads = await queryLeads(sql, `${where} order by l.updated_at desc limit 40`, a.params);
      columns.push({
        id: stage.id,
        name: stage.name,
        tone: stage.tone,
        outcome: stage.outcome,
        count: num(countRows[0]?.n),
        leads: leads.map((row) => mapLead(row)),
      });
    }
    return columns;
  });

export const saveStages = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { stages?: { id?: string; name?: string; tone?: string; outcome?: string }[] }) => {
    const stages = (input?.stages ?? []).slice(0, 20).map((stage) => ({
      id: (stage.id ?? "").trim(),
      name: (stage.name ?? "").trim().slice(0, 40),
      tone: (stage.tone ?? "slate").slice(0, 20),
      outcome: stage.outcome === "won" || stage.outcome === "lost" ? stage.outcome : "open",
    }));
    if (stages.some((stage) => stage.name.length < 2)) throw new Error("Every stage needs a name.");
    if (!stages.some((stage) => stage.outcome === "open")) throw new Error("Keep at least one open stage.");
    return { stages };
  })
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canConfigure(c.role)) throw new Error("Only an owner or admin can edit the pipeline.");
    const sql = await sqlOf();
    const existing = await sql<{ id: string }>`select id from stages where organization_id = ${c.orgId}`;
    const keep = new Set(data.stages.map((stage) => stage.id).filter(Boolean));
    for (const row of existing) {
      if (keep.has(row.id)) continue;
      const used = await sql<{ n: number }>`select count(*) as n from leads where stage_id = ${row.id} and organization_id = ${c.orgId}`;
      if (num(used[0]?.n) > 0) throw new Error("Move leads out of a stage before deleting it.");
      await sql`delete from stages where id = ${row.id} and organization_id = ${c.orgId}`;
    }
    for (let i = 0; i < data.stages.length; i += 1) {
      const stage = data.stages[i];
      if (stage.id) {
        await sql`update stages set name = ${stage.name}, tone = ${stage.tone}, outcome = ${stage.outcome}, position = ${i}
          where id = ${stage.id} and organization_id = ${c.orgId}`;
      } else {
        await sql`insert into stages (id, organization_id, name, position, tone, outcome)
          values (${nid()}, ${c.orgId}, ${stage.name}, ${i}, ${stage.tone}, ${stage.outcome})`;
      }
    }
    await audit(sql, c, "update", "stages", c.orgId, "Pipeline updated");
    return workspacePayload(c);
  });

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export const exportLeads = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { ids?: string[] }) => ({ ids: (input?.ids ?? []).slice(0, 500) }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const a = new Args();
    let where = orgWhere(c, a);
    if (data.ids.length) {
      where += ` and l.id in (${data.ids.map((id) => a.add(id)).join(",")})`;
    }
    const rows = await queryLeads(sql, `${where} order by l.created_at desc limit 2000`, a.params);
    const header = ["Name", "Phone", "WhatsApp", "Email", "City", "State", "Source", "Campaign", "Product", "Priority", "Stage", "Assignee", "Expected", "Collected"];
    const lines = [header.join(",")];
    for (const row of rows) {
      const lead = mapLead(row);
      lines.push(
        [
          lead.fullName, lead.phone, lead.whatsapp, lead.email, lead.city, lead.state, lead.source,
          lead.campaign, lead.productInterest, lead.priority, lead.stageName, lead.assignedName,
          lead.expectedValue, lead.collectedAmount,
        ].map(csvCell).join(","),
      );
    }
    return lines.join("\n");
  });

function rowIssues(row: ImportRow): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const empty = !row.name && !row.phone && !row.email && !row.city && !row.notes;
  if (empty) {
    issues.push({ rowNumber: row.rowNumber, level: "warning", code: "empty", message: "Empty row" });
    return issues;
  }
  if (!row.name.trim()) issues.push({ rowNumber: row.rowNumber, level: "error", code: "name", message: "Missing name" });
  if (row.phone && !isValidPhone(row.phone)) issues.push({ rowNumber: row.rowNumber, level: "error", code: "phone", message: "Invalid phone" });
  if (row.email && !isValidEmail(row.email)) issues.push({ rowNumber: row.rowNumber, level: "error", code: "email", message: "Invalid email" });
  if (!row.phone.trim() && !row.email.trim()) {
    issues.push({ rowNumber: row.rowNumber, level: "error", code: "contact", message: "No phone or email" });
  }
  return issues;
}

export const commitImport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { filename?: string; duplicateMode?: string; rows?: ImportRow[] }) => {
    const mode = input?.duplicateMode === "update" || input?.duplicateMode === "separate" ? input.duplicateMode : "skip";
    const rows = (input?.rows ?? []).slice(0, 400).map((row) => ({
      rowNumber: Number(row.rowNumber) || 0,
      name: String(row.name ?? "").trim().slice(0, 120),
      phone: String(row.phone ?? "").trim().slice(0, 40),
      whatsapp: String(row.whatsapp ?? "").trim().slice(0, 40),
      email: String(row.email ?? "").trim().slice(0, 160),
      city: String(row.city ?? "").trim().slice(0, 80),
      state: String(row.state ?? "").trim().slice(0, 80),
      country: String(row.country ?? "").trim().slice(0, 80),
      education: String(row.education ?? "").trim().slice(0, 120),
      profession: String(row.profession ?? "").trim().slice(0, 120),
      age: String(row.age ?? "").trim().slice(0, 8),
      source: String(row.source ?? "").trim().slice(0, 80),
      campaign: String(row.campaign ?? "").trim().slice(0, 80),
      product: String(row.product ?? "").trim().slice(0, 120),
      priority: row.priority === "high" || row.priority === "low" ? row.priority : "medium",
      notes: String(row.notes ?? "").slice(0, 1000),
      force: Boolean(row.force),
    }));
    return { filename: (input?.filename ?? "import").slice(0, 180), duplicateMode: mode, rows };
  })
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canManage(c.role) && c.role !== "executive") throw new Error("You cannot import leads.");
    const sql = await sqlOf();
    const stages = await sql<{ id: string }>`
      select id from stages where organization_id = ${c.orgId} and outcome = 'open' order by position asc limit 1
    `;
    const stageId = stages[0]?.id;
    if (!stageId) throw new Error("Add an open pipeline stage before importing.");
    let imported = 0;
    let updated = 0;
    let duplicates = 0;
    let invalid = 0;
    let skipped = 0;
    const report: string[] = ["row,result,message"];
    const seenPhone = new Map<string, number>();
    const seenEmail = new Map<string, number>();
    for (const row of data.rows) {
      const issues = rowIssues(row);
      if (issues.some((issue) => issue.code === "empty")) {
        skipped += 1;
        report.push(`${row.rowNumber},skipped,Empty row`);
        continue;
      }
      const blocking = issues.filter((issue) => issue.level === "error");
      if (blocking.length && !row.force) {
        invalid += 1;
        report.push(`${row.rowNumber},invalid,"${blocking.map((issue) => issue.message).join("; ")}"`);
        continue;
      }
      const phoneNorm = normalizePhone(row.phone);
      const emailNorm = row.email.toLowerCase();
      const fileDup = (phoneNorm && seenPhone.has(phoneNorm)) || (emailNorm && seenEmail.has(emailNorm));
      if (phoneNorm) seenPhone.set(phoneNorm, row.rowNumber);
      if (emailNorm) seenEmail.set(emailNorm, row.rowNumber);
      let existingId = "";
      if (phoneNorm || emailNorm) {
        const a = new Args();
        let where = orgWhere(c, a);
        const parts: string[] = [];
        if (phoneNorm) parts.push(`l.phone_norm = ${a.add(phoneNorm)}`);
        if (emailNorm) parts.push(`l.email_norm = ${a.add(emailNorm)}`);
        where += ` and (${parts.join(" or ")})`;
        const found = await sql.query<{ id: string }>(`select l.id from leads l where ${where} limit 1`, a.params);
        existingId = found[0]?.id ?? "";
      }
      if (fileDup || existingId) {
        duplicates += 1;
        if (data.duplicateMode === "skip" || (fileDup && data.duplicateMode !== "separate" && !existingId)) {
          if (data.duplicateMode !== "separate") {
            report.push(`${row.rowNumber},duplicate,Skipped duplicate`);
            continue;
          }
        }
        if (existingId && data.duplicateMode === "update") {
          await sql`update leads set
            full_name = coalesce(nullif(${row.name}, ''), full_name),
            phone = coalesce(nullif(${row.phone}, ''), phone),
            phone_norm = coalesce(nullif(${phoneNorm}, ''), phone_norm),
            email = coalesce(nullif(${row.email}, ''), email),
            email_norm = coalesce(nullif(${emailNorm}, ''), email_norm),
            city = coalesce(nullif(${row.city}, ''), city),
            state = coalesce(nullif(${row.state}, ''), state),
            source = coalesce(nullif(${row.source}, ''), source),
            campaign = coalesce(nullif(${row.campaign}, ''), campaign),
            product_interest = coalesce(nullif(${row.product}, ''), product_interest),
            notes = case when ${row.notes} = '' then notes else ${row.notes} end,
            updated_at = now()
            where id = ${existingId} and organization_id = ${c.orgId}`;
          updated += 1;
          report.push(`${row.rowNumber},updated,Matched an existing lead`);
          continue;
        }
        if (data.duplicateMode !== "separate") {
          report.push(`${row.rowNumber},duplicate,Skipped duplicate`);
          continue;
        }
      }
      const age = row.age ? Number(row.age) : null;
      const id = nid();
      await sql`insert into leads (
        id, organization_id, full_name, phone, phone_norm, whatsapp, email, email_norm,
        city, state, country, education, profession, age, source, campaign, product_interest, priority,
        stage_id, assigned_membership_id, notes, created_by
      ) values (
        ${id}, ${c.orgId}, ${row.name || "Unnamed"}, ${row.phone}, ${phoneNorm}, ${row.whatsapp || row.phone}, ${row.email}, ${emailNorm},
        ${row.city}, ${row.state}, ${row.country}, ${row.education}, ${row.profession}, ${Number.isFinite(age) ? age : null},
        ${row.source}, ${row.campaign}, ${row.product}, ${row.priority}, ${stageId}, ${c.membershipId}, ${row.notes}, ${c.userId}
      )`;
      imported += 1;
      report.push(`${row.rowNumber},imported,Created`);
    }
    const reportText = report.join("\n");
    await sql`insert into imports (id, organization_id, user_id, filename, total_rows, imported, updated, duplicates, invalid, skipped, error_report)
      values (${nid()}, ${c.orgId}, ${c.userId}, ${data.filename}, ${data.rows.length}, ${imported}, ${updated}, ${duplicates}, ${invalid}, ${skipped}, ${reportText})`;
    await audit(sql, c, "import", "lead", "", `${imported} imported from ${data.filename}`);
    return { total: data.rows.length, imported, updated, duplicates, invalid, skipped, errorReport: reportText };
  });

export const listImports = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const rows = await sql<{
      id: string;
      filename: string;
      total_rows: number;
      imported: number;
      updated: number;
      duplicates: number;
      invalid: number;
      skipped: number;
      created_at: unknown;
      error_report: string;
    }>`select id, filename, total_rows, imported, updated, duplicates, invalid, skipped, created_at, error_report
       from imports where organization_id = ${c.orgId} order by created_at desc limit 20`;
    return rows.map((row) => ({
      id: row.id,
      filename: row.filename,
      total: num(row.total_rows),
      imported: num(row.imported),
      updated: num(row.updated),
      duplicates: num(row.duplicates),
      invalid: num(row.invalid),
      skipped: num(row.skipped),
      createdAt: iso(row.created_at) ?? "",
      errorReport: row.error_report,
    }));
  });
