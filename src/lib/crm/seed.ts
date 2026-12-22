import type { Sql } from "@/lib/db";
import { nid } from "./ctx";
import { normalizePhone } from "./phone";
import type { Stage } from "./types";

const FIRST = [
  "Amit", "Neha", "Vikram", "Pooja", "Priya", "Rohit", "Sahil", "Sneha", "Anjali",
  "Arjun", "Rakesh", "Simran", "Karan", "Meera", "Dev", "Isha", "Nikhil", "Tara",
  "Rahul", "Ayesha", "Manish", "Kavya", "Aditya", "Nisha",
];
const LAST = [
  "Kumar", "Gupta", "Singh", "Sharma", "Patel", "Khan", "Mehta", "Verma", "Das",
  "Yadav", "Kaur", "Joshi", "Nair", "Iyer", "Reddy", "Chopra",
];
const CITIES: [string, string][] = [
  ["Delhi", "Delhi"],
  ["Mumbai", "Maharashtra"],
  ["Jaipur", "Rajasthan"],
  ["Pune", "Maharashtra"],
  ["Ahmedabad", "Gujarat"],
  ["Bangalore", "Karnataka"],
  ["Kolkata", "West Bengal"],
  ["Lucknow", "Uttar Pradesh"],
  ["Hyderabad", "Telangana"],
  ["Chennai", "Tamil Nadu"],
  ["Indore", "Madhya Pradesh"],
  ["Surat", "Gujarat"],
];
const SOURCES = ["Website", "Social Media", "Referral", "Others"] as const;

