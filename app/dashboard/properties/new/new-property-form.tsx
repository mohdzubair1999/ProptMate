"use client";

import { COUNTRY_OPTIONS } from "@/lib/licensing/countries";
import { useActionState, useEffect, useRef, useState } from "react";
import { createProperty } from "@/lib/actions/properties";
import PropertyClientFields from "../property-client-fields";
import LookupPanel from "./lookup-panel";
import AddressFinder from "@/components/AddressFinder";

const BLANK = { address: "", city: "", postcode: "", bedrooms: "", type: "flat", landlordName: "", landlordAddress: "", notes: "" };

export default function NewPropertyForm({ clients = [], start }: { clients?: { id: string; name: string; address: string | null }[]; start?: { address: string; postcode: string; country: string } }) {
  const [state, formAction, pending] = useActionState(createProperty, {});
  // Controlled, deliberately - see AddTeamMemberForm for why: an uncontrolled field gets wiped
  // by React itself after a failed submission, and a property's address and notes are exactly
  // the kind of thing nobody wants to have to retype.
  const [fields, setFields] = useState({ ...BLANK, ...(start?.address ? { address: start.address } : {}), ...(start?.postcode ? { postcode: start.postcode } : {}) });
  const [country, setCountry] = useState(start?.country && COUNTRY_OPTIONS.some((o) => o.value === start.country) ? start.country : "GB-ENG");
  const set = (key: keyof typeof BLANK) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setFields((f) => ({ ...f, [key]: e.target.value }));

  // React 19 resets a <select>'s DOM value to its native default (its first option) after every
  // action submission, even when controlled - unlike a plain text input, which survives fine on
  // its own. Re-assert the real value once the submission settles.
  const typeRef = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (!pending && typeRef.current && typeRef.current.value !== fields.type) typeRef.current.value = fields.type;
  }, [pending, fields.type]);

  return (
    <form action={formAction} className="mt-8 space-y-4">
      <AddressFinder onPick={(p) => setFields((f) => ({ ...f, address: p.address || f.address, postcode: p.postcode || f.postcode, city: p.town ? p.town.replace(/\b(\w)(\w*)/g, (_, a, b) => a.toUpperCase() + b.toLowerCase()) : f.city }))} />
      <div>
        <label className="text-sm text-slate">Address</label>
        <input name="address" required placeholder="12 Baker Street" value={fields.address} onChange={set("address")} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-sm text-slate">City / Town <span className="text-signal">*</span></label>
          <input name="city" required placeholder="London" value={fields.city} onChange={set("city")} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
        </div>
        <div>
          <label className="text-sm text-slate">Postcode <span className="text-signal">*</span></label>
          <input name="postcode" required placeholder="NW1 6XE" value={fields.postcode} onChange={set("postcode")} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-sm text-slate">Type</label>
          <select name="type" value={fields.type} onChange={set("type")} ref={typeRef} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal">
            <option value="flat">Flat / Apartment</option>
            <option value="house">House</option>
            <option value="studio">Studio</option>
            <option value="room">Room</option>
            <option value="hmo">HMO</option>
            <option value="commercial">Commercial</option>
          </select>
        </div>
        <div>
          <label className="text-sm text-slate">Bedrooms (optional)</label>
          <input name="bedrooms" type="number" min="0" placeholder="2" value={fields.bedrooms} onChange={set("bedrooms")} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
        </div>
      </div>
      <LookupPanel address={fields.address} postcode={fields.postcode} country={country} setCountry={setCountry} onFound={(l) => {
        if (l.country) setCountry(l.country);
        setFields((f) => ({ ...f, city: f.city || l.city || "", postcode: f.postcode || l.postcode || "" }));
      }} />
      <PropertyClientFields clients={clients} />
      <div>
        <label className="text-sm text-slate">Notes (optional)</label>
        <textarea name="notes" rows={3} value={fields.notes} onChange={set("notes")} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
      </div>
      {state?.error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{state.error}</p>}
      <button type="submit" disabled={pending} className="bg-signal text-white px-6 py-2.5 rounded-full text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
        {pending ? "Saving…" : "Save property"}
      </button>
    </form>
  );
}
