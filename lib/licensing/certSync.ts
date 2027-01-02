import { assess } from "./assess";
import { nationOf } from "./countries";
import type { LicenceType } from "./rules";

// A licence certificate uploaded under Compliance is the best evidence of what a property holds. This works out what to copy onto the
// property's licence record, so nobody has to type the same dates twice. It never overwrites a later expiry with an earlier one.
type Doc = { type: string; certificateNumber: string | null; issuingBody: string | null; issueDate: Date | null; expiryDate: Date | null };
type Prop = { country: string | null; occupants: number | null; households: number | null; sharedFacilities: boolean; storeys: number | null; convertedBuilding: boolean; councilAdditionalScheme: boolean; councilSelectiveScheme: boolean; licenceType: string | null; licenceNumber: string | null; licenceStart: Date | null; licenceExpiry: Date | null; licenceAuthority: string | null };

export type LicenceUpdate = { licenceType: string; licenceNumber: string | null; licenceAuthority: string | null; licenceStart: Date | null; licenceExpiry: Date; licenceSource: "document"; licenceReminderStage: 0 };

export function licenceFromCertificate(doc: Doc, p: Prop): LicenceUpdate | null {
  if (doc.type !== "HMO_LICENCE" && doc.type !== "SELECTIVE_LICENCE") return null;
  if (!doc.expiryDate || Number.isNaN(doc.expiryDate.getTime())) return null;
  if (p.licenceExpiry && doc.expiryDate.getTime() <= p.licenceExpiry.getTime()) return null; // an older or same certificate adds nothing
  let type = p.licenceType;
  if (!type) {
    if (doc.type === "SELECTIVE_LICENCE") type = "selective";
    else {
      const nation = nationOf(p.country);
      if (nation === "scotland") type = "scottish_hmo";
      else if (nation === "ni") type = "ni_hmo";
      else type = assess(p as any).reqs.some((r) => r.type === "mandatory_hmo" && r.level === "required") ? "mandatory_hmo" : "additional_hmo";
    }
  }
  return { licenceType: type as LicenceType, licenceNumber: doc.certificateNumber ?? p.licenceNumber, licenceAuthority: doc.issuingBody ?? p.licenceAuthority, licenceStart: doc.issueDate ?? p.licenceStart, licenceExpiry: doc.expiryDate, licenceSource: "document", licenceReminderStage: 0 };
}
