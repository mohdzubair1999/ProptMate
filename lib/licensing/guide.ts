// The plain-English licensing guide. Written for a person who is not a lawyer, in calm words. These are the stable rules, checked against GOV.UK and
// councils' own pages in December 2026. Councils set their own schemes and fees, so each section points back to the council as the final word.
// GUIDANCE ONLY, not legal advice.

export const GUIDE_CHECKED = "December 2026";
export type Nation = "england" | "wales" | "scotland" | "ni" | "all";
export type GuideSection = { id: string; title: string; nations: Nation[]; lead: string; points: string[]; link?: { label: string; href: string } };

export const GUIDE: GuideSection[] = [
  { id: "hmo", title: "What counts as an HMO?", nations: ["england", "wales"], lead: "HMO means house in multiple occupation: a home shared by people who are not one household.",
    points: ["In England and Wales it is an HMO when at least 3 tenants live there, forming more than one household, and they share a toilet, bathroom or kitchen.", "A household is a family, or one person living alone. Three unrelated friends are three households; a couple and their child are one.", "Being an HMO does not always mean needing a licence. That depends on the number of people and on your council's schemes."],
    link: { label: "GOV.UK: HMOs", href: "https://www.gov.uk/renting-out-a-property/houses-in-multiple-occupation-hmo" } },
  { id: "mandatory", title: "Mandatory HMO licence", nations: ["england", "wales"], lead: "The national rule: the larger shared houses always need a licence.",
    points: ["Needed when 5 or more people from 2 or more households share facilities.", "In England this applies to any number of storeys since 1 October 2018. Wales still looks at the number of storeys, so ask the council.", "Some buildings are exempt, for example ones the council or a housing association manages. The council can tell you."],
    link: { label: "GOV.UK: apply for an HMO licence", href: "https://www.gov.uk/house-in-multiple-occupation-licence" } },
  { id: "additional", title: "Additional licensing", nations: ["england"], lead: "A council can choose to license smaller shared houses too.",
    points: ["It usually covers shared houses of 3 or 4 people from 2 or more households.", "Only some councils run one, and only for the areas they choose. There is no national list, which is why ProptMate asks you to note the ones you find (Settings, Licensing schemes).", "If your council has one and your property is covered, it is licensed in the same way as a mandatory one."] },
  { id: "selective", title: "Selective licensing", nations: ["england"], lead: "Some councils license most private rentals in chosen areas, not only shared houses.",
    points: ["A council can set up a scheme for an area for up to 5 years, after a consultation of at least 10 weeks.", "Since 23 December 2024 a council no longer needs the government's approval, however large the scheme is.", "A new scheme is announced before it starts, so there is usually time to apply. ProptMate shows schemes you have noted for the council or ward under 'The area around this address'."],
    link: { label: "GOV.UK: selective licensing guide", href: "https://www.gov.uk/government/publications/selective-licensing-in-the-private-rented-sector-a-guide-for-local-authorities" } },
  { id: "scotland", title: "Scotland", nations: ["scotland"], lead: "Scotland has its own system.",
    points: ["Every HMO needs a licence from the council, starting from 3 unrelated people sharing. There is no larger 'mandatory' tier.", "Private landlords must also be on the landlord register.", "The exact family test is in the Housing (Scotland) Act 2006, so check with the council for a borderline household."],
    link: { label: "mygov.scot: HMO licence", href: "https://www.mygov.scot/landlord-hmo-licence" } },
  { id: "wales", title: "Wales", nations: ["wales"], lead: "Wales adds a national register.",
    points: ["Every private landlord in Wales registers with Rent Smart Wales. A landlord who lets or manages the property themselves must also be licensed.", "HMO licences still come from the council, on top of that."] },
  { id: "ni", title: "Northern Ireland", nations: ["ni"], lead: "Northern Ireland also has its own rules.",
    points: ["An HMO is 3 or more people forming more than two households, and every HMO needs a licence from the council.", "Private landlords must also be registered."] },
  { id: "without", title: "If a property needs a licence and has none", nations: ["england", "wales"], lead: "It is a serious matter, but there is a clear way to put it right.",
    points: ["Letting a licensable property without a licence is an offence. The council can issue a civil penalty of up to £30,000, or prosecute and the court can set an unlimited fine.", "Tenants, or the council, can ask for a rent repayment order of up to 12 months' rent.", "If you think one is needed, the best step is to apply now. Councils generally want properties to be licensed and safe, and ProptMate keeps your documents together for the application."] },
  { id: "length", title: "How long a licence lasts, and when to renew", nations: ["england", "wales"], lead: "Up to 5 years, then it needs renewing.",
    points: ["A licence is for one property and lasts up to 5 years. A council can grant less if there are concerns.", "Apply to renew before the old one ends. Many councils suggest at least 2 months before.", "ProptMate reminds you at 90 and 30 days, and lists every licence's end date under 'Coming up: the next 12 months'."] },
  { id: "rooms", title: "Minimum bedroom sizes (England)", nations: ["england"], lead: "A licensed HMO cannot use a bedroom smaller than the national minimum.",
    points: ["6.51 m² for one person aged 10 or over.", "10.22 m² for two people aged 10 or over.", "4.64 m² for one child under 10.", "A council can set larger sizes, and a room under the minimum cannot be used for sleeping. ProptMate checks the rooms you draw on a floor plan against these."] },
  { id: "planning", title: "Planning rules are separate", nations: ["england", "wales"], lead: "A licence and planning permission are two different things.",
    points: ["Some areas have an Article 4 direction, which means planning permission is needed to change a home into a small HMO.", "Conservation areas and listed buildings add their own rules for building works.", "ProptMate shows these under 'The area around this address' when it can check them."] },
  { id: "ready", title: "What to have ready", nations: ["all"], lead: "Councils usually ask for the same documents.",
    points: ["Gas safety certificate (within 12 months) and electrical report, EICR (within 5 years).", "Energy certificate (EPC), smoke and carbon monoxide alarm records, and fire safety certificates where there is a fire alarm system.", "A floor plan with room sizes and uses, who the licence holder and manager are, and a tenancy agreement with house rules.", "Each property page has a 'Ready to apply or renew?' checklist that tracks these for you."] },
];

