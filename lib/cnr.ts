/**
 * CNR (Case Number Record) helpers for the guided "Track in Court" flow.
 *
 * eCourts exposes no official public API and its search pages sit behind a
 * CAPTCHA, so LawBite does not auto-fetch live case status. Instead we
 * validate the CNR format locally and hand the user one-click links to the
 * official portals where they complete the lookup themselves.
 */

const CNR_PATTERN = /^[A-Z0-9]{16}$/;

/** Strip spaces/hyphens and uppercase, e.g. "mh-pu 01..." -> "MHPU01...". */
export function normalizeCnr(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** A CNR is exactly 16 alphanumeric characters. */
export function isValidCnr(input: string): boolean {
  return CNR_PATTERN.test(normalizeCnr(input));
}

/**
 * The last 4 characters of a CNR encode the filing year. Returns null when
 * the CNR is invalid or the year is implausible; shown only as a soft hint.
 */
export function filingYearFromCnr(input: string): number | null {
  const cnr = normalizeCnr(input);
  if (!CNR_PATTERN.test(cnr)) return null;
  const year = Number(cnr.slice(-4));
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(year) || year < 1950 || year > currentYear + 1) {
    return null;
  }
  return year;
}

export interface CourtStatusLink {
  id: string;
  label: string;
  href: string;
  description: string;
}

/** Official portals for looking up a case by CNR / party name. */
export const COURT_STATUS_LINKS: CourtStatusLink[] = [
  {
    id: "ecourts",
    label: "eCourts Case Status",
    href: "https://ecourts.gov.in",
    description:
      "District & taluka courts — search by CNR, case no. or party name.",
  },
  {
    id: "njdg",
    label: "National Judicial Data Grid",
    href: "https://njdg.ecourts.gov.in",
    description: "Pendency snapshot across courts by CNR or party name.",
  },
  {
    id: "sci",
    label: "Supreme Court of India",
    href: "https://main.sci.gov.in",
    description: "Apex court matters — open Case Status on the portal.",
  },
];

const CNR_STORAGE_KEY = "lawbite-case-cnrs";

function readCnrMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CNR_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    /* corrupted storage clears itself below */
  }
  return {};
}

/** CNR previously saved for a matter (per-device storage). */
export function getSavedCnr(matterId: string): string | null {
  const cnr = readCnrMap()[matterId];
  return typeof cnr === "string" && isValidCnr(cnr) ? cnr : null;
}

/** Persist (or with `cnr === null`, remove) the CNR saved for a matter. */
export function saveCnrForMatter(matterId: string, cnr: string | null): void {
  if (typeof window === "undefined") return;
  const map = readCnrMap();
  if (cnr === null) {
    delete map[matterId];
  } else {
    map[matterId] = normalizeCnr(cnr);
  }
  try {
    window.localStorage.setItem(CNR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* storage full or unavailable — CNR simply won't persist */
  }
}