function pickSource(n: number): string {
  const r = n % 100;
  if (r < 35) return "Website";
  if (r < 63) return "Social Media";
  if (r < 85) return "Referral";
  return "Others";
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function seedSample(
  sql: Sql,
  args: { orgId: string; userId: string; ownerMembershipId: string; stages: Stage[] },
) {
  const { orgId, userId, ownerMembershipId, stages } = args;
  const seats = [
    { name: "Priya Singh", email: "priya.singh@example.com" },
    { name: "Amit Kumar", email: "amit.kumar@example.com" },
    { name: "Sneha Patel", email: "sneha.patel@example.com" },
  ];
  const memberIds = [ownerMembershipId];
  for (const seat of seats) {
    const id = nid();
    memberIds.push(id);
    await sql`insert into memberships (id, organization_id, user_id, email, display_name, role)
      values (${id}, ${orgId}, ${null}, ${seat.email}, ${seat.name}, 'executive')`;
  }

  const products = [
    ["Starter Workshop", 4999, "A live working session for new enquiries."],
    ["Guided Program", 14999, "A structured program with scheduled follow-ups."],
    ["Private Mentorship", 29999, "A smaller cohort with direct access."],
  ];
  for (const [name, price, description] of products) {
    await sql`insert into products (id, organization_id, name, price, description)
      values (${nid()}, ${orgId}, ${name}, ${price}, ${description})`;
  }

  const byName = Object.fromEntries(stages.map((s) => [s.name, s]));
  const quotas: [string, number][] = [
    ["New Lead", 42],
    ["Contact Attempted", 18],
    ["Connected", 36],
    ["Interested", 32],
    ["Webinar Registered", 22],
    ["Webinar Attended", 16],
    ["Follow-up", 24],
    ["Payment Pending", 12],
    ["Converted", 28],
    ["Not Interested", 6],
    ["Invalid Lead", 2],
    ["Unreachable", 2],
  ];
  const rand = mulberry32(20260515);
  const now = Date.now();
  const showcase = [
    ["Amit Kumar", "Delhi", "Delhi", "high", "New Lead", 0],
    ["Priya Sharma", "Mumbai", "Maharashtra", "medium", "New Lead", 1],
    ["Rohit Verma", "Bangalore", "Karnataka", "low", "New Lead", 2],
    ["Neha Gupta", "Delhi", "Delhi", "high", "Connected", 0],
    ["Sahil Khan", "Pune", "Maharashtra", "medium", "Connected", 1],
    ["Sneha Iyer", "Ahmedabad", "Gujarat", "medium", "Connected", 2],
    ["Vikram Singh", "Jaipur", "Rajasthan", "high", "Interested", 0],
    ["Anjali Mehta", "Delhi", "Delhi", "medium", "Interested", 1],
    ["Rakesh Yadav", "Lucknow", "Uttar Pradesh", "medium", "Interested", 3],
    ["Pooja Sharma", "Mumbai", "Maharashtra", "high", "Webinar Registered", 0],
    ["Arjun Das", "Kolkata", "West Bengal", "medium", "Webinar Registered", 2],
    ["Simran Kaur", "Delhi", "Delhi", "low", "Webinar Registered", 3],
  ] as const;

  type Row = {
    id: string;
    name: string;
    phone: string;
    email: string;
    city: string;
    state: string;
    priority: string;
    stageId: string;
    outcome: string;
    assignee: string;
    source: string;
    product: string;
    expected: number;
    collected: number;
    created: string;
    contacted: string | null;
    converted: string | null;
    next: string | null;
    dnc: boolean;
  };

  const rows: Row[] = [];
  let serial = 0;
  const push = (
    name: string,
    city: string,
    state: string,
    priority: string,
    stageName: string,
    assigneeIndex: number,
    pinned = false,
  ) => {
    const stage = byName[stageName];
    if (!stage) return;
    const i = rows.length;
    const createdDaysAgo = pinned ? 2 + (i % 6) : rand() < 0.62 ? rand() * 29 : 30 + rand() * 30;
    const created = new Date(now - createdDaysAgo * 86_400_000 - rand() * 86_400_000);
    const pastNew = stage.position > 0 && stage.outcome !== "lost";
    const contacted = pastNew || stage.outcome === "won"
      ? new Date(created.getTime() + (1 + rand() * 5) * 86_400_000).toISOString()
      : null;
    const prices = [4999, 14999, 29999];
    const price = prices[i % 3];
    const won = stage.outcome === "won";
    const phone = `98${String(10000000 + i * 97).slice(0, 8)}`;
    rows.push({
      id: nid(),
      name,
      phone,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}${i}@mail.test`,
      city,
      state,
      priority,
      stageId: stage.id,
      outcome: stage.outcome === "lost"
        ? stageName === "Do Not Contact"
          ? "dnc"
          : stageName === "Invalid Lead"
            ? "invalid"
            : stageName === "Unreachable"
              ? "unreachable"
              : "not_interested"
        : "open",
      assignee: memberIds[assigneeIndex % memberIds.length],
      source: pickSource(pinned ? i * 13 : Math.floor(rand() * 100)),
      product: ["Starter Workshop", "Guided Program", "Private Mentorship"][i % 3],
      expected: price,
      collected: won ? price : 0,
      created: created.toISOString(),
      contacted,
      converted: won ? new Date(Math.min(now - 36_000_000, created.getTime() + 10 * 86_400_000)).toISOString() : null,
      next: stage.outcome === "open" && i % 4 === 0
        ? new Date(now + ((i % 5) - 1) * 86_400_000).toISOString()
        : null,
      dnc: stageName === "Do Not Contact",
    });
    serial += 1;
  };

  for (const item of showcase) {
    push(item[0], item[1], item[2], item[3], item[4], item[5], true);
  }
  for (const [stageName, count] of quotas) {
    const already = rows.filter((r) => byName[stageName] && r.stageId === byName[stageName].id).length;
    for (let n = already; n < count; n += 1) {
      const city = CITIES[Math.floor(rand() * CITIES.length)];
      const name = `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`;
      const pri = rand() > 0.72 ? "high" : rand() > 0.35 ? "medium" : "low";
      const assignee = stageName === "Converted"
        ? rand() < 0.46 ? 0 : rand() < 0.55 ? 1 : rand() < 0.7 ? 2 : 3
        : Math.floor(rand() * memberIds.length);
      push(name, city[0], city[1], pri, stageName, assignee);
    }
  }
  void serial;
  void SOURCES;

  const width = 31;
  for (let i = 0; i < rows.length; i += 40) {
    const part = rows.slice(i, i + 40);
    const params: unknown[] = [];
    const groups = part.map((r) => {
      const vals = [
        r.id, orgId, r.name, r.phone, normalizePhone(r.phone), r.phone, r.email, r.email.toLowerCase(),
        r.city, r.state, "India", "", "", null, r.source, "Spring Intake", r.product, r.priority,
        r.stageId, r.outcome, r.assignee, "", r.expected, r.collected, r.dnc,
        r.contacted, r.next, r.converted, userId, r.created, r.created,
      ];
      const base = params.length;
      params.push(...vals);
      const placeholders = vals.map((_, k) => `$${base + k + 1}`);
      return `(${placeholders.join(",")})`;
    });
    await sql.query(
      `insert into leads (
        id, organization_id, full_name, phone, phone_norm, whatsapp, email, email_norm,
        city, state, country, education, profession, age, source, campaign, product_interest, priority,
        stage_id, outcome, assigned_membership_id, notes, expected_value, collected_amount, do_not_contact,
        last_contacted_at, next_follow_up_at, converted_at, created_by, created_at, updated_at
      ) values ${groups.join(",")}`,
      params,
    );
  }
  void width;

  const connected = rows.filter((r) => r.stageId === byName.Connected?.id);
  const interested = rows.filter((r) => r.stageId === byName.Interested?.id);
  const registered = rows.filter((r) => r.stageId === byName["Webinar Registered"]?.id);
  const followLeads = [connected[0], interested[0], registered[0], rows.find((r) => r.name === "Rohit Verma")].filter(
    (r): r is Row => Boolean(r),
  );
  const kinds = ["phone", "whatsapp", "webinar", "general"];
  const notes = [
    "Call with Neha Gupta",
    "WhatsApp follow-up",
    "Webinar reminder",
    "Follow-up: Rohit Verma",
  ];
  const offsets = [11, 14, 17, 34];
  for (let i = 0; i < followLeads.length; i += 1) {
    const lead = followLeads[i];
    const due = new Date();
    due.setHours(offsets[i] >= 24 ? 10 : offsets[i], 0, 0, 0);
    if (offsets[i] >= 24) due.setDate(due.getDate() + 1);
    await sql`insert into follow_ups (id, organization_id, lead_id, membership_id, kind, due_at, notes, status)
      values (${nid()}, ${orgId}, ${lead.id}, ${ownerMembershipId}, ${kinds[i]}, ${due.toISOString()}, ${notes[i]}, 'open')`;
    await sql`update leads set next_follow_up_at = ${due.toISOString()} where id = ${lead.id}`;
  }

  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(14, 0, 0, 0);
  const evening = new Date(start);
  evening.setHours(20, 0, 0, 0);
  const w1 = nid();
  const w2 = nid();
  await sql`insert into webinars (id, organization_id, title, slot_label, starts_at, notes)
    values (${w1}, ${orgId}, ${"Working session"}, ${"2:00 PM"}, ${start.toISOString()}, ${"Optional webinar slot"})`;
  await sql`insert into webinars (id, organization_id, title, slot_label, starts_at, notes)
    values (${w2}, ${orgId}, ${"Evening session"}, ${"8:00 PM"}, ${evening.toISOString()}, ${"Optional webinar slot"})`;
  for (const lead of registered.slice(0, 8)) {
    await sql`insert into webinar_regs (id, organization_id, webinar_id, lead_id, attended)
      values (${nid()}, ${orgId}, ${w1}, ${lead.id}, ${null})`;
  }
  const attended = rows.filter((r) => r.stageId === byName["Webinar Attended"]?.id).slice(0, 6);
  for (const lead of attended) {
    await sql`insert into webinar_regs (id, organization_id, webinar_id, lead_id, attended)
      values (${nid()}, ${orgId}, ${w2}, ${lead.id}, ${true})`;
  }

  await sql`insert into tasks (id, organization_id, lead_id, membership_id, title, notes, due_at, status)
    values (${nid()}, ${orgId}, ${interested[0]?.id ?? null}, ${ownerMembershipId}, ${"Prepare pricing sheet"}, ${"Use the package prices already saved. Do not quote a number that is not on the product list."}, ${new Date().toISOString()}, 'open')`;
  await sql`insert into tasks (id, organization_id, title, notes, due_at, status, membership_id)
    values (${nid()}, ${orgId}, ${"Review unassigned new leads"}, ${"Balance the queue before adding more."}, ${new Date().toISOString()}, 'open', ${ownerMembershipId})`;

  await sql`insert into notifications (id, organization_id, user_id, title, body)
    values (${nid()}, ${orgId}, ${userId}, ${"Sample workspace is ready"}, ${"Leads, follow-ups and a webinar were added so you can explore the funnel. Delete anything you do not need."})`;
}
