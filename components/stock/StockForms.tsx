"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import SearchableSelect from "@/components/SearchableSelect";
import { propertyOptions, type PickerProperty } from "@/lib/propertyPicker";
import { saveItem, saveStore, moveStock, importStock, buyStockPlan, quickAddItem, setPar, restockStore, checkOutTool, type StockState } from "@/lib/actions/stock";

const input = "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[15px] text-ink";
const btn = "rounded-xl bg-signal px-5 py-2.5 text-[15px] font-medium text-white disabled:opacity-60";
const label = "block text-sm text-ink/70 mb-1";

function Note({ s }: { s: StockState }) {
  if (!s) return null;
  if (s.error) return <p role="alert" className="text-sm text-red-700">{s.error}</p>;
  if (s.message && s.saved) return <p role="status" className="text-sm text-green-800">{s.saved && s.message.length > 30 ? s.message : s.message}</p>;
  return null;
}

type Opt = { id: string; name: string };

export function MoveForm({ itemId, stores, properties, manager }: { itemId: string; stores: Opt[]; properties: PickerProperty[]; manager: boolean }) {
  const [s, act, pending] = useActionState(moveStock, undefined);
  const [kind, setKind] = useState("receive");
  const kinds = [["receive", "Receive (delivery)"], ["issue", "Use or issue"], ["fit", "Fit at a property"], ["return", "Return"], ["transfer", "Move to another store"], ...(manager ? [["count", "Stocktake (set the count)"], ["adjust", "Adjust (+ or −)"]] : [])];
  return (
    <form action={act} className="space-y-3">
      <input type="hidden" name="itemId" value={itemId} />
      <div><label className={label} htmlFor="kind">What happened</label><select id="kind" name="kind" className={input} value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div><label className={label} htmlFor="storeId">{kind === "transfer" ? "From store" : "Store"}</label><select id="storeId" name="storeId" className={input} required>{stores.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      {kind === "transfer" && <div><label className={label} htmlFor="toStoreId">To store</label><select id="toStoreId" name="toStoreId" className={input} required>{stores.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
      {(kind === "fit" || kind === "return") && <div><label className={label} htmlFor="propertyId">{kind === "return" ? "Property it came back from (optional)" : "Property"}</label><SearchableSelect name="propertyId" required={kind === "fit"} options={propertyOptions(properties)} id="stock-property" ariaLabel="Property" placeholder="Search by address or postcode…" noun="property" nounPlural="properties" /></div>}
      <div><label className={label} htmlFor="qty">{kind === "count" ? "Number counted" : kind === "adjust" ? "Change (use − to remove)" : "Quantity"}</label><input id="qty" name="qty" inputMode="decimal" className={input} required /></div>
      {kind === "receive" && <div><label className={label} htmlFor="unitCost">Cost each, £ (optional)</label><input id="unitCost" name="unitCost" inputMode="decimal" className={input} /></div>}
      {(kind === "count" || kind === "adjust") && <div><label className={label} htmlFor="reason">Reason</label><input id="reason" name="reason" className={input} required maxLength={200} /></div>}
      <button className={btn} disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      <Note s={s} />
    </form>
  );
}

export function ItemForm({ item }: { item?: { id: string; name: string; sku: string | null; kind: string; unit: string; reorderLevel: number | null; supplier: string | null; notes: string | null } }) {
  const [s, act, pending] = useActionState(saveItem, undefined);
  return (
    <form action={act} className="space-y-3">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div><label className={label} htmlFor="name">Name</label><input id="name" name="name" className={input} defaultValue={item?.name} required maxLength={120} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={label} htmlFor="sku">SKU or code</label><input id="sku" name="sku" className={input} defaultValue={item?.sku ?? ""} maxLength={60} /></div>
        <div><label className={label} htmlFor="kind">Type</label><select id="kind" name="kind" className={input} defaultValue={item?.kind ?? "supply"}><option value="supply">Supply or consumable</option><option value="part">Part or spare</option><option value="tool">Tool or equipment</option></select></div>
        <div><label className={label} htmlFor="unit">Unit</label><input id="unit" name="unit" className={input} defaultValue={item?.unit ?? "each"} maxLength={20} /></div>
        <div><label className={label} htmlFor="reorderLevel">Reorder level</label><input id="reorderLevel" name="reorderLevel" inputMode="decimal" className={input} defaultValue={item?.reorderLevel ?? ""} /></div>
      </div>
      <div><label className={label} htmlFor="supplier">Supplier</label><input id="supplier" name="supplier" className={input} defaultValue={item?.supplier ?? ""} maxLength={80} /></div>
      <div><label className={label} htmlFor="notes">Notes</label><textarea id="notes" name="notes" className={input} defaultValue={item?.notes ?? ""} maxLength={500} rows={2} /></div>
      <button className={btn} disabled={pending}>{pending ? "Saving…" : item ? "Save changes" : "Add item"}</button>
      <Note s={s} />
    </form>
  );
}

export function StoreForm() {
  const [s, act, pending] = useActionState(saveStore, undefined);
  return (
    <form action={act} className="flex flex-wrap items-end gap-3">
      <div className="flex-1 min-w-[10rem]"><label className={label} htmlFor="sname">Store name</label><input id="sname" name="name" className={input} required maxLength={60} /></div>
      <div><label className={label} htmlFor="skind">Type</label><select id="skind" name="kind" className={input}><option value="warehouse">Warehouse</option><option value="van">Van</option><option value="site">Site</option><option value="office">Office</option></select></div>
      <button className={btn} disabled={pending}>{pending ? "Saving…" : "Add store"}</button>
      <div className="w-full"><Note s={s} /></div>
    </form>
  );
}

export function ImportForm() {
  const [s, act, pending] = useActionState(importStock, undefined);
  return (
    <form action={act} className="space-y-3">
      <div><label className={label} htmlFor="file">CSV file</label><input id="file" name="file" type="file" accept=".csv,text/csv" className={input} /></div>
      <div><label className={label} htmlFor="paste">Or paste the rows</label><textarea id="paste" name="paste" rows={5} className={input} /></div>
      <button className={btn} disabled={pending}>{pending ? "Importing…" : "Import"}</button>
      <Note s={s} />
    </form>
  );
}

export function BuyButton({ plan, label: text, disabled }: { plan: string; label: string; disabled?: boolean }) {
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <button type="button" className={btn + " w-full"} disabled={pending || disabled} onClick={() => start(async () => { const r = await buyStockPlan(plan); if (r.url) window.location.href = r.url; else setErr(r.error ?? "Could not start."); })}>{pending ? "One moment…" : text}</button>
      {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
    </div>
  );
}

export function ParForm({ itemId, storeId, par }: { itemId: string; storeId: string; par: number }) {
  const [s, act, pending] = useActionState(setPar, undefined);
  return (
    <form action={act} className="flex items-center gap-2">
      <input type="hidden" name="itemId" value={itemId} /><input type="hidden" name="storeId" value={storeId} />
      <input name="par" inputMode="decimal" defaultValue={par || ""} placeholder="none" aria-label="Par level" className="w-20 rounded-lg border border-line bg-white px-2 py-1.5 text-sm text-ink" />
      <button className="text-sm text-signal underline" disabled={pending}>{pending ? "…" : "Set"}</button>
      {s?.error && <span role="alert" className="text-xs text-red-700">{s.error}</span>}
      {s?.saved && <span role="status" className="text-xs text-green-800">{s.message}</span>}
    </form>
  );
}

export function RestockForm({ storeId, sources }: { storeId: string; sources: Opt[] }) {
  const [s, act, pending] = useActionState(restockStore, undefined);
  return (
    <form action={act} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="storeId" value={storeId} />
      <div><label className={label} htmlFor={`from-${storeId}`}>Take it from</label><select id={`from-${storeId}`} name="fromId" className={input} required>{sources.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      <button className={btn} disabled={pending}>{pending ? "Moving…" : "Top up to par"}</button>
      <div className="w-full"><Note s={s} /></div>
    </form>
  );
}

export function ToolOutForm({ tools, stores, people }: { tools: Opt[]; stores: Opt[]; people: Opt[] }) {
  const [s, act, pending] = useActionState(checkOutTool, undefined);
  return (
    <form action={act} className="grid gap-3 md:grid-cols-2">
      <div><label className={label} htmlFor="t-item">Tool</label><select id="t-item" name="itemId" className={input} required>{tools.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      <div><label className={label} htmlFor="t-store">Taken from</label><select id="t-store" name="storeId" className={input} required>{stores.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      <div><label className={label} htmlFor="t-who">Who has it</label><select id="t-who" name="borrowerId" className={input}><option value="">Me</option>{people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
      <div><label className={label} htmlFor="t-due">Due back (optional)</label><input id="t-due" name="dueAt" type="date" className={input} /></div>
      <div className="md:col-span-2"><label className={label} htmlFor="t-note">Note (optional)</label><input id="t-note" name="note" className={input} maxLength={200} /></div>
      <div className="md:col-span-2"><button className={btn} disabled={pending}>{pending ? "Saving…" : "Check out"}</button><div className="mt-2"><Note s={s} /></div></div>
    </form>
  );
}

// The quick way in: name, type, how many, where. Everything else is optional and tucked away.
export function QuickAddForm({ stores }: { stores: Opt[] }) {
  const [s, act, pending] = useActionState(quickAddItem, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState("supply");
  const [store, setStore] = useState(stores[0]?.id ?? "new");
  useEffect(() => { if (s?.saved) { ref.current?.reset(); setKind("supply"); nameRef.current?.focus(); } }, [s]);
  const pill = (v: string, t: string) => <button type="button" key={v} onClick={() => setKind(v)} aria-pressed={kind === v} className={`rounded-full border px-4 py-2 text-sm ${kind === v ? "border-signal bg-signal text-white" : "border-line bg-white text-ink"}`}>{t}</button>;
  return (
    <form ref={ref} action={act} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <div><label className={label} htmlFor="q-name">What is it?</label><input id="q-name" ref={nameRef} name="name" className={input} placeholder="e.g. Smoke alarm (mains)" required maxLength={120} autoComplete="off" /></div>
      <div><span className={label}>Type</span><div className="flex flex-wrap gap-2">{pill("supply", "Supply")}{pill("part", "Part")}{pill("tool", "Tool")}</div></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={label} htmlFor="q-qty">How many do you have now?</label><input id="q-qty" name="qty" inputMode="decimal" className={input} placeholder="0" /></div>
        <div><label className={label} htmlFor="q-unit">Counted in</label><input id="q-unit" name="unit" list="q-units" className={input} defaultValue="each" maxLength={20} /><datalist id="q-units">{["each", "box", "pack", "metre", "litre", "kg", "roll", "pair"].map((x) => <option key={x} value={x} />)}</datalist></div>
      </div>
      <div>
        <label className={label} htmlFor="q-store">Where is it kept?</label>
        <select id="q-store" name="storeId" className={input} value={store} onChange={(e) => setStore(e.target.value)}>{stores.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="new">{stores.length ? "A new place…" : "Main store (made for you)"}</option></select>
        {store === "new" && <input name="newStore" className={input + " mt-2"} placeholder="Name it, e.g. Van 1 (or leave as Main store)" maxLength={60} aria-label="New store name" />}
      </div>
      <details className="rounded-xl bg-paper p-3"><summary className="cursor-pointer text-sm text-ink">More details (all optional)</summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div><label className={label} htmlFor="q-reorder">Warn me when it falls to</label><input id="q-reorder" name="reorderLevel" inputMode="decimal" className={input} /></div>
          <div><label className={label} htmlFor="q-cost">Cost each, £</label><input id="q-cost" name="unitCost" inputMode="decimal" className={input} /></div>
          <div><label className={label} htmlFor="q-sku">Code or SKU</label><input id="q-sku" name="sku" className={input} maxLength={60} /></div>
          <div><label className={label} htmlFor="q-sup">Supplier</label><input id="q-sup" name="supplier" className={input} maxLength={80} /></div>
        </div>
      </details>
      <button className={btn + " w-full sm:w-auto"} disabled={pending}>{pending ? "Adding…" : "Add item"}</button>
      <Note s={s} />
    </form>
  );
}
