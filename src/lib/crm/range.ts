export type Bounds = { start: string | null; end: string | null; prevStart: string | null };

function tzOffsetMs(timeZone: string, date: Date): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const map: Record<string, string> = {};
  for (const p of dtf.formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const asUTC = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour) % 24,
    Number(map.minute),
    Number(map.second),
  );
  return asUTC - date.getTime();
}

function zonedStart(timeZone: string, year: number, month: number, day: number): Date {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  const offset = tzOffsetMs(timeZone, utcGuess);
  return new Date(utcGuess.getTime() - offset);
}

function zonedParts(timeZone: string, date: Date) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const map: Record<string, string> = {};
  for (const p of dtf.formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return { y: Number(map.year), m: Number(map.month), d: Number(map.day) };
}

export function rangeBounds(
  range: string,
  timeZone: string,
  from?: string,
  to?: string,
  now = new Date(),
): Bounds {
  if (range === "all") return { start: null, end: null, prevStart: null };
  const parts = zonedParts(timeZone, now);
  const today = zonedStart(timeZone, parts.y, parts.m, parts.d);
  const addDays = (base: Date, days: number) => new Date(base.getTime() + days * 86_400_000);

  if (range === "custom" && from && to) {
    const a = new Date(`${from}T00:00:00`);
    const b = new Date(`${to}T00:00:00`);
    if (!Number.isNaN(a.getTime()) && !Number.isNaN(b.getTime())) {
      const start = a < b ? a : b;
      const end = addDays(a < b ? b : a, 1);
      const span = end.getTime() - start.getTime();
      return {
        start: start.toISOString(),
        end: end.toISOString(),
        prevStart: new Date(start.getTime() - span).toISOString(),
      };
    }
  }

  let start = today;
  let end = addDays(today, 1);
  if (range === "7d") start = addDays(today, -6);
  else if (range === "30d") start = addDays(today, -29);
  else if (range === "month") start = zonedStart(timeZone, parts.y, parts.m, 1);
  else if (range === "last_month") {
    const prev = parts.m === 1 ? { y: parts.y - 1, m: 12 } : { y: parts.y, m: parts.m - 1 };
    start = zonedStart(timeZone, prev.y, prev.m, 1);
    end = zonedStart(timeZone, parts.y, parts.m, 1);
  }
  const span = end.getTime() - start.getTime();
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    prevStart: new Date(start.getTime() - span).toISOString(),
  };
}

export function dayKey(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export function listDays(startIso: string | null, endIso: string | null, timeZone: string): string[] {
  const end = endIso ? new Date(endIso) : new Date();
  const start = startIso ? new Date(startIso) : new Date(end.getTime() - 29 * 86_400_000);
  const days: string[] = [];
  for (let t = start.getTime(); t < end.getTime() && days.length < 62; t += 86_400_000) {
    days.push(dayKey(new Date(t).toISOString(), timeZone));
  }
  if (days.length === 0) days.push(dayKey(new Date().toISOString(), timeZone));
  return days;
}
