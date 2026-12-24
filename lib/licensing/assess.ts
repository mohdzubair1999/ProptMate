import { licenceStatus, assessRequirements } from "./rules";
import { nationOf } from "./countries";
import { applyApplication } from "./advanced";

// shared by the page: the requirements and status for a stored property
export function assess(p: { country: string | null; occupants: number | null; households: number | null; sharedFacilities: boolean; storeys: number | null; convertedBuilding: boolean; councilAdditionalScheme: boolean; councilSelectiveScheme: boolean; type: string; licenceType: string | null; licenceNumber: string | null; licenceStart: Date | null; licenceExpiry: Date | null; licenceApplicationDate?: Date | null }) {
  const reqs = assessRequirements({ nation: nationOf(p.country), occupants: p.occupants, households: p.households, sharedFacilities: p.sharedFacilities, storeys: p.storeys, convertedBuilding: p.convertedBuilding, councilAdditionalScheme: p.councilAdditionalScheme, councilSelectiveScheme: p.councilSelectiveScheme, isHmoType: p.type === "hmo" });
  return { reqs, status: applyApplication(licenceStatus({ type: p.licenceType, number: p.licenceNumber, start: p.licenceStart, expiry: p.licenceExpiry }, reqs), p.licenceApplicationDate) };
}
