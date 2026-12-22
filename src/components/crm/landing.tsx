import { Link } from "@tanstack/react-router";
import { ArrowRight, Filter, ShieldCheck, Sparkles, Upload, Users } from "lucide-react";
import { SignedIn, SignedOut } from "@/lib/auth/gates";
import { BrandMark, SoftTech } from "./bits";

const STEPS = [
  "Upload",
  "Clean",
  "Organize",
  "Assign",
  "Contact",
  "Interest",
  "Webinar",
  "Follow-up",
  "Payment",
  "Converted",
];

export function Landing() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <BrandMark />
        <nav className="hidden items-center gap-6 text-sm font-medium text-muted md:flex">
          <a href="#funnel">Funnel</a>
          <a href="#copilot">Copilot</a>
          <a href="#teams">Teams</a>
        </nav>
        <div className="flex items-center gap-2">
          <SignedOut>
            <Link to="/login" className="hidden h-11 items-center px-3 text-sm font-semibold sm:inline-flex">Sign in</Link>
            <Link to="/login" className="inline-flex h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">
              Get started
            </Link>
          </SignedOut>
          <SignedIn>
            <Link to="/app" className="inline-flex h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">
              Open workspace
            </Link>
          </SignedIn>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        <section className="grid items-center gap-10 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-16">
          <div>
            <p className="text-sm font-semibold tracking-wide text-primary">Lead management for sales teams</p>
            <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
              Turn a spreadsheet of leads into a follow-up you actually finish.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-muted">
              HK CRM is a sales operating system. Import the list, map the columns, work a pipeline, and let the copilot draft the next message from the record — not from a guess.
            </p>
            <p className="mt-3 text-sm font-medium">Manage Leads. Build Relationships. Maximize Conversions.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <SignedOut>
                <Link to="/login" className="inline-flex h-12 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-sidebar-fg">
                  Create free workspace <ArrowRight className="size-4" />
                </Link>
                <Link to="/login" className="inline-flex h-12 items-center rounded-full border border-line bg-card px-5 text-sm font-semibold">
                  Sign in
                </Link>
              </SignedOut>
              <SignedIn>
                <Link to="/app" className="inline-flex h-12 items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-sidebar-fg">
                  Continue in the workspace <ArrowRight className="size-4" />
                </Link>
              </SignedIn>
            </div>
          </div>
          <div className="rounded-3xl border border-line bg-card p-4 shadow-card">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Today’s queue</p>
              <span className="rounded-full bg-good-soft px-2 py-1 text-xs font-semibold text-good">Live records</span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                ["New", "Unworked"],
                ["Interested", "In conversation"],
                ["Pending", "Waiting on payment"],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl bg-canvas p-3">
                  <p className="text-xs text-muted">{title}</p>
                  <p className="mt-2 text-sm font-semibold">{body}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {["Call the interested leads first", "Webinar reminder is a template, not a blast", "Conversion is logged only when you collect it"].map((line) => (
                <div key={line} className="flex items-center gap-3 rounded-xl border border-line px-3 py-3 text-sm">
                  <span className="size-2 rounded-full bg-primary" />
                  {line}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="funnel" className="rounded-3xl bg-navy px-5 py-8 text-sidebar-fg">
          <h2 className="text-2xl font-bold">The funnel is the product</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-sidebar-muted">
            Upload, clean, assign, contact, track interest, optionally register a webinar, follow up, then record payment. Lost outcomes stay separate so they do not inflate conversions.
          </p>
          <ol className="mt-6 flex gap-2 overflow-x-auto pb-2">
            {STEPS.map((step, index) => (
              <li key={step} className="min-w-28 rounded-2xl bg-white/5 px-3 py-3">
                <span className="text-xs text-sidebar-muted">{String(index + 1).padStart(2, "0")}</span>
                <p className="mt-1 text-sm font-semibold">{step}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            [Upload, "Import with a review step", "CSV and Excel map to CRM fields. Invalid rows and duplicates stay visible. Nothing is dropped quietly."],
            [Filter, "A pipeline you can change", "Drag a lead, keep the history, and rename stages for your business. Webinars are optional."],
            [Users, "Roles that stay in their lane", "Owners, admins, managers and executives. An executive only opens the leads assigned to them."],
          ].map(([Icon, title, body]) => (
            <article key={String(title)} className="rounded-3xl border border-line bg-card p-5 shadow-card">
              <Icon className="size-5 text-primary" />
              <h3 className="mt-3 text-lg font-bold">{String(title)}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{String(body)}</p>
            </article>
          ))}
        </section>

        <section id="copilot" className="mt-8 grid gap-6 rounded-3xl border border-line bg-card p-6 shadow-card lg:grid-cols-2">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="size-4" /> AI Sales Copilot</p>
            <h2 className="mt-2 text-2xl font-bold">Advice from the book you already have.</h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              Scores explain themselves from fields on the lead. The copilot answers from those counts. It will not invent revenue, send WhatsApp messages, or move a stage unless you do.
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>Which leads should I call first?</li>
              <li>Draft a Hinglish follow-up I can edit.</li>
              <li>What does the funnel say about this source?</li>
            </ul>
          </div>
          <div className="copilot-banner rounded-3xl p-5">
            <p className="text-sm font-semibold">Honest limits</p>
            <p className="mt-2 text-sm leading-6 text-white/85">
              Click-to-WhatsApp opens a chat. It does not report delivered or read. Do-not-contact leads stay blocked. If the model is unavailable, you still see the numbers from the database.
            </p>
          </div>
        </section>

        <section id="teams" className="mt-8 grid gap-4 md:grid-cols-2">
          <article className="rounded-3xl border border-line bg-card p-6">
            <ShieldCheck className="size-5 text-primary" />
            <h2 className="mt-3 text-xl font-bold">One workspace, one book</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Every lead, note and webinar belongs to an organization. Another customer’s workspace is not in your queries. Invites attach when that person signs in with the same email.
            </p>
          </article>
          <article className="rounded-3xl border border-line bg-card p-6">
            <h2 className="text-xl font-bold">Built for webinar teams, not locked to one</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Default slots are 2:00 PM and 8:00 PM. Rename packages, sources and stages. If you do not run webinars, leave that module empty.
            </p>
            <Link to="/login" className="inline-flex h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">Create free workspace</Link>
          </article>
        </section>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6">
          <img src="/brand/hk-softtech.png" alt="HK SoftTech" className="h-12 w-auto" />
          <SoftTech />
        </div>
      </footer>
    </div>
  );
}
