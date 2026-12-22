export const STAGE_PRESETS = [
  { name: "New Lead", tone: "slate", outcome: "open" },
  { name: "Contact Attempted", tone: "sky", outcome: "open" },
  { name: "Connected", tone: "blue", outcome: "open" },
  { name: "Interested", tone: "violet", outcome: "open" },
  { name: "Webinar Registered", tone: "teal", outcome: "open" },
  { name: "Webinar Attended", tone: "emerald", outcome: "open" },
  { name: "Follow-up", tone: "amber", outcome: "open" },
  { name: "Payment Pending", tone: "orange", outcome: "open" },
  { name: "Converted", tone: "green", outcome: "won" },
  { name: "Not Interested", tone: "rose", outcome: "lost" },
  { name: "Invalid Lead", tone: "stone", outcome: "lost" },
  { name: "Unreachable", tone: "stone", outcome: "lost" },
  { name: "Do Not Contact", tone: "red", outcome: "lost" },
] as const;

export const RANGES = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "all", label: "All time" },
] as const;

export type RangeId = (typeof RANGES)[number]["id"];

export const ROLE_LABEL: Record<string, string> = {
  owner: "Organization Owner",
  admin: "Admin",
  manager: "Manager",
  executive: "Sales Executive",
};

export const PRIORITIES = ["high", "medium", "low"] as const;

export const FOLLOW_KINDS = [
  { id: "phone", label: "Phone Call" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "webinar", label: "Webinar Invitation" },
  { id: "presentation", label: "Presentation" },
  { id: "general", label: "General Follow-up" },
] as const;

export const IMPORT_FIELDS = [
  { id: "name", label: "Full name" },
  { id: "phone", label: "Phone" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "email", label: "Email" },
  { id: "city", label: "City" },
  { id: "state", label: "State" },
  { id: "country", label: "Country" },
  { id: "education", label: "Education" },
  { id: "profession", label: "Profession" },
  { id: "age", label: "Age" },
  { id: "source", label: "Lead source" },
  { id: "campaign", label: "Campaign" },
  { id: "product", label: "Product / package" },
  { id: "priority", label: "Priority" },
  { id: "notes", label: "Notes" },
  { id: "ignore", label: "Do not import" },
] as const;

export function suggestField(header: string): string {
  const h = header.trim().toLowerCase().replace(/[_./]+/g, " ");
  const rules: [RegExp, string][] = [
    [/whats\s?app|wa number/, "whatsapp"],
    [/e-?mail/, "email"],
    [/mobile|phone|contact number|cell/, "phone"],
    [/full name|^name$|lead name|customer name/, "name"],
    [/city|location|town/, "city"],
    [/state|province/, "state"],
    [/country/, "country"],
    [/educat|qualif|degree/, "education"],
    [/profession|occupation|job/, "profession"],
    [/^age$|years old/, "age"],
    [/source|channel/, "source"],
    [/campaign|utm/, "campaign"],
    [/product|package|course|plan interest/, "product"],
    [/priority|heat/, "priority"],
    [/note|comment|remark/, "notes"],
  ];
  for (const [re, field] of rules) if (re.test(h)) return field;
  return "ignore";
}
