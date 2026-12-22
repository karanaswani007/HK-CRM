import { createServerFn } from "@tanstack/react-start";
import { Args, authMiddleware, must, orgWhere } from "./api";
import { applyTemplate } from "./phone";
import { scoreLead } from "./score";
import { audit, canConfigure, canManage, iso, nid, num, sqlOf, type CrmCtx } from "./ctx";
import type { Sql } from "@/lib/db";
import { generateGeminiText } from "./gemini";

async function leadBrief(sql: Sql, c: CrmCtx, leadId: string) {
  const a = new Args();
  const where = `${orgWhere(c, a)} and l.id = ${a.add(leadId)}`;
  const rows = await sql.query<{
    id: string;
    full_name: string;
    phone: string;
    email: string;
    city: string;
    source: string;
    product_interest: string;
    priority: string;
    notes: string;
    do_not_contact: boolean;
    stage_name: string;
    stage_outcome: string;
    last_contacted_at: unknown;
    next_follow_up_at: unknown;
  }>(
    `select l.id, l.full_name, l.phone, l.email, l.city, l.source, l.product_interest, l.priority, l.notes,
            l.do_not_contact, l.last_contacted_at, l.next_follow_up_at, s.name as stage_name, s.outcome as stage_outcome
     from leads l join stages s on s.id = l.stage_id
     where ${where} limit 1`,
    a.params,
  );
  return rows[0] ?? null;
}

export const listTeam = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const members = await sql<{
      id: string;
      display_name: string;
      email: string;
      role: string;
      active: boolean;
      user_id: string | null;
      total: number;
      converted: number;
      open_followups: number;
    }>`
      select m.id, m.display_name, m.email, m.role, m.active, m.user_id,
        (select count(*) from leads l where l.assigned_membership_id = m.id) as total,
        (select count(*) from leads l where l.assigned_membership_id = m.id and l.converted_at is not null) as converted,
        (select count(*) from follow_ups f where f.membership_id = m.id and f.status = 'open') as open_followups
      from memberships m
      where m.organization_id = ${c.orgId}
      order by m.created_at asc
    `;
    const invites = canConfigure(c.role)
      ? await sql<{ id: string; email: string; role: string; status: string; created_at: unknown }>`
          select id, email, role, status, created_at from invitations
          where organization_id = ${c.orgId} order by created_at desc limit 30
        `
      : [];
    return {
      members: members.map((m) => {
        const visible = canManage(c.role) || m.id === c.membershipId;
        const total = visible ? num(m.total) : 0;
        const converted = visible ? num(m.converted) : 0;
        return {
          id: m.id,
          name: m.display_name,
          email: visible ? m.email : "",
          role: m.role,
          active: m.active,
          linked: Boolean(m.user_id),
          total,
          converted,
          openFollowups: visible ? num(m.open_followups) : 0,
          rate: total === 0 ? 0 : Math.round((converted / total) * 100),
          hidden: !visible,
        };
      }),
      invites: invites.map((inv) => ({
        id: inv.id,
        email: inv.email,
        role: inv.role,
        status: inv.status,
        createdAt: iso(inv.created_at) ?? "",
      })),
    };
  });

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { email?: string; role?: string }) => {
    const email = (input?.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email.");
    const role = input?.role === "admin" || input?.role === "manager" || input?.role === "executive" ? input.role : "executive";
    return { email, role };
  })
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canConfigure(c.role)) throw new Error("Only an owner or admin can invite people.");
    if (data.role === "admin" && c.role !== "owner") throw new Error("Only the owner can invite an admin.");
    const sql = await sqlOf();
    await sql`insert into invitations (id, organization_id, email, role, status)
      values (${nid()}, ${c.orgId}, ${data.email}, ${data.role}, 'pending')`;
    await audit(sql, c, "invite", "membership", "", data.email);
    return { ok: true, note: "They join this workspace when they sign in with that email. No invite email is sent." };
  });

