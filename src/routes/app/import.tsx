import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { commitImport, listImports } from "@/lib/crm/api-actions";
import { IMPORT_FIELDS } from "@/lib/crm/constants";
import { initialMapping, parseSpreadsheet, toImportRows } from "@/lib/crm/parse-file";
import { isValidEmail, isValidPhone } from "@/lib/crm/phone";
import { when } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import type { ImportRow } from "@/lib/crm/types";
import { Button, Card, controlClass, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/import")({ component: ImportPage });

const SAMPLE = "Full name,Phone,Email,City,Source,Product,Priority,Notes\nAsha Mehta,9876543210,asha@example.com,Pune,Webinar,Starter,high,Asked for the evening slot\nRavi Shah,9988776655,ravi@example.com,Ahmedabad,Referral,Growth,medium,\n";

function issuesFor(row: ImportRow) {
  const problems: string[] = [];
  const blank = !row.name && !row.phone && !row.email && !row.city && !row.notes;
  if (blank) return ["empty"];
  if (!row.name.trim()) problems.push("missing name");
  if (row.phone && !isValidPhone(row.phone)) problems.push("invalid phone");
  if (row.email && !isValidEmail(row.email)) problems.push("invalid email");
  if (!row.phone.trim() && !row.email.trim()) problems.push("no phone or email");
  return problems;
}

function download(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function ImportPage() {
  const { refresh } = useCrm();
  const [step, setStep] = useState(1);
  const [filename, setFilename] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [matrix, setMatrix] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [mode, setMode] = useState("skip");
  const [forceInvalid, setForceInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof commitImport>> | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listImports>>>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    listImports().then(setHistory).catch(() => {});
  }, []);

  const rows = headers.length ? toImportRows(headers, matrix, mapping) : [];
  const reviewed = rows.map((row) => ({ row, problems: issuesFor(row) }));
  const invalid = reviewed.filter((item) => item.problems.length && !item.problems.includes("empty")).length;
  const empty = reviewed.filter((item) => item.problems.includes("empty")).length;
  const ready = reviewed.length - invalid - empty;

  return (
    <div className="space-y-4">
      <PageTitle title="Import leads" subtitle="Map columns, review problems, then commit. Duplicates follow the mode you pick." action={<Link to="/app/leads" search={{ q: "", page: 1 }} className="text-sm font-semibold text-primary">Back to leads</Link>} />
      <ol className="flex flex-wrap gap-2 text-sm">
        {["File", "Map", "Review", "Result"].map((label, index) => (
          <li key={label} className={`rounded-full px-3 py-1 font-semibold ${step === index + 1 ? "bg-primary text-on-primary" : "bg-card text-muted"}`}>{index + 1}. {label}</li>
        ))}
      </ol>
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {step === 1 ? (
        <Card className="p-4">
          <p className="text-sm text-muted">CSV, XLS or XLSX, up to 5 MB and 2,000 rows. The first sheet is used.</p>
          <input
            className="mt-4 block w-full text-sm"
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setError("");
              parseSpreadsheet(file)
                .then((parsed) => {
                  setFilename(file.name);
                  setHeaders(parsed.headers);
                  setMatrix(parsed.rows);
                  setMapping(initialMapping(parsed.headers));
                  setStep(2);
                })
                .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not read the file."));
            }}
          />
          <button type="button" className="mt-4 text-sm font-semibold text-primary" onClick={() => download("hk-crm-sample.csv", SAMPLE)}>Download a sample CSV</button>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card className="p-4">
          <h2 className="text-lg font-bold">{filename}</h2>
          <p className="mt-1 text-sm text-muted">{matrix.length} data rows. Map each column once.</p>
          <div className="mt-4 space-y-2">
            {headers.map((header) => (
              <label key={header} className="grid items-center gap-2 sm:grid-cols-[1fr_14rem] text-sm">
                <span className="font-medium">{header}</span>
                <select
                  className={controlClass}
                  value={mapping[header] ?? "ignore"}
                  onChange={(event) => setMapping({ ...mapping, [header]: event.target.value })}
                >
                  {IMPORT_FIELDS.map((field) => <option key={field.id} value={field.id}>{field.label}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
            <Button onClick={() => setStep(3)} disabled={!Object.values(mapping).includes("name")}>Review</Button>
          </div>
          {!Object.values(mapping).includes("name") ? <p className="mt-2 text-sm text-danger">Map a column to full name.</p> : null}
        </Card>
      ) : null}

      {step === 3 ? (
        <Card className="p-4">
          <p className="text-sm">{ready} look ready · {invalid} need a fix · {empty} empty rows will be skipped.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="p-2">Row</th><th className="p-2">Name</th><th className="p-2">Phone</th><th className="p-2">Email</th><th className="p-2">Check</th></tr></thead>
              <tbody>
                {reviewed.slice(0, 8).map(({ row, problems }) => (
                  <tr key={row.rowNumber} className="border-t border-line">
                    <td className="p-2">{row.rowNumber}</td>
                    <td className="p-2">{row.name || "—"}</td>
                    <td className="p-2">{row.phone || "—"}</td>
                    <td className="p-2">{row.email || "—"}</td>
                    <td className="p-2 text-muted">{problems.length ? problems.join(", ") : "OK"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <fieldset className="mt-4 space-y-2 text-sm">
            <legend className="font-semibold">Duplicates</legend>
            <label className="flex gap-2"><input type="radio" name="dup" checked={mode === "skip"} onChange={() => setMode("skip")} /> Skip rows that match a phone or email already in this workspace</label>
            <label className="flex gap-2"><input type="radio" name="dup" checked={mode === "update"} onChange={() => setMode("update")} /> Update the existing lead with non-empty values</label>
            <label className="flex gap-2"><input type="radio" name="dup" checked={mode === "separate"} onChange={() => setMode("separate")} /> Create a separate lead anyway</label>
          </fieldset>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={forceInvalid} onChange={(event) => setForceInvalid(event.target.checked)} />
            <span>Import invalid rows anyway. They can land with a bad phone or email. Empty rows are still skipped.</span>
          </label>
          <div className="mt-4 flex gap-2">
            <Button variant="ghost" onClick={() => setStep(2)}>Back</Button>
            <Button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                commitImport({
                  data: {
                    filename,
                    duplicateMode: mode,
                    rows: rows.map((row) => ({ ...row, force: forceInvalid })),
                  },
                })
                  .then((report) => {
                    setResult(report);
                    setStep(4);
                    refresh();
                    listImports().then(setHistory).catch(() => {});
                    toast.success(`${report.imported} leads imported`);
                  })
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : "Import failed."))
                  .finally(() => setBusy(false));
              }}
            >
              {busy ? "Importing…" : "Import"}
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 4 && result ? (
        <Card className="p-4">
          <h2 className="text-lg font-bold">Import finished</h2>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <li>Imported {result.imported}</li>
            <li>Updated {result.updated}</li>
            <li>Duplicates seen {result.duplicates}</li>
            <li>Invalid {result.invalid}</li>
            <li>Skipped {result.skipped}</li>
            <li>Rows read {result.total}</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="soft" onClick={() => download("import-report.csv", result.errorReport)}>Download report</Button>
            <Link to="/app/leads" search={{ q: "", page: 1 }} className="inline-flex h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">View leads</Link>
          </div>
        </Card>
      ) : null}

      <Card className="p-4">
        <h2 className="text-lg font-bold">Recent imports</h2>
        {history.length === 0 ? <p className="mt-2 text-sm text-muted">None yet.</p> : (
          <ul className="mt-3 space-y-3 text-sm">
            {history.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <span>
                  <span className="font-semibold">{item.filename}</span>
                  <span className="block text-muted">{when(item.createdAt)} · {item.imported} imported, {item.invalid} invalid, {item.duplicates} duplicates</span>
                </span>
                <button type="button" className="font-semibold text-primary" onClick={() => download(`${item.filename}-report.csv`, item.errorReport)}>Report</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
