"use client";

import { useActionState, useState } from "react";
import { setInspectionDates, type DatesState } from "@/lib/actions/inspections";

// The dates on an inspection, with a small "Edit" to change them. "Carried out" is the date the report shows.
export default function InspectionDates({
  inspectionId,
  carriedOut,
  carriedOutLabel,
  scheduled,
  scheduledLabel,
  canEdit,
}: {
  inspectionId: string;
  carriedOut: string; // yyyy-mm-dd or ""
  carriedOutLabel: string;
  scheduled: string;
  scheduledLabel: string;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState<DatesState | undefined, FormData>(async (prev, fd) => {
    const r = await setInspectionDates(prev, fd);
    if (r.ok) setEditing(false);
    return r;
  }, undefined);

  return (
    <div className="mt-2 text-sm text-slate" data-testid="inspection-dates">
      {!editing ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Carried out: <span className="text-ink font-medium">{carriedOutLabel}</span>
          </span>
          {scheduled && (
            <span>
              Scheduled: <span className="text-ink">{scheduledLabel}</span>
            </span>
          )}
          {canEdit && (
            <button type="button" onClick={() => setEditing(true)} data-testid="edit-dates" className="text-xs text-signal hover:underline">
              ✎ Edit dates
            </button>
          )}
        </div>
      ) : (
        <form action={formAction} className="flex flex-wrap items-end gap-3 bg-white border border-line rounded-xl p-3">
          <input type="hidden" name="inspectionId" value={inspectionId} />
          <label className="text-xs text-slate">
            Date carried out
            <input
              type="date"
              name="inspectionDate"
              defaultValue={carriedOut}
              max={new Date().toISOString().slice(0, 10)}
              className="block mt-1 border border-line rounded-lg px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-signal"
            />
          </label>
          <label className="text-xs text-slate">
            Scheduled date
            <input
              type="date"
              name="scheduledDate"
              defaultValue={scheduled}
              className="block mt-1 border border-line rounded-lg px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-signal"
            />
          </label>
          <button type="submit" disabled={pending} className="bg-signal text-white px-4 py-1.5 rounded-full text-sm font-medium disabled:opacity-50">
            {pending ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className="text-xs text-slate hover:text-ink">
            Cancel
          </button>
          <p className="basis-full text-xs text-slate">The report shows the date carried out. Leave it empty to use the day this inspection was started.</p>
        </form>
      )}
      {state?.error && (
        <p role="alert" className="text-xs text-red-600 mt-1">
          {state.error}
        </p>
      )}
      {state?.ok && state.reportNote && !editing && (
        <p className="text-xs text-signal mt-1" data-testid="dates-report-note">
          Saved. Generate the report again so it shows the new date.
        </p>
      )}
    </div>
  );
}