export const updateMember = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; role?: string; active?: boolean }) => ({
    id: (input?.id ?? "").trim(),
    role: input?.role ?? "",
    active: input?.active,
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canConfigure(c.role)) throw new Error("Only an owner or admin can change members.");
    const sql = await sqlOf();
    const rows = await sql<{ id: string; role: string; user_id: string | null }>`
      select id, role, user_id from memberships where id = ${data.id} and organization_id = ${c.orgId} limit 1
    `;
    const member = rows[0];
    if (!member) throw new Error("Member not found.");
    if (member.role === "owner") throw new Error("The owner membership cannot be changed here.");
    if (data.role === "admin" && c.role !== "owner") throw new Error("Only the owner can grant admin.");
    const role = data.role === "admin" || data.role === "manager" || data.role === "executive" ? data.role : member.role;
    const active = typeof data.active === "boolean" ? data.active : true;
    await sql`update memberships set role = ${role}, active = ${active} where id = ${member.id} and organization_id = ${c.orgId}`;
    await audit(sql, c, "update", "membership", member.id, `${role} active=${active}`);
    return { ok: true };
  });

export const listCatalog = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const products = await sql<{ id: string; name: string; price: unknown; description: string; active: boolean }>`
      select id, name, price, description, active from products where organization_id = ${c.orgId} order by created_at
    `;
    const templates = await sql<{ id: string; name: string; category: string; language: string; body: string }>`
      select id, name, category, language, body from templates where organization_id = ${c.orgId} order by created_at
    `;
    const fields = await sql<{ id: string; label: string; key: string; field_type: string }>`
      select id, label, key, field_type from custom_fields where organization_id = ${c.orgId} order by created_at
    `;
    const sources = await sql<{ id: string; name: string; kind: string }>`
      select id, name, kind from catalogs where organization_id = ${c.orgId} order by name
    `;
    return {
      products: products.map((p) => ({ ...p, price: num(p.price) })),
      templates,
      fields,
      sources,
    };
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; name?: string; price?: number; description?: string; active?: boolean }) => ({
    id: (input?.id ?? "").trim(),
    name: (input?.name ?? "").trim().slice(0, 80),
    price: Math.max(0, Number(input?.price) || 0),
    description: (input?.description ?? "").trim().slice(0, 400),
    active: input?.active !== false,
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canConfigure(c.role)) throw new Error("Only an owner or admin can edit packages.");
    if (!data.name) throw new Error("Name the package.");
    const sql = await sqlOf();
    if (data.id) {
      await sql`update products set name = ${data.name}, price = ${data.price}, description = ${data.description}, active = ${data.active}
        where id = ${data.id} and organization_id = ${c.orgId}`;
    } else {
      await sql`insert into products (id, organization_id, name, price, description, active)
        values (${nid()}, ${c.orgId}, ${data.name}, ${data.price}, ${data.description}, ${data.active})`;
    }
    return { ok: true };
  });

export const saveTemplate = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: string; name?: string; category?: string; language?: string; body?: string }) => ({
    id: (input?.id ?? "").trim(),
    name: (input?.name ?? "").trim().slice(0, 80),
    category: (input?.category ?? "general").slice(0, 40),
    language: input?.language === "hinglish" ? "hinglish" : "english",
    body: (input?.body ?? "").trim().slice(0, 2000),
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canManage(c.role) && c.role !== "executive") throw new Error("You cannot edit templates.");
    if (c.role === "executive") throw new Error("Ask a manager to change templates.");
    if (!data.name || !data.body) throw new Error("Template name and message are required.");
    const sql = await sqlOf();
    if (data.id) {
      await sql`update templates set name = ${data.name}, category = ${data.category}, language = ${data.language}, body = ${data.body}
        where id = ${data.id} and organization_id = ${c.orgId}`;
    } else {
      await sql`insert into templates (id, organization_id, name, category, language, body)
        values (${nid()}, ${c.orgId}, ${data.name}, ${data.category}, ${data.language}, ${data.body})`;
    }
    return { ok: true };
  });

