export type Role = "owner" | "admin" | "manager" | "executive";

export type Stage = {
  id: string;
  name: string;
  position: number;
  tone: string;
  outcome: string;
};

export type Member = {
  id: string;
  userId: string | null;
  email: string;
  displayName: string;
  role: string;
  active: boolean;
};

export type Workspace = {
  ready: true;
  org: {
    id: string;
    name: string;
    plan: string;
    industry: string;
    timezone: string;
    webinarSlots: string[];
    ownerUserId: string;
  };
  me: Member;
  displayName: string;
  email: string;
  theme: string;
  organizations: { id: string; name: string; role: string }[];
  stages: Stage[];
  badges: { followups: number; tasks: number; notifications: number };
};

export type WorkspaceResponse = { ready: false } | Workspace;

export type LeadCard = {
  id: string;
  fullName: string;
  city: string;
  priority: string;
  phone: string;
  email: string;
  source: string;
  stageId: string;
  assignedName: string;
  score: number;
  nextFollowUpAt: string | null;
  doNotContact: boolean;
};

export type LeadRow = LeadCard & {
  whatsapp: string;
  state: string;
  country: string;
  education: string;
  profession: string;
  age: number | null;
  campaign: string;
  productInterest: string;
  outcome: string;
  stageName: string;
  notes: string;
  expectedValue: number;
  collectedAmount: number;
  lastContactedAt: string | null;
  createdAt: string;
  updatedAt: string;
  convertedAt: string | null;
  assignedMembershipId: string | null;
};

export type DashboardData = {
  range: string;
  kpis: { key: string; label: string; value: number; delta: number | null; series: number[] }[];
  pipeline: { stageId: string; name: string; tone: string; count: number; leads: LeadCard[] }[];
  chart: { day: string; label: string; leads: number; conversions: number }[];
  sources: { name: string; count: number; pct: number }[];
  team: { id: string; name: string; rate: number; converted: number; total: number }[];
  followups: {
    id: string;
    dueAt: string;
    label: string;
    priority: string;
    kind: string;
    leadName: string;
  }[];
  totals: { collected: number; pipelineValue: number; conversionRate: number; overdue: number };
};

export type ImportRow = {
  rowNumber: number;
  name: string;
  phone: string;
  whatsapp: string;
  email: string;
  city: string;
  state: string;
  country: string;
  education: string;
  profession: string;
  age: string;
  source: string;
  campaign: string;
  product: string;
  priority: string;
  notes: string;
  force: boolean;
};

export type ImportIssue = {
  rowNumber: number;
  level: "error" | "warning";
  code: string;
  message: string;
};

export type Activity = {
  id: string;
  kind: string;
  body: string;
  createdAt: string;
  actor: string;
};

export type FollowUp = {
  id: string;
  leadId: string | null;
  leadName: string;
  kind: string;
  dueAt: string;
  notes: string;
  status: string;
  priority: string;
  membershipId: string | null;
  assignee: string;
};
