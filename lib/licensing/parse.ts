import { LICENCE_TYPES } from "./rules";
import { COUNTRY_OPTIONS } from "./countries";

const iso = (v: FormDataEntryValue | null): Date | null | "bad" => {
  const t = String(v ?? "").trim();
  if (!t) return null;
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "bad";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1990 && +m[1] <= 2100 ? d : "bad";
};
const int = (v: FormDataEntryValue | null, min: number, max: number): number | null | "bad" => {
  const t = String(v ?? "").trim();
  if (!t) return null;
  if (!/^\d{1,4}$/.test(t)) return "bad";
  const n = parseInt(t, 10);
  return n >= min && n <= max ? n : "bad";
};
const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) || null;

export type LicenceData = {
  country: string | null; occupants: number | null; households: number | null; sharedFacilities: boolean; storeys: number | null; convertedBuilding: boolean;
  councilAdditionalScheme: boolean; councilSelectiveScheme: boolean;
  licenceType: string | null; licenceNumber: string | null; licenceAuthority: string | null; licenceStart: Date | null; licenceExpiry: Date | null; licenceMaxOccupants: number | null; licenceConditions: string | null;
  licenceApplicationDate: Date | null; licenceApplicationRef: string | null;
};

export function parseLicenceForm(fd: FormData): { ok: true; data: LicenceData } | { ok: false; error: string } {
  const country = text(fd.get("country"), 10);
  if (country && !COUNTRY_OPTIONS.some((o) => o.value === country)) return { ok: false, error: "Choose the country from the list." };
  const type = text(fd.get("licenceType"), 30);
  if (type && !(LICENCE_TYPES as string[]).includes(type)) return { ok: false, error: "Choose the licence type from the list." };
  const occupants = int(fd.get("occupants"), 0, 500), households = int(fd.get("households"), 1, 100), storeys = int(fd.get("storeys"), 1, 100), maxOcc = int(fd.get("licenceMaxOccupants"), 1, 500);
  if (occupants === "bad") return { ok: false, error: "Number of people must be a whole number." };
  if (households === "bad") return { ok: false, error: "Number of households must be a whole number from 1." };
  if (storeys === "bad") return { ok: false, error: "Storeys must be a whole number from 1." };
  if (maxOcc === "bad") return { ok: false, error: "Maximum occupants on the licence must be a whole number from 1." };
  const start = iso(fd.get("licenceStart")), expiry = iso(fd.get("licenceExpiry"));
  if (start === "bad") return { ok: false, error: "Licence start date is not a valid date." };
  if (expiry === "bad") return { ok: false, error: "Licence expiry date is not a valid date." };
  if (start && expiry && expiry.getTime() < start.getTime()) return { ok: false, error: "The licence cannot expire before it starts." };
  const applied = iso(fd.get("licenceApplicationDate"));
  if (applied === "bad") return { ok: false, error: "Application date is not a valid date." };
  if (applied && applied.getTime() > Date.now() + 86400000) return { ok: false, error: "The application date cannot be in the future." };
  const on = (k: string) => fd.get(k) === "on";
  return { ok: true, data: { country, occupants, households, sharedFacilities: on("sharedFacilities"), storeys, convertedBuilding: on("convertedBuilding"), councilAdditionalScheme: on("councilAdditionalScheme"), councilSelectiveScheme: on("councilSelectiveScheme"), licenceType: type, licenceNumber: text(fd.get("licenceNumber"), 60), licenceAuthority: text(fd.get("licenceAuthority"), 120), licenceStart: start, licenceExpiry: expiry, licenceMaxOccupants: maxOcc, licenceConditions: text(fd.get("licenceConditions"), 1000), licenceApplicationDate: applied, licenceApplicationRef: text(fd.get("licenceApplicationRef"), 60) } };
}
