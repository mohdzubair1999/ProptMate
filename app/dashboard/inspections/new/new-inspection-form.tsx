"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { createInspection } from "@/lib/actions/inspections";
import { cleanTemplateName } from "@/lib/templateDisplayName";
import { typeSuffix } from "@/lib/propertyType";
import SearchableSelect from "@/components/SearchableSelect";
import { propertyOptions, type PickerProperty } from "@/lib/propertyPicker";

type Property = PickerProperty;
type Template = { id: string; name: string; propertyType: string | null };

export default function NewInspectionForm({ properties, templates, initialPropertyId, licenceNotes = {} }: { properties: Property[]; templates: Template[]; initialPropertyId: string; licenceNotes?: Record<string, string> }) {
  const [state, formAction, pending] = useActionState(createInspection, {});
  // Controlled, deliberately - see AddTeamMemberForm/NewPropertyForm: otherwise a failed
  // submission would reset the property/type/template the user had already picked.
  const [propertyId, setPropertyId] = useState(initialPropertyId);
  const [type, setType] = useState("check-in");
  const [templateId, setTemplateId] = useState("");
  // "the check-in was done by someone else": after creating the check-out, the upload box opens straight away
  const [uploadReport, setUploadReport] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [scheduledDate, setScheduledDate] = useState("");

  // React 19 resets a <select>'s DOM value to its native default (its first option) after every
  // action submission - success or failure - even when the select is controlled; a plain text
  // input doesn't have this problem, only select does. Re-assert the real value once the
  // submission settles, so a failed submit doesn't silently swap the property back to whichever
  // one happens to be first in the list.
  const typeRef = useRef<HTMLSelectElement>(null);
  // The property and the template are searchable pickers (they carry their own value, so they need no re-asserting here).
  const propertyChoices = useMemo(() => propertyOptions(properties), [properties]);
  const templateChoices = useMemo(
    () => templates.map((t) => { const name = cleanTemplateName(t.name); const suffix = typeSuffix(name, t.propertyType); return { value: t.id, label: suffix ? `${name} ${suffix}` : name, keywords: [t.propertyType ?? ""].filter(Boolean) }; }),
    [templates]
  );
  useEffect(() => {
    if (pending) return;
    if (typeRef.current && typeRef.current.value !== type) typeRef.current.value = type;
    if (uploadRef.current && uploadRef.current.checked !== uploadReport) uploadRef.current.checked = uploadReport;
  }, [pending, type, uploadReport]);

  return (
    <form action={formAction} className="mt-8 space-y-4">
      <div>
        <label className="text-sm text-slate">Property</label>
        <div className="mt-1">
          <SearchableSelect
          name="propertyId"
          required
          value={propertyId}
          onChange={setPropertyId}
          options={propertyChoices}
          id="new-inspection-property"
          ariaLabel="Property"
          placeholder="Search by address, postcode or landlord…"
          noun="property"
          nounPlural="properties"
        />
        </div>
      </div>

      {type === "check-in" && propertyId && licenceNotes[propertyId] && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status" data-testid="licence-heads-up">
          <p>{licenceNotes[propertyId]}</p>
          <a href={`/dashboard/properties/${propertyId}#licensing`} className="underline hover:no-underline">Open licensing for this property</a>
        </div>
      )}

      <div>
        <label className="text-sm text-slate">Type</label>
        <select ref={typeRef} name="type" value={type} onChange={(e) => setType(e.target.value)} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal">
          <option value="check-in">Check-in</option>
          <option value="check-out">Check-out</option>
          <option value="mid-term">Mid-term</option>
          <option value="hmo">HMO</option>
          <option value="legionella">Legionella</option>
          <option value="maintenance">Maintenance</option>
        </select>
      </div>

      <div>
        <label className="text-sm text-slate">Template (optional)</label>
        <div className="mt-1">
          <SearchableSelect
            name="templateId"
            value={templateId}
            onChange={setTemplateId}
            options={templateChoices}
            emptyLabel="No template — freeform rooms & items"
            id="new-inspection-template"
            ariaLabel="Template"
            placeholder="Search templates…"
            noun="template"
          />
        </div>
        {templates.length === 0 && (
          <p className="text-xs text-slate mt-1">
            No templates yet —{" "}
            <a href="/dashboard/settings/templates/new" className="underline">
              build one
            </a>{" "}
            to use structured sections instead.
          </p>
        )}
      </div>

      {type === "check-out" && templateId && (
        <label className="flex items-start gap-2 text-sm text-ink rounded-lg border border-line bg-white px-3 py-2.5 cursor-pointer" data-testid="external-checkin-option">
          <input ref={uploadRef} type="checkbox" name="uploadReport" value="1" checked={uploadReport} onChange={(e) => setUploadReport(e.target.checked)} className="mt-0.5 accent-signal" />
          <span>
            The check-in was done by someone else
            <span className="block text-xs text-slate mt-0.5">After creating this check-out you can upload their report (a PDF or photos) to compare against.</span>
          </span>
        </label>
      )}
      {type === "check-out" && !templateId && (
        <p className="text-xs text-slate" data-testid="external-checkin-hint">
          Was the check-in done by someone else? Choose a template above first, then you can upload their report.
        </p>
      )}

      <div>
        <label className="text-sm text-slate">Scheduled date (optional)</label>
        <input
          name="scheduledDate"
          type="date"
          value={scheduledDate}
          onChange={(e) => setScheduledDate(e.target.value)}
          className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal"
        />
      </div>

      {state?.error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{state.error}</p>}
      <button type="submit" disabled={pending} className="bg-signal text-white px-6 py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
        {pending ? "Creating…" : "Create inspection"}
      </button>
    </form>
  );
}
