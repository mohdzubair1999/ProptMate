// The application, one step at a time, in plain words. Every council has its own portal and form, so these steps describe what nearly all of them
// ask for and never claim a council-specific screen. Guidance only.
export type StepIcon = "docs" | "browser" | "user" | "house" | "upload" | "card" | "check" | "certificate";
export type ApplyStep = { n: number; icon: StepIcon; title: string; text: string };

export function applySteps(p: { council: string | null; type: string; label: string; fee?: string | null }): ApplyStep[] {
  const c = (p.council ?? "").trim() || "your council";
  const selective = p.type === "selective";
  return [
    { n: 1, icon: "docs", title: "Get your papers together", text: "Use the checklist below. Your gas, electrical and energy certificates are kept on the property's page in ProptMate, so you can find them quickly." },
    { n: 2, icon: "browser", title: `Open ${c}'s application page`, text: `Use the first button above. ${c} runs the application. If you start from GOV.UK instead, choose your council and it hands you on to the same place.` },
    { n: 3, icon: "user", title: "Make an account and start a new application", text: `Most councils ask you to make a free account on their licensing page. Choose “${p.label}” and “new application” (renewal is for a licence you already hold).` },
    { n: 4, icon: "house", title: "Fill in the property details", text: selective
      ? "The address, who owns and manages the property, and the type of tenancy. Have the owner's and manager's names and addresses to hand."
      : "How many people and households live there, the bedrooms and their sizes, and the shared kitchens, bathrooms and toilets. Your ProptMate floor plan has the room sizes." },
    { n: 5, icon: "upload", title: "Upload your documents", text: "Photos or PDFs of the certificates and forms are usually fine. Check each file opens before you send it." },
    { n: 6, icon: "card", title: "Pay the fee", text: `${p.fee ? `${c} lists its fee as ${p.fee}. ` : "The fee is set by each council. "}Some take it in two parts: one when you apply and one when the licence is approved. Keep the receipt.` },
    { n: 7, icon: "check", title: "The council checks it", text: "It may ask questions or visit the property. This can take a few weeks, so it is best to apply early." },
    { n: 8, icon: "certificate", title: "Record your licence in ProptMate", text: "When you apply, add the date and reference on the property's page and it shows as “Application sent”. When the licence arrives, add its number and end date so ProptMate can remind you before it ends." },
  ];
}
