// What the public site says the product does. Every line here is something the app really does today; add a line only when the feature ships.
export type Feature = { title: string; detail: string };
export type FeatureGroup = { id: string; eyebrow: string; title: string; intro: string; items: Feature[] };

export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    id: "inspect",
    eyebrow: "Inspect",
    title: "Walk it once. Get everything down.",
    intro: "Room-by-room inspections that work on any device, with or without a signal.",
    items: [
      { title: "Room-by-room inspections", detail: "Check-in, check-out, mid-term, HMO, legionella and maintenance inspections, each with photos, condition and notes per item." },
      { title: "Voice-narrated inspections", detail: "Speak as you walk. What you say is routed to the right room and item, and anything unclear is flagged for you to confirm." },
      { title: "AI photo analysis", detail: "A careful, hedged description of what the photo shows. When it could go either way, it asks you instead of guessing." },
      { title: "Check-in against check-out", detail: "Photos and conditions side by side for every item, so the change between visits is plain to see." },
      { title: "Walk-through mode", detail: "A guided pass through the property that keeps you in order and leaves nothing out." },
      { title: "Draw plans with a pencil", detail: "On a tablet, draw the room outline with a stylus. It is straightened, squared up and measured for you, and your palm is ignored." },
      { title: "To-scale floor plans", detail: "Real measurements and angles, with custom wall shapes for bay windows and alcoves, exportable as a plan sheet." },
      { title: "Condition timeline", detail: "See how one item changes across every inspection over time, not just a single snapshot." },
      { title: "Works offline", detail: "Save your day before you leave and carry on inspecting where there is no signal. It syncs when you are back." },
    ],
  },
  {
    id: "licensing",
    eyebrow: "Licensing",
    title: "Type an address. Know where you stand.",
    intro: "Property details, the licence the property needs, and whether the one you hold is valid, in one calm place.",
    items: [
      { title: "Address lookup", detail: "Council, nation, energy rating, floor area and sold prices filled in from public sources the moment you enter an address." },
      { title: "What licence applies", detail: "Mandatory HMO, additional and selective licensing, and Section 257 converted-block flats, with the reason shown in plain words." },
      { title: "Is it valid?", detail: "Every licence is shown as in order, renew soon, needs renewing or check needed, with the one next step." },
      { title: "All of the UK", detail: "England, Wales (Rent Smart Wales), Scotland and Northern Ireland each follow their own rules." },
      { title: "Council registers", detail: "Add any council's public licence register as a CSV or Excel file or a web address, and addresses are checked against it automatically." },
      { title: "Gentle renewal reminders", detail: "A quiet note at 90 days, 30 days and at expiry. Each one is sent once, with what to do next." },
      { title: "Landlord register and council tax", detail: "England's new landlord register for each property: its region, when registration opens, the deadline and days left. Wales, Scotland and Northern Ireland link to their own registers, and you can note the council tax band." },
      { title: "Area check", detail: "For each address: the ward, constituency and parish, planning designations such as conservation areas and flood zones, and police-reported incidents nearby, all from public data." },
      { title: "Licences coming up", detail: "Note a council's new or ending licensing scheme once, and every property in that council and ward is told, calmly, how many days are left." },
      { title: "How to apply, step by step", detail: "The council's own application page comes first, GOV.UK second, with eight illustrated steps from your papers to recording the licence." },
      { title: "Licensing guide in plain words", detail: "What each licence means, who needs one, what it costs to get wrong and how long it lasts, with a glossary. Guidance only, and the council has the final say." },
      { title: "Ready to apply?", detail: "A checklist of the documents a licence application usually needs, ticked off from what you already hold." },
      { title: "Over-occupancy notice", detail: "If more people are recorded than the licence allows, you are told before the next tenancy starts." },
    ],
  },
  {
    id: "deposits",
    eyebrow: "Deposits and disputes",
    title: "Settle it fairly, with evidence.",
    intro: "From fair wear and tear to a finished dispute pack, built from what you actually recorded.",
    items: [
      { title: "Dispute-risk scoring", detail: "Each item is classed as fair wear and tear, tenant responsibility or unclear, before a deposit dispute is ever raised." },
      { title: "Deposit estimator", detail: "Costs from your own price list, adjusted for age and expected lifespan, with a schedule you can send." },
      { title: "Dispute pack", detail: "One PDF with the evidence for each deduction: check-in, check-out, photos and costs." },
      { title: "Tenancy-end automation", detail: "Check-out reminders go out ahead of time, so the end of a tenancy never sneaks up on you." },
      { title: "Branded PDF reports", detail: "Reports carry your agency's branding and go out signed and dated." },
      { title: "Tenant issue reports", detail: "A QR code in each property lets tenants report a problem with photos, straight into your list." },
    ],
  },
  {
    id: "operate",
    eyebrow: "Run the business",
    title: "A whole portfolio, without the spreadsheet.",
    intro: "Plan the day, keep compliance in date, and share the right things with the right people.",
    items: [
      { title: "Route planner and My day", detail: "Your inspections for the day in a sensible order, with an offline copy you can save." },
      { title: "Compliance tracking", detail: "Gas, electrical, EPC and other certificates tracked with expiry alerts, read from the document for you." },
      { title: "Day-ahead texts", detail: "An optional SMS the evening before, with tomorrow's appointments." },
      { title: "Team and roles", detail: "Admin, Manager and Inspector roles, each seeing only what they should." },
      { title: "Client portal", detail: "Landlords and clients get their own view of their properties and reports." },
      { title: "Bulk import and export", detail: "Bring properties in from a spreadsheet and take all your data out whenever you like." },
      { title: "Public API", detail: "Keys you create and revoke yourself, to connect ProptMate to your other tools." },
      { title: "Plan sync and billing", detail: "Monthly plans with a free trial, managed in the app." },
    ],
  },
  {
    id: "everywhere",
    eyebrow: "Everywhere",
    title: "Built for the UK, ready for Europe.",
    intro: "Work in your language and your currency, wherever the property is.",
    items: [
      { title: "Menus and pages in your language", detail: "Pick a language and the whole app is translated, with a button to see the original at any time." },
      { title: "Reports in other languages", detail: "Translate a finished report for a tenant who reads another language." },
      { title: "Your currency", detail: "Prices, deposit schedules and dispute packs in pounds, euros and other currencies." },
      { title: "Metric throughout", detail: "Floor areas and measurements in square metres." },
      { title: "European signposts", detail: "For properties outside the UK, a pointer to the right local authority and the rule to confirm." },
    ],
  },
  {
    id: "security",
    eyebrow: "Trust",
    title: "Careful with what you hand us.",
    intro: "Security and records you can stand behind.",
    items: [
      { title: "Two-factor sign-in", detail: "Protect every account with a second step, with a gentle nudge to turn it on." },
      { title: "Audit log", detail: "Who changed what and when, kept for every company." },
      { title: "Strong password rules", detail: "Passwords are checked at sign-up and when changed." },
      { title: "AI guardrails", detail: "What the AI returns is checked, and text from photos and documents is never treated as an instruction." },
      { title: "Rate limiting and page protection", detail: "Limits on repeated requests, and a content security policy reported before it is enforced." },
      { title: "Your data stays yours", detail: "Each company sees only its own records, and you can export everything." },
    ],
  },
];

export const FEATURE_COUNT = FEATURE_GROUPS.reduce((n, g) => n + g.items.length, 0);

export const FOOTER_LINKS: { href: string; label: string }[] = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/download", label: "Download" },
  { href: "/about", label: "About" },
  { href: "/help", label: "Help & Tutorials" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/cookies", label: "Cookie Policy" },
];