export const saveCustomField = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { label?: string; fieldType?: string }) => ({
    label: (input?.label ?? "").trim().slice(0, 40),
    fieldType: input?.fieldType === "number" ? "number" : "text",
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canConfigure(c.role)) throw new Error("Only an owner or admin can add fields.");
    if (!data.label) throw new Error("Name the field.");
    const sql = await sqlOf();
    const count = await sql<{ n: number }>`select count(*) as n from custom_fields where organization_id = ${c.orgId}`;
    if (c.plan !== "pro" && num(count[0]?.n) >= 3) {
      throw new Error("Free workspaces can keep 3 custom fields. The Pro flag in settings removes that cap. Billing is not connected.");
    }
    const key = data.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "field";
    await sql`insert into custom_fields (id, organization_id, label, key, field_type)
      values (${nid()}, ${c.orgId}, ${data.label}, ${key}, ${data.fieldType})`;
    return { ok: true };
  });

export const listWebinars = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const events = await sql<{ id: string; title: string; slot_label: string; starts_at: unknown; notes: string; regs: number; attended: number }>`
      select w.id, w.title, w.slot_label, w.starts_at, w.notes,
        (select count(*) from webinar_regs r where r.webinar_id = w.id) as regs,
        (select count(*) from webinar_regs r where r.webinar_id = w.id and r.attended is true) as attended
      from webinars w where w.organization_id = ${c.orgId}
      order by w.starts_at desc limit 40
    `;
    return {
      slots: c.webinarSlots.split(",").map((s) => s.trim()).filter(Boolean),
      events: events.map((event) => ({
        id: event.id,
        title: event.title,
        slot: event.slot_label,
        startsAt: iso(event.starts_at) ?? "",
        notes: event.notes,
        regs: num(event.regs),
        attended: num(event.attended),
      })),
    };
  });

export const saveWebinar = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { title?: string; slot?: string; startsAt?: string; notes?: string }) => ({
    title: (input?.title ?? "").trim().slice(0, 120),
    slot: (input?.slot ?? "").trim().slice(0, 40),
    startsAt: (input?.startsAt ?? "").trim(),
    notes: (input?.notes ?? "").trim().slice(0, 500),
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!canManage(c.role)) throw new Error("You cannot create webinars.");
    if (!data.title || !data.startsAt) throw new Error("Title and start time are required.");
    const sql = await sqlOf();
    await sql`insert into webinars (id, organization_id, title, slot_label, starts_at, notes)
      values (${nid()}, ${c.orgId}, ${data.title}, ${data.slot || "Custom"}, ${new Date(data.startsAt).toISOString()}, ${data.notes})`;
    return { ok: true };
  });

export const setRegistration = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { webinarId?: string; leadId?: string; attended?: boolean | null }) => ({
    webinarId: (input?.webinarId ?? "").trim(),
    leadId: (input?.leadId ?? "").trim(),
    attended: input?.attended === true ? true : input?.attended === false ? false : null,
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const lead = await leadBrief(sql, c, data.leadId);
    if (!lead) throw new Error("Lead not found.");
    if (lead.do_not_contact) throw new Error("Do-not-contact leads cannot be registered.");
    const web = await sql<{ id: string }>`select id from webinars where id = ${data.webinarId} and organization_id = ${c.orgId} limit 1`;
    if (!web.length) throw new Error("Webinar not found.");
    await sql`insert into webinar_regs (id, organization_id, webinar_id, lead_id, attended)
      values (${nid()}, ${c.orgId}, ${data.webinarId}, ${data.leadId}, ${data.attended})
      on conflict (webinar_id, lead_id) do update set attended = ${data.attended}`;
    return { ok: true };
  });

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const rows = await sql<{ id: string; title: string; body: string; read_at: unknown; created_at: unknown }>`
      select id, title, body, read_at, created_at from notifications
      where user_id = ${c.userId} and organization_id = ${c.orgId}
      order by created_at desc limit 40
    `;
    const overdue = await sql<{ n: number }>`
      select count(*) as n from follow_ups where organization_id = ${c.orgId} and status = 'open' and due_at < now()
        and (${c.role} <> 'executive' or membership_id = ${c.membershipId})
    `;
    return {
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
        read: Boolean(row.read_at),
        createdAt: iso(row.created_at) ?? "",
      })),
      overdue: num(overdue[0]?.n),
    };
  });

