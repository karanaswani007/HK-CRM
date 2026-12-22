import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listTasks, saveTask } from "@/lib/crm/api-actions";
import { when } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, controlClass, Empty, Field, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/tasks")({ component: TasksPage });

function TasksPage() {
  const { refresh } = useCrm();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listTasks>>>([]);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [error, setError] = useState("");

  function load() {
    listTasks()
      .then(setRows)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load tasks."));
  }

  useEffect(() => {
    load();
  }, []);

  const open = rows.filter((row) => row.status !== "completed");
  const done = rows.filter((row) => row.status === "completed");

  return (
    <div>
      <PageTitle title="Tasks" subtitle="Personal work items. Completing one does not change a lead’s stage." />
      {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          {open.length === 0 ? <Empty title="No open tasks" body="Add a reminder that is not a lead follow-up." /> : (
            <ul className="space-y-2">
              {open.map((task) => (
                <li key={task.id} className="flex items-start gap-3 rounded-2xl border border-line bg-card p-4">
                  <button
                    type="button"
                    className="mt-0.5 size-5 rounded-md border border-line"
                    aria-label={`Complete ${task.title}`}
                    onClick={() => {
                      saveTask({ data: { id: task.id, title: task.title, notes: task.notes, dueAt: task.dueAt ?? "", leadId: task.leadId ?? "", done: true } })
                        .then(() => { toast.success("Task completed"); load(); refresh(); })
                        .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not update."));
                    }}
                  />
                  <div>
                    <p className="font-semibold">{task.title}</p>
                    {task.notes ? <p className="text-sm text-muted">{task.notes}</p> : null}
                    <p className="mt-1 text-xs text-muted">
                      {task.dueAt ? when(task.dueAt) : "No due date"}
                      {task.leadId && task.leadName ? (
                        <>
                          {" · "}
                          <Link to="/app/leads/$leadId" params={{ leadId: task.leadId }} className="font-semibold text-primary">{task.leadName}</Link>
                        </>
                      ) : null}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {done.length > 0 ? (
            <div>
              <h2 className="mb-2 text-sm font-semibold text-muted">Completed</h2>
              <ul className="space-y-2">
                {done.map((task) => (
                  <li key={task.id} className="rounded-2xl border border-line bg-card px-4 py-3 text-sm text-muted line-through">{task.title}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <Card className="h-fit p-4">
          <h2 className="text-lg font-bold">New task</h2>
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              saveTask({ data: { title, notes, dueAt } })
                .then(() => {
                  toast.success("Task added");
                  setTitle("");
                  setNotes("");
                  setDueAt("");
                  load();
                  refresh();
                })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
            }}
          >
            <Field label="Title"><input className={controlClass} value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
            <Field label="Notes"><textarea className={`${controlClass} h-24 py-2`} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
            <Field label="Due"><input className={controlClass} type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></Field>
            <Button type="submit" className="w-full">Add task</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
