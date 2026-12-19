import { getSession } from "@/lib/session";
import { PHOTOS_IN_ORDER } from "@/lib/photoOrder";
import { formatDate } from "@/lib/formatDate";
import { reportInspectionDate, dateInputValue } from "@/lib/reportDates";
import InspectionDates from "./inspection-dates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { loadSuggestions, type SuggestDb, type Suggestion } from "@/lib/emailSuggestions";
import type { FieldType } from "@prisma/client";
import { addInspectionItem, completeInspection, deleteInspection, deletePhoto, deleteImportedCheckIn } from "@/lib/actions/inspections";
import EditableInventoryItem from "./editable-inventory-item";
import MenuModal from "./menu-modal";
import { generateReport, deleteReport } from "@/lib/actions/reports";
import ComparisonSelect from "./comparison-select";
import ImportCheckInReport from "./import-checkin-report";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";
import AiPolishButton from "@/components/AiPolishButton";
import VoiceInput from "@/components/VoiceInput";
import VoiceNoteRecorder from "./voice-note-recorder";
import { TemplateInspectionView } from "./template-view";
import { inspectionTypeDisplayName } from "@/lib/inspectionTypeDisplayNames";
import { reportTitle } from "@/lib/templateDisplayName";
import EditInspectionButton from "./edit-inspection-button";
import { reportIsStale, shouldPromptSendUpdated } from "@/lib/reportDates";
import SectionTabsLayout, { type SectionTab } from "./section-tabs-layout";
import AiSummaryBox from "./ai-summary";
import EvidenceCheck from "@/components/EvidenceCheck";
import { checkEvidence } from "@/lib/evidenceCheck";
import SendReportForm from "./send-report-form";
import DisputePackButton from "@/components/DisputePackButton";
import ExternalCheckInCallout from "./external-checkin-callout";
import OpenJobsChecklist from "./open-jobs-checklist";
import DownloadButton from "@/components/DownloadButton";
import { mergeEvidence, proofreadInventory } from "@/lib/proofread";
import { CONDITION_OPTIONS } from "@/lib/inventoryConditions";
import SummaryReferenceSection from "./summary-reference-section";

