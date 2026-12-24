// Compliance is one place: certificates, licences, the licensing guide, council registers and licensing schemes. These are the pages that belong to it,
// so the sidebar and the phone's bottom bar can light up "Compliance" on any of them.
export const COMPLIANCE_PATHS = ["/dashboard/compliance", "/dashboard/licensing", "/dashboard/settings/registers", "/dashboard/settings/schemes"] as const;
export const inComplianceArea = (pathname: string) => COMPLIANCE_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
