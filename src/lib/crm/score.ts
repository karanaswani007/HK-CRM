export type ScoreInput = {
  source: string;
  stageName: string;
  stageOutcome: string;
  priority: string;
  hasPhone: boolean;
  hasEmail: boolean;
  doNotContact: boolean;
  outcome: string;
  lastContactedAt: string | null;
  nextFollowUpAt: string | null;
  activityCount: number;
  attendedWebinar: boolean;
  registeredWebinar: boolean;
};

export type LeadScore = {
  score: number;
  band: "High" | "Medium" | "Low";
  reasons: string[];
  next: string;
};

export function scoreLead(input: ScoreInput, now = Date.now()): LeadScore {
  if (input.doNotContact || input.outcome === "dnc" || input.stageName === "Do Not Contact") {
    return {
      score: 0,
      band: "Low",
      reasons: ["Marked do-not-contact. Outreach is blocked."],
      next: "Do not message this lead. Honor the opt-out.",
    };
  }
  if (input.outcome === "invalid" || input.stageName === "Invalid Lead") {
    return {
      score: 5,
      band: "Low",
      reasons: ["Marked invalid. There is no reliable way to reach them."],
      next: "Confirm the record, then archive it instead of calling again.",
    };
  }

  let score = 8;
  const reasons: string[] = [];

  if (input.hasPhone) {
    score += 10;
    reasons.push("A phone number is on file.");
  } else {
    reasons.push("No phone number — harder to reach.");
  }
  if (input.hasEmail) score += 6;

  const source = input.source.toLowerCase();
  if (source.includes("referr")) {
    score += 18;
    reasons.push("Referral source historically deserves an earlier call.");
  } else if (source.includes("webinar")) {
    score += 14;
    reasons.push("Came in through a webinar source.");
  } else if (source.includes("website")) {
    score += 12;
    reasons.push("Website lead with a self-serve origin.");
  } else if (source.includes("social")) {
    score += 8;
    reasons.push("Social lead — interest is real but colder than a referral.");
  } else if (source) {
    score += 6;
  }

  const stageBoost: Record<string, number> = {
    "New Lead": 4,
    "Contact Attempted": 8,
    Connected: 14,
    Interested: 20,
    "Webinar Registered": 22,
    "Webinar Attended": 26,
    "Follow-up": 16,
    "Payment Pending": 24,
    Converted: 6,
    "Not Interested": 2,
    Unreachable: 3,
  };
  score += stageBoost[input.stageName] ?? 6;
  if (input.stageName === "Payment Pending") {
    reasons.push("Payment is pending — this is a close-ready conversation.");
  } else if (input.stageName === "Interested" || input.stageName === "Webinar Attended") {
    reasons.push(`Currently ${input.stageName.toLowerCase()}.`);
  } else if (input.stageName === "Not Interested") {
    reasons.push("They already said they are not interested.");
  }

  if (input.registeredWebinar) {
    score += 6;
    reasons.push("Registered for a webinar.");
  }
  if (input.attendedWebinar) {
    score += 10;
    reasons.push("Attended a webinar.");
  }
  if (input.activityCount > 0) {
    score += Math.min(8, input.activityCount * 2);
    reasons.push(
      input.activityCount === 1
        ? "One logged interaction."
        : `${input.activityCount} logged interactions.`,
    );
  }

  if (input.lastContactedAt) {
    const days = (now - new Date(input.lastContactedAt).getTime()) / 86_400_000;
    if (days <= 3) {
      score += 8;
      reasons.push("Contacted within the last 3 days.");
    } else if (days <= 7) {
      score += 4;
    } else if (days > 14 && input.stageOutcome === "open") {
      score += 6;
      reasons.push("Open lead with no contact for over two weeks.");
    }
  } else if (input.stageName !== "New Lead") {
    reasons.push("No contact timestamp is recorded.");
  }

  if (input.nextFollowUpAt) {
    const due = new Date(input.nextFollowUpAt).getTime();
    if (due < now) {
      score += 8;
      reasons.push("A follow-up is overdue.");
    } else {
      score += 4;
    }
  }

  if (input.priority === "high") score += 6;
  if (input.stageOutcome === "won") {
    reasons.push("Already converted. Score reflects after-sales care, not new pursuit.");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const band: LeadScore["band"] = score >= 75 ? "High" : score >= 45 ? "Medium" : "Low";

  let next = "Log a first call and set the next follow-up before you leave the record.";
  if (input.stageName === "Payment Pending") {
    next = "Confirm the pending payment and send a factual reminder. Do not invent a discount.";
  } else if (input.stageName === "Webinar Registered") {
    next = "Send the session time and ask if they can attend. Log it only after you actually send it.";
  } else if (input.stageName === "Webinar Attended" || input.stageName === "Interested") {
    next = "Follow up on what they asked about. Recap the offer in their words, not a scripted promise.";
  } else if (input.stageName === "Not Interested") {
    next = "Stop active pursuit unless they ask to reopen the conversation.";
  } else if (!input.lastContactedAt) {
    next = "Make a first contact. Introduce yourself, the offer, and one clear next step.";
  } else if (input.nextFollowUpAt && new Date(input.nextFollowUpAt).getTime() < now) {
    next = "Complete the overdue follow-up, then schedule the next one only if it is still relevant.";
  }

  if (reasons.length === 0) reasons.push("Limited profile data — score stays conservative.");
  return { score, band, reasons, next };
}