export default async function InspectionDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ justCompleted?: string; upload?: string }> }) {
  const { id } = await params;
  const { justCompleted, upload } = await searchParams;
  // Only this company's own inspections: looking one up by its id alone would let any signed-in user open another
  // company's inspection (items, photos and all) just by having the link.
  const scopeSession = await getSession();
  const scopeCompanyId = (scopeSession?.user as any)?.companyId as string | null | undefined;
  // saved clients (to fill the summary) and email suggestions (for the send box): staff only, never a portal client
  const isStaffViewer = !!scopeCompanyId && (scopeSession?.user as any)?.role !== "CLIENT";
  const [savedClients, emailSuggestions]: [{ id: string; name: string; address: string | null }[], Suggestion[]] = isStaffViewer
    ? await Promise.all([prisma.clientContact.findMany({ where: { companyId: scopeCompanyId as string }, select: { id: true, name: true, address: true }, orderBy: { name: "asc" } }), loadSuggestions(prisma as unknown as SuggestDb, scopeCompanyId as string).catch((): Suggestion[] => []) /* optional: a problem here must never stop the inspection opening */])
    : [[], []];
  if (!scopeCompanyId) notFound();
  const inspection = await prisma.inspection.findFirst({
    where: { id: id, deletedAt: null, property: { companyId: scopeCompanyId } },
    include: {
      property: true,
      inspector: true,
      items: { orderBy: { room: "asc" }, include: { photos: PHOTOS_IN_ORDER } },
      report: true,
      template: true,
      comparedToInspection: true,
    },
  });

  if (!inspection) notFound();

  const siblingInspections = await prisma.inspection.findMany({
    where: { propertyId: inspection.propertyId, id: { not: inspection.id }, status: "completed", deletedAt: null },
    orderBy: { completedDate: "desc" },
  });

  // Everyone already linked to this property via the tenant/landlord portal invite feature —
  // used to pre-fill the email form below, so sending a finished report to a property with
  // several tenants doesn't mean retyping every address by hand each time.
  const linkedPropertyContacts = await prisma.propertyAccess.findMany({
    where: { propertyId: inspection.propertyId },
    include: { user: { select: { email: true, name: true } } },
  });
  const linkedContactsWithNames = linkedPropertyContacts.map((a) => ({ email: a.user.email, name: a.user.name || "" }));

  const existingAcknowledgements = await prisma.reportAcknowledgement.findMany({
    where: { inspectionId: inspection.id },
    orderBy: { sentAt: "desc" },
  });

  // the last time this report went out to anyone: a confirmation request, or a plain email (recorded as report.sent)
  const lastPlainSend = await prisma.auditLog.findFirst({ where: { entityType: "Inspection", entityId: inspection.id, action: "report.sent" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  const sendTimes = [...existingAcknowledgements.map((a) => a.sentAt.getTime()), ...(lastPlainSend ? [lastPlainSend.createdAt.getTime()] : [])];
  const lastSentAt = sendTimes.length ? new Date(Math.max(...sendTimes)) : null;
  const promptSendUpdated = !!inspection.report && shouldPromptSendUpdated({ amendmentCount: inspection.amendmentCount, generatedAt: inspection.report.generatedAt, completedDate: inspection.completedDate, lastSentAt });
  // the people who were sent the earlier version are the first suggestion for the updated one
  const previousRecipients = existingAcknowledgements.map((a) => ({ email: a.recipientEmail, name: a.recipientName }));
  const sendRecipients = promptSendUpdated ? [...linkedContactsWithNames, ...previousRecipients].filter((r, i, all) => all.findIndex((x) => x.email.toLowerCase() === r.email.toLowerCase()) === i) : linkedContactsWithNames;

  const isDraft = inspection.status === "draft";
  // Only inventories (check-in and check-out) are judged on photo evidence; other inspection types are not.
  const evidenceNeeded = isDraft && (inspection.type === "check-in" || inspection.type === "check-out");
  // Photos are often attached to a whole room (a photo or comments field in that room's section) rather than to one item, so
  // the check also needs to know how many photos each room has. An item belongs to the section of its inventory field.
  const sectionOfField = new Map<string, string>();
  const roomPhotos: Record<string, number> = {};
  if (evidenceNeeded) {
    const fieldIds: string[] = [...new Set<string>(inspection.items.map((i: { templateFieldId: string | null }) => i.templateFieldId).filter((x: string | null): x is string => !!x))];
    if (fieldIds.length > 0) {
      const fields = await prisma.templateField.findMany({ where: { id: { in: fieldIds } }, select: { id: true, sectionId: true } });
      for (const f of fields as { id: string; sectionId: string }[]) sectionOfField.set(f.id, f.sectionId);
      const sectionIds = [...new Set((fields as { sectionId: string }[]).map((f) => f.sectionId))];
      // a signature is stored as an image too, but it is not a photo of the room
      const answers = await prisma.fieldAnswer.findMany({ where: { inspectionId: inspection.id, field: { sectionId: { in: sectionIds }, type: { not: "SIGNATURE" } }, photos: { some: {} } }, select: { field: { select: { sectionId: true } }, photos: { select: { id: true } } } });
      for (const a of answers as { field: { sectionId: string }; photos: unknown[] }[]) roomPhotos[a.field.sectionId] = (roomPhotos[a.field.sectionId] || 0) + a.photos.length;
    }
  }
  const evidenceBase = evidenceNeeded ? checkEvidence(inspection.items.map((i: { room: string; itemName: string; condition: string | null; notes: string | null; photos: unknown[]; templateFieldId: string | null }) => ({ room: i.room, itemName: i.itemName, condition: i.condition, notes: i.notes, photoCount: i.photos.length, sectionId: i.templateFieldId ? sectionOfField.get(i.templateFieldId) ?? null : null })), roomPhotos) : null;
  // the photo checks above, plus checks on the words: a defect with no description, a cleaning issue with no detail, a copied defect note
  const evidence = evidenceBase ? mergeEvidence(evidenceBase, proofreadInventory(inspection.items.map((i: { room: string; itemName: string; condition: string | null; cleanliness: string | null; notes: string | null }) => ({ room: i.room, itemName: i.itemName, condition: i.condition, cleanliness: i.cleanliness, notes: i.notes })))) : null;

  // Only the field types an AI mapping could genuinely fill with a text value — PHOTO,
  // SIGNATURE, and structural/display types (INFO_TEXT, TERMS, PAGE_BREAK, GRID_SECTION,
  // INVENTORY_SECTION) aren't real data-capture fields an external report's text could map
  // onto.
  const MAPPABLE_FIELD_TYPES: FieldType[] = ["YES_NO", "DROPDOWN", "MULTIPLE_CHOICE", "SCORE", "TEXT", "SHORT_TEXT", "NUMBER", "DATE"];
  const templateFieldsForImport =
    isDraft && inspection.templateId
      ? (
          await prisma.templateField.findMany({
            where: { section: { templateId: inspection.templateId }, type: { in: MAPPABLE_FIELD_TYPES }, hidden: false },
            include: { section: true },
          })
        ).map((f) => ({ id: f.id, sectionTitle: f.section.title, label: f.label, type: f.type, options: f.options ?? undefined }))
      : [];

  const session = await getSession();
  const role = (session?.user as any)?.role as string | undefined;
  const canManage = role === "ADMIN" || role === "MANAGER";

  // The comparison panel only ever applies to template-based inspections (its own condition
  // already required inspection.templateId before this change too), so this — together with
  // the summary/reference fields — becomes the "Overview" tab whenever there's a template.
  const overviewContent = (
    <>
      <SummaryReferenceSection
        inspectionId={inspection.id}
        clients={savedClients}
        initialValues={{
          propertyDescription: inspection.propertyDescription,
          clientName: inspection.clientName,
          clientAddress: inspection.clientAddress,
          otherAlarmLocation: inspection.otherAlarmLocation,
          otherAlarmTested: inspection.otherAlarmTested,
          boilerLocation: inspection.boilerLocation,
          stopcockLocation: inspection.stopcockLocation,
          fuseBoxLocation: inspection.fuseBoxLocation,
        }}
      />

      {(siblingInspections.length > 0 || inspection.comparedToInspection) && isDraft && inspection.templateId && (
        <section className="mt-6 bg-white border border-line rounded-xl p-4">
          {siblingInspections.length > 0 && (
            <>
              <p className="text-sm text-slate mb-2">
                Compare against an earlier inspection — shows what it was last time next to what you're entering now. Only works when both use the exact same template.
              </p>
              <ComparisonSelect
                inspectionId={inspection.id}
                options={siblingInspections.map((s) => ({
                  id: s.id,
                  label: `${s.type.replace("-", " ")} — ${s.completedDate ? formatDate(s.completedDate) : "no date"}`,
                  sameTemplate: s.templateId === inspection.templateId,
                }))}
                initialValue={inspection.comparedToInspectionId}
              />
            </>
          )}
          {inspection.comparedToInspection && !inspection.comparedToInspection.sourceDocumentUrl && (
            <p className="text-xs text-verified mt-2">
              Comparing against {inspection.comparedToInspection.type.replace("-", " ")} from{" "}
              {inspection.comparedToInspection.completedDate ? formatDate(inspection.comparedToInspection.completedDate) : "—"}.
            </p>
          )}
          {inspection.comparedToInspection?.sourceDocumentUrl && (
            <div className="mt-2 bg-signal/10 border border-signal/30 rounded-lg p-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-ink">
                  ⚠ Comparing against a check-in report imported from an external document. AI-matched fields should be double-checked against{" "}
                  <a href={inspection.comparedToInspection.sourceDocumentUrl} target="_blank" rel="noopener noreferrer" className="text-signal underline">
                    the original report
                  </a>
                  .
                </p>
                <form action={deleteImportedCheckIn.bind(null, inspection.id)} className="shrink-0">
                  <ConfirmSubmitButton
                    confirmMessage="Remove this imported check-in comparison? You can upload a report again afterwards."
                    className="text-xs text-slate hover:text-red-600 underline whitespace-nowrap"
                  >
                    Remove
                  </ConfirmSubmitButton>
                </form>
              </div>
              {inspection.comparedToInspection.importedRoomSummaries && (
                <div className="mt-2 space-y-1.5">
                  {(() => {
                    try {
                      const rooms = JSON.parse(inspection.comparedToInspection.importedRoomSummaries) as { room: string; summary: string }[];
                      return rooms.map((r, i) => (
                        <p key={i} className="text-xs text-ink">
                          <span className="font-medium">{r.room}:</span> {r.summary}
                        </p>
                      ));
                    } catch {
                      return null;
                    }
                  })()}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );

  const roomTabs: SectionTab[] = inspection.templateId
    ? await TemplateInspectionView({
        inspectionId: inspection.id,
        templateId: inspection.templateId,
        isDraft,
        staffTools: true,
        compareToInspectionId: inspection.comparedToInspectionId && inspection.comparedToInspection?.templateId === inspection.templateId ? inspection.comparedToInspectionId : null,
      })
    : [];

  const allTabs: SectionTab[] = [{ id: "overview", title: "Overview", content: overviewContent }, ...roomTabs];

  return (
    <main>
      <Link href="/dashboard/inspections" className="text-sm text-slate hover:text-ink">
        ← Back to inspections
      </Link>

      <div className="flex items-start justify-between mt-4 flex-wrap gap-3">
        <div>
          <h1 className="font-display font-700 text-2xl text-ink capitalize">
            {inspection.type} — {inspection.property.address}
          </h1>
          <p className="text-sm text-slate mt-1">Inspector: {inspection.inspector.name || inspection.inspector.email}</p>
          <InspectionDates
            inspectionId={inspection.id}
            carriedOut={dateInputValue(inspection.inspectionDate ?? reportInspectionDate(inspection))}
            carriedOutLabel={formatDate(reportInspectionDate(inspection) ?? inspection.createdAt)}
            scheduled={dateInputValue(inspection.scheduledDate)}
            scheduledLabel={inspection.scheduledDate ? formatDate(inspection.scheduledDate) : ""}
            canEdit={role === "ADMIN" || role === "MANAGER" || role === "INSPECTOR"}
          />
        </div>
        <div className="flex items-center gap-2">
          {isDraft && inspection.templateId && templateFieldsForImport.length > 0 && (!inspection.comparedToInspection || inspection.comparedToInspection.sourceDocumentUrl) && (
            <MenuModal label="Upload check-in report" icon="📄" title="Upload external check-in report">
              <ImportCheckInReport inspectionId={inspection.id} templateFields={templateFieldsForImport} />
            </MenuModal>
          )}
          <span className={`text-xs px-3 py-1.5 rounded-full h-fit ${isDraft ? "bg-signal/10 text-signal" : "bg-verified/10 text-verified"}`}>
            {inspection.status}
          </span>
          {!isDraft && <EditInspectionButton inspectionId={inspection.id} />}
          {canManage && (
            <form action={deleteInspection}>
              <input type="hidden" name="inspectionId" value={inspection.id} />
              <ConfirmSubmitButton
                confirmMessage="Delete this inspection? It'll move to Recently Deleted (Settings), where it can be restored at any time."
                className="text-xs text-red-600 hover:text-red-700 underline"
              >
                Delete inspection
              </ConfirmSubmitButton>
            </form>
          )}
        </div>
      </div>

      {isDraft && inspection.type === "check-out" && inspection.templateId && templateFieldsForImport.length > 0 && !inspection.comparedToInspection && (
        <ExternalCheckInCallout inspectionId={inspection.id} templateFields={templateFieldsForImport} autoOpen={upload === "1"} />
      )}

      {isDraft && inspection.type === "mid-term" && (
        <OpenJobsChecklist propertyId={inspection.propertyId} companyId={(session?.user as any)?.companyId as string | null | undefined} inspectionId={inspection.id} />
      )}

      {inspection.templateId ? (
        <SectionTabsLayout sections={allTabs} />
      ) : (
        <>
          {overviewContent}

          {isDraft && inspection.items.length > 0 && (
            <VoiceNoteRecorder inspectionId={inspection.id} items={inspection.items.map((i) => ({ id: i.id, room: i.room, itemName: i.itemName }))} />
          )}

          <h2 className="font-display font-600 text-lg text-ink mt-10">Items ({inspection.items.length})</h2>

          {inspection.items.length === 0 ? (
            <p className="text-sm text-slate mt-3">No items recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {inspection.items.map((item) => (
                <EditableInventoryItem key={item.id} item={item} isDraft={isDraft} inspectionId={inspection.id} inspectionType={inspection.type}  staffTools />
              ))}
            </div>
          )}

          {isDraft && (
            <>
              <h2 className="font-display font-600 text-lg text-ink mt-10">Add item</h2>
              <form action={addInspectionItem} className="mt-4 bg-white border border-line rounded-xl p-6 space-y-4 max-w-lg">
                <input type="hidden" name="inspectionId" value={inspection.id} />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-slate">Room</label>
                    <input name="room" required placeholder="Kitchen" className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
                  </div>
                  <div>
                    <label className="text-sm text-slate">Item</label>
                    <input name="itemName" required placeholder="Wall" className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
                  </div>
                </div>

                <div>
                  <label className="text-sm text-slate">Condition</label>
                  <select name="condition" className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal">
                    {CONDITION_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-sm text-slate">Notes (optional)</label>
                  <textarea
                    id="item-notes"
                    name="notes"
                    rows={2}
                    placeholder="Small hairline crack near the window."
                    className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal"
                  />
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    <VoiceInput targetId="item-notes" />
                    <AiPolishButton targetId="item-notes" context="Inspection item note" />
                  </div>
                </div>

                <button type="submit" className="bg-ink text-white px-5 py-2 rounded-full text-sm font-medium hover:bg-signal transition-colors">
                  Add item
                </button>
              </form>
            </>
          )}
        </>
      )}

      {evidence && <EvidenceCheck result={evidence} />}

      {isDraft && (
        <form action={completeInspection} className="mt-6">
          <input type="hidden" name="inspectionId" value={inspection.id} />
          <button type="submit" className="bg-verified text-white px-6 py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-opacity">
            Mark inspection complete
          </button>
        </form>
      )}

      {!isDraft && (
        <>
          {justCompleted === "1" && (
            <section className="mt-6 bg-verified/10 border border-verified/20 rounded-xl p-5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-verified/15 text-verified flex items-center justify-center shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
              <div>
                <p className="font-display font-600 text-ink">Nice work — inspection complete</p>
                <p className="text-sm text-slate mt-0.5">You can generate the report below whenever you're ready.</p>
              </div>
            </section>
          )}

          <AiSummaryBox inspectionId={inspection.id} existingSummary={inspection.aiSummary} />

          {isDraft && (
            <p className="mt-3 text-sm"><Link href={`/dashboard/inspections/${inspection.id}/walkthrough`} className="text-signal underline" data-testid="walkthrough-link">Build the item list by voice, room by room</Link></p>
          )}

          {inspection.type !== "check-in" && (
            <p className="mt-3 text-sm flex gap-4 flex-wrap">
              <Link href={`/dashboard/inspections/${inspection.id}/compare`} className="text-signal underline" data-testid="compare-link">Compare photos with check-in</Link>
              {inspection.type === "check-out" && <Link href={`/dashboard/inspections/${inspection.id}/deductions`} className="text-signal underline" data-testid="deductions-link">Draft deposit schedule</Link>}
            </p>
          )}

          <p className="mt-3 text-sm"><Link href={`/dashboard/inspections/${inspection.id}/translate`} className="text-slate underline hover:text-ink" data-testid="translate-link">Translate this report into another language</Link></p>

          <section className="mt-6 bg-white border border-line rounded-xl p-6">
            <h2 className="font-display font-600 text-lg text-ink">Final report</h2>
            {inspection.report?.pdfUrl ? (
              <div className="mt-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <a href={inspection.report.pdfUrl} target="_blank" rel="noreferrer" className="bg-ink text-white px-5 py-2 rounded-full text-sm font-medium hover:bg-signal transition-colors">
                    Download PDF report
                  </a>
                  <a href={inspection.report.pdfUrl} target="_blank" rel="noreferrer" className="border border-line text-ink px-5 py-2 rounded-full text-sm font-medium hover:border-ink transition-colors">
                    🖨 Print report
                  </a>
                  <form action={deleteReport}>
                    <input type="hidden" name="inspectionId" value={inspection.id} />
                    <ConfirmSubmitButton confirmMessage="Delete this report? You can generate a new one afterwards." className="text-xs text-red-600 hover:text-red-700 underline">
                      Delete report
                    </ConfirmSubmitButton>
                  </form>
                </div>
                <p className="text-xs text-slate mt-2">
                  Generated {new Date(inspection.report.generatedAt).toLocaleString()} · shareable link, no login required. Opening the PDF
                  and pressing <span className="font-medium">⌘P</span> (or your browser's print icon) prints it directly.
                </p>
                {reportIsStale(inspection.report.generatedAt, inspection.completedDate) && (
                  <p className="text-sm mt-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2" data-testid="report-stale">
                    You've edited this inspection since this report was made, so it doesn't show your changes yet. Click <span className="font-medium">Regenerate report</span> below to include them, then send it again if the earlier one has already gone out.
                  </p>
                )}
                {promptSendUpdated && lastSentAt && (
                  <p className="text-sm mt-3 rounded-lg border border-signal/40 bg-signal/10 text-ink px-3 py-2" data-testid="send-updated">
                    This report was updated after it was last sent on {formatDate(lastSentAt)}. The people who received it still have the earlier version. Use <span className="font-medium">Send report</span> below to send them the updated one.
                  </p>
                )}
                <SendReportForm
                  inspectionId={inspection.id}
                  suggestions={emailSuggestions}
                  initialRecipients={sendRecipients}
                  defaultSubject={`${inspectionTypeDisplayName(inspection.type)} — ${inspection.property.address}`}
                  reportFileName={`${reportTitle(inspection.template?.name || `${inspection.type} inspection report`, inspection.type).replace(/[^a-z0-9]+/gi, "-")}.pdf`}
                  inspectionTypeLabel={inspectionTypeDisplayName(inspection.type)}
                  propertyAddress={inspection.property.address}
                />

                {existingAcknowledgements.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-line space-y-1.5">
                    <p className="text-xs text-slate mb-1">Confirmation status:</p>
                    {existingAcknowledgements.map((ack) => (
                      <div key={ack.id} className="flex items-center justify-between text-sm bg-paper rounded-lg px-3 py-2">
                        <span className="text-ink">
                          {ack.recipientName} <span className="text-slate">· {ack.recipientEmail}</span>
                        </span>
                        {ack.confirmedAt ? (
                          <span className="text-xs text-verified">✓ Confirmed {formatDate(ack.confirmedAt)}</span>
                        ) : (
                          <span className="text-xs text-signal">⏳ Sent {formatDate(ack.sentAt)}, awaiting confirmation</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate mt-2">No report generated yet.</p>
            )}
            <form action={generateReport} className="mt-4">
              <input type="hidden" name="inspectionId" value={inspection.id} />
              <button type="submit" className="border border-line text-ink px-5 py-2 rounded-full text-sm font-medium hover:border-ink transition-colors">
                {inspection.report?.pdfUrl ? "Regenerate report" : "Generate report"}
              </button>
            </form>
            {inspection.items.length > 0 && (
              <div className="mt-4 pt-4 border-t border-line">
                <p className="text-sm font-semibold text-ink">Inventory as a spreadsheet</p>
                <p className="text-xs text-slate mt-0.5 mb-2">The inventory items (room, item, condition, cleanliness, make, quantity, notes and photo count) as a CSV file that opens in Excel or Google Sheets.</p>
                <DownloadButton url={`/api/export/inventory?inspectionId=${encodeURIComponent(inspection.id)}`} label="Download inventory (CSV)" fallbackName="inventory.csv" />
              </div>
            )}
            {inspection.type === "check-out" && (
              <div className="mt-4 pt-4 border-t border-line">
                <p className="text-sm font-semibold text-ink">Deposit dispute pack</p>
                <p className="text-xs text-slate mt-0.5 mb-2">A PDF of this check-out set against its check-in, item by item, with the photographs, for use if the deposit is disputed.</p>
                <DisputePackButton inspectionId={inspection.id} />
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
