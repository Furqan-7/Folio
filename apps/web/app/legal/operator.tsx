/**
 * Facts only the business can supply. Until they are filled in, the legal pages show a visible
 * fill-in marker instead of a made-up value. Fill these before launch, then have a lawyer review.
 */
export const OPERATOR = {
  legalName: null as string | null,
  address: null as string | null,
  supportEmail: null as string | null,
  privacyEmail: null as string | null,
  copyrightEmail: null as string | null,
  grievanceOfficer: null as string | null,
  governingCity: null as string | null,
  dataRegion: null as string | null,
  emailProvider: null as string | null,
};

const LABELS: Record<keyof typeof OPERATOR, string> = {
  legalName: "legal entity name",
  address: "registered address",
  supportEmail: "support email",
  privacyEmail: "privacy email",
  copyrightEmail: "copyright email",
  grievanceOfficer: "Grievance Officer's name",
  governingCity: "city for courts",
  dataRegion: "data storage region",
  emailProvider: "email provider",
};

/** Shows the operator's value, or a dashed "to fill" marker when it hasn't been set yet. */
export function Op({ k }: { k: keyof typeof OPERATOR }) {
  const v = OPERATOR[k];
  if (v) return k.endsWith("Email") ? <a href={`mailto:${v}`}>{v}</a> : <>{v}</>;
  return (
    <span className="rounded-[4px] border border-dashed border-[#555] px-1.5 font-mono text-[12px] text-[#d6d6d6]" title="To be filled in before launch">
      {LABELS[k]}
    </span>
  );
}
