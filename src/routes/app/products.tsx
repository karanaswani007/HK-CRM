import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listCatalog, saveProduct } from "@/lib/crm/api-rest";
import { inr } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, controlClass, Empty, Field, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/products")({ component: ProductsPage });

type Product = { id: string; name: string; price: number; description: string; active: boolean };

function ProductsPage() {
  const { workspace } = useCrm();
  const canEdit = workspace?.me.role === "owner" || workspace?.me.role === "admin";
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState({ id: "", name: "", price: "", description: "", active: true });
  const [error, setError] = useState("");

  function load() {
    listCatalog()
      .then((catalog) => { setProducts(catalog.products); setError(""); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load packages."));
  }

  useEffect(() => { load(); }, []);

  return (
    <div>
      <PageTitle title="Products and packages" subtitle="These names fill the {{package}} token in message templates. Prices are reference data, not a checkout." />
      {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          {products.length === 0 ? <Empty title="No packages" body="Add what you sell so leads and templates can name it." /> : null}
          {products.map((product) => (
            <Card key={product.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div>
                <p className="font-semibold">{product.name} {!product.active ? <span className="text-xs text-muted">Hidden</span> : null}</p>
                <p className="text-sm text-muted">{product.description || "No description"}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">{inr(product.price)}</p>
                {canEdit ? (
                  <button type="button" className="mt-2 text-sm font-semibold text-primary" onClick={() => setDraft({ id: product.id, name: product.name, price: String(product.price), description: product.description, active: product.active })}>
                    Edit
                  </button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
        {canEdit ? (
          <Card className="h-fit p-4">
            <h2 className="text-lg font-bold">{draft.id ? "Edit package" : "New package"}</h2>
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                saveProduct({ data: { id: draft.id, name: draft.name, price: Number(draft.price) || 0, description: draft.description, active: draft.active } })
                  .then(() => {
                    toast.success("Package saved");
                    setDraft({ id: "", name: "", price: "", description: "", active: true });
                    load();
                  })
                  .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
              }}
            >
              <Field label="Name"><input className={controlClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required /></Field>
              <Field label="Price (INR)"><input className={controlClass} inputMode="decimal" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></Field>
              <Field label="Description"><textarea className={`${controlClass} h-24 py-2`} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /> Active</label>
              <Button type="submit" className="w-full">Save package</Button>
            </form>
          </Card>
        ) : <Card className="h-fit p-4 text-sm text-muted">Only an owner or admin can edit packages.</Card>}
      </div>
    </div>
  );
}
