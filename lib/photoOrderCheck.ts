// The safety check after a batch of photos is sent: did the server store them in the order they were chosen?
// The phone remembers, for every photo it sent, its id and its place in the order (its stamp). The server says what it stored. This compares the two,
// names any photo that did not arrive, and says exactly which photos to put right. Pure, so every case is tested.

export type Expected = { clientId: string; stamp: number };
export type Stored = { id: string; clientId: string | null; timestamp: number };
export type OrderCheck = {
  saved: number; // how many of the expected photos are stored
  missing: string[]; // clientIds that were not found
  orderCorrect: boolean; // the stored photos, sorted the way every screen sorts them, are in the chosen order
  repairs: { id: string; stamp: number }[]; // when the order is wrong: each stored photo and the place it belongs in
};

const byStored = (a: Stored, b: Stored) => a.timestamp - b.timestamp || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function checkOrder(expected: Expected[], stored: Stored[]): OrderCheck {
  const want = [...expected].sort((a, b) => a.stamp - b.stamp);
  const byClient = new Map<string, Stored>();
  for (const s of stored) if (s.clientId && !byClient.has(s.clientId)) byClient.set(s.clientId, s);
  const present = want.filter((e) => byClient.has(e.clientId));
  const missing = want.filter((e) => !byClient.has(e.clientId)).map((e) => e.clientId);
  const shown = present.map((e) => byClient.get(e.clientId)!).sort(byStored).map((s) => s.id);
  const intended = present.map((e) => byClient.get(e.clientId)!.id);
  const orderCorrect = shown.length === intended.length && shown.every((id, i) => id === intended[i]);
  // every stored photo whose stamp is not the one it was given when chosen is put back to that stamp
  const repairs = orderCorrect ? [] : present.filter((e) => byClient.get(e.clientId)!.timestamp !== e.stamp).map((e) => ({ id: byClient.get(e.clientId)!.id, stamp: e.stamp }));
  return { saved: present.length, missing, orderCorrect, repairs };
}

// The words shown to the person afterwards.
export function orderMessage(c: { saved: number; missing: number[]; repaired: number; unchecked?: boolean }): { tone: "ok" | "fixed" | "problem"; text: string } {
  const nums = c.missing.join(", ");
  if (c.missing.length) return { tone: "problem", text: `${c.saved} saved in your order. Photo${c.missing.length > 1 ? "s" : ""} ${nums} did not save: choose ${c.missing.length > 1 ? "them" : "it"} again.` };
  if (c.unchecked) return { tone: "ok", text: `${c.saved} photo${c.saved === 1 ? "" : "s"} saved.` };
  if (c.repaired > 0) return { tone: "fixed", text: `✓ ${c.saved} photos saved. They arrived out of order, so the order was corrected to match your selection.` };
  return { tone: "ok", text: `✓ ${c.saved} photo${c.saved === 1 ? "" : "s"} saved in the order you chose${c.saved > 1 ? ` (1 to ${c.saved})` : ""}.` };
}