export type Term = { term: string; plain: string };
export const GLOSSARY: Term[] = [
  { term: "HMO", plain: "House in multiple occupation: a home shared by people from more than one household who share a toilet, bathroom or kitchen." },
  { term: "Household", plain: "One person living alone, or a family (including partners and relatives living together)." },
  { term: "Licence holder", plain: "The person the council licenses. Usually the owner or the person who controls the rent." },
  { term: "Manager", plain: "The person who looks after the property day to day. It can be the same person as the licence holder." },
  { term: "Mandatory licence", plain: "The national licence for HMOs with 5 or more people from 2 or more households." },
  { term: "Additional licence", plain: "A licence some councils require for smaller shared houses, often 3 or 4 people." },
  { term: "Selective licence", plain: "A licence some councils require for most private rentals in chosen areas." },
  { term: "Designation", plain: "The council's decision to start a scheme in an area. It is announced before it begins." },
  { term: "Ward", plain: "The small local area a councillor represents. Schemes are often set ward by ward." },
  { term: "Article 4 direction", plain: "A planning rule in some areas: permission is needed to turn a home into a small HMO." },
  { term: "Civil penalty", plain: "A fine from the council, up to £30,000, instead of going to court." },
  { term: "Rent repayment order", plain: "An order for a landlord to repay up to 12 months' rent when a property that needed a licence had none." },
  { term: "EICR", plain: "Electrical Installation Condition Report: the 5-yearly electrical safety check." },
  { term: "EPC", plain: "Energy Performance Certificate: rates a property's energy efficiency from A to G." },
];

export const NATION_LABELS: Record<Nation, string> = { england: "England", wales: "Wales", scotland: "Scotland", ni: "Northern Ireland", all: "Everywhere" };
export const sectionsFor = (n: Nation | null): GuideSection[] => (n ? GUIDE.filter((s) => s.nations.includes(n) || s.nations.includes("all")) : GUIDE);

// Which guide section explains a licence type on the licence check
export const GUIDE_ANCHOR: Record<string, string> = {
  "Mandatory HMO licence": "mandatory", "Additional HMO licence": "additional", "Selective licence": "selective", "Scottish HMO licence": "scotland",
  "Northern Ireland HMO licence": "ni", "Section 257 HMO (converted building)": "mandatory", "Other licence or registration": "hmo",
};