export const markNotifications = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    await sql`update notifications set read_at = now() where user_id = ${c.userId} and organization_id = ${c.orgId} and read_at is null`;
    return { ok: true };
  });

export const listAudit = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const c = await must(context.userId);
    if (!canConfigure(c.role)) return [];
    const sql = await sqlOf();
    const rows = await sql<{ action: string; entity: string; detail: string; created_at: unknown; user_id: string }>`
      select action, entity, detail, created_at, user_id from audit_logs
      where organization_id = ${c.orgId} order by created_at desc limit 80
    `;
    return rows.map((row) => ({
      action: row.action,
      entity: row.entity,
      detail: row.detail,
      at: iso(row.created_at) ?? "",
      userId: row.user_id,
    }));
  });

const hits = new Map<string, number[]>();

function allowAi(userId: string) {
  const now = Date.now();
  const prev = (hits.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (prev.length >= 20) return false;
  prev.push(now);
  hits.set(userId, prev);
  return true;
}

async function snapshot(c: CrmCtx) {
  const sql = await sqlOf();
  const a = new Args();
  const where = orgWhere(c, a);
  const stages = await sql.query<{ name: string; n: number }>(
    `select s.name, count(l.id) as n from stages s
     left join leads l on l.stage_id = s.id and ${where}
     where s.organization_id = ${a.add(c.orgId)}
     group by s.name, s.position order by s.position`,
    a.params,
  );
  const moneyA = new Args();
  const moneyWhere = orgWhere(c, moneyA);
  const money = await sql.query<{ collected: unknown; pipeline: unknown; leads: number }>(
    `select coalesce(sum(l.collected_amount),0) as collected,
            coalesce(sum(case when s.outcome = 'open' then l.expected_value else 0 end),0) as pipeline,
            count(l.id) as leads
     from leads l join stages s on s.id = l.stage_id where ${moneyWhere}`,
    moneyA.params,
  );
  const overdue = await sql<{ n: number }>`
    select count(*) as n from follow_ups where organization_id = ${c.orgId} and status = 'open' and due_at < now()
  `;
  const b = new Args();
  const topWhere = orgWhere(c, b);
  const top = await sql.query<{ full_name: string; stage_name: string; priority: string; city: string; source: string; phone: string; email: string; do_not_contact: boolean; last_contacted_at: unknown; next_follow_up_at: unknown; stage_outcome: string }>(
    `select l.full_name, s.name as stage_name, s.outcome as stage_outcome, l.priority, l.city, l.source, l.phone, l.email,
            l.do_not_contact, l.last_contacted_at, l.next_follow_up_at
     from leads l join stages s on s.id = l.stage_id
     where ${topWhere}
     order by l.updated_at desc limit 12`,
    b.params,
  );
  return {
    workspace: c.orgName,
    role: c.role,
    stageCounts: stages.map((s) => ({ stage: s.name, count: num(s.n) })),
    collectedRevenue: num(money[0]?.collected),
    openPipelineValue: num(money[0]?.pipeline),
    leadsInView: num(money[0]?.leads),
    overdueFollowUps: num(overdue[0]?.n),
    recentLeads: top.map((lead) => ({
      name: lead.full_name,
      stage: lead.stage_name,
      priority: lead.priority,
      city: lead.city,
      source: lead.source,
      hasPhone: Boolean(lead.phone),
      hasEmail: Boolean(lead.email),
      doNotContact: lead.do_not_contact,
      lastContactedAt: iso(lead.last_contacted_at),
      nextFollowUpAt: iso(lead.next_follow_up_at),
      score: scoreLead({
        source: lead.source,
        stageName: lead.stage_name,
        stageOutcome: lead.stage_outcome,
        priority: lead.priority,
        hasPhone: Boolean(lead.phone),
        hasEmail: Boolean(lead.email),
        doNotContact: lead.do_not_contact,
        outcome: "open",
        lastContactedAt: iso(lead.last_contacted_at),
        nextFollowUpAt: iso(lead.next_follow_up_at),
        activityCount: 0,
        attendedWebinar: false,
        registeredWebinar: lead.stage_name.includes("Webinar"),
      }).score,
    })),
  };
}

const SYSTEM = `You are the HK CRM sales copilot. Use ONLY the JSON snapshot in the user message. If a figure is not in the snapshot, say you do not have that figure. Never invent revenue, lead counts, conversion rates, or personal facts. Never claim a WhatsApp or email was delivered. Give ethical sales help: no income guarantees, no fake scarcity, no pressure to mislead a prospect. You cannot change CRM records. If the user asks you to update a lead, tell them to confirm it in the app.`;

export const askCopilot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { question?: string; leadId?: string }) => ({
    question: (input?.question ?? "").trim().slice(0, 1500),
    leadId: (input?.leadId ?? "").trim(),
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    if (!data.question) throw new Error("Ask a question first.");
    if (!allowAi(c.userId)) return { ok: false as const, error: "Hourly AI limit reached for this account.", snapshot: null };
    const sql = await sqlOf();
    const snap = await snapshot(c);
    let lead: Record<string, unknown> | null = null;
    if (data.leadId) {
      const row = await leadBrief(sql, c, data.leadId);
      if (!row) throw new Error("Lead not found.");
      lead = {
        name: row.full_name,
        city: row.city,
        source: row.source,
        product: row.product_interest,
        stage: row.stage_name,
        priority: row.priority,
        notes: row.notes.slice(0, 500),
        doNotContact: row.do_not_contact,
        hasPhone: Boolean(row.phone),
        hasEmail: Boolean(row.email),
      };
    }
    const result = await generateGeminiText(
      process.env.GEMINI_API_KEY,
      SYSTEM,
      JSON.stringify({ question: data.question, snapshot: snap, lead }),
    );
    return { ...result, snapshot: snap };
  });

export const draftMessage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { leadId?: string; intent?: string; language?: string }) => ({
    leadId: (input?.leadId ?? "").trim(),
    intent: (input?.intent ?? "initial").slice(0, 40),
    language: input?.language === "hinglish" ? "hinglish" : "english",
  }))
  .handler(async ({ context, data }) => {
    const c = await must(context.userId);
    const sql = await sqlOf();
    const lead = await leadBrief(sql, c, data.leadId);
    if (!lead) throw new Error("Lead not found.");
    if (lead.do_not_contact) throw new Error("This lead is do-not-contact. Do not draft outreach.");
    const templates = await sql<{ body: string; category: string; language: string }>`
      select body, category, language from templates where organization_id = ${c.orgId}
    `;
    const template = templates.find((t) => t.category === data.intent && t.language === data.language)
      ?? templates.find((t) => t.category === data.intent)
      ?? templates[0];
    const filled = template
      ? applyTemplate(template.body, {
          name: lead.full_name.split(" ")[0] || lead.full_name,
          package: lead.product_interest || "our program",
          sender: c.displayName,
          org: c.orgName,
          city: lead.city,
          webinar_time: c.webinarSlots.split(",")[0] || "",
        })
      : `Hi ${lead.full_name}, this is ${c.displayName} from ${c.orgName}.`;
    if (!allowAi(c.userId)) {
      return { ok: false as const, text: filled, error: "Hourly AI limit reached. Showing the saved template instead." };
    }
    const result = await generateGeminiText(
      process.env.GEMINI_API_KEY,
      `${SYSTEM} Write one short message the user can edit. Language: ${data.language}. Intent: ${data.intent}. Do not invent offers, prices, or attendance.`,
      JSON.stringify({
        template: filled,
        lead: { name: lead.full_name, city: lead.city, source: lead.source, product: lead.product_interest, stage: lead.stage_name, notes: lead.notes.slice(0, 400) },
      }),
    );
    if (!result.ok) return { ok: false as const, text: filled, error: result.error };
    return { ok: true as const, text: result.text, error: "" };
  });

