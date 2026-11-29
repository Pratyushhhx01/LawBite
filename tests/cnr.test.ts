import { describe, expect, it } from "vitest";
import {
  COURT_STATUS_LINKS,
  filingYearFromCnr,
  getSavedCnr,
  isValidCnr,
  listSavedCnrs,
  normalizeCnr,
  saveCnrForMatter,
} from "@/lib/cnr";

describe("CNR helpers", () => {
  it("normalizes case, spaces and hyphens", () => {
    expect(normalizeCnr("mh-pu 010012342023")).toBe("MHPU010012342023");
  });

  it("accepts exactly 16 alphanumeric characters", () => {
    expect(isValidCnr("MHPU010012342023")).toBe(true);
    expect(isValidCnr("MHPU01001234202")).toBe(false);
    expect(isValidCnr("MHPU0100123420234")).toBe(false);
    expect(isValidCnr("MHPU01001234202!")).toBe(false);
    expect(isValidCnr("")).toBe(false);
  });

  it("reads the filing year from the last 4 characters", () => {
    expect(filingYearFromCnr("MHPU010012342023")).toBe(2023);
    expect(filingYearFromCnr("too-short")).toBeNull();
    expect(filingYearFromCnr("MHPU01001234ABCD")).toBeNull();
  });

  it("links only to the official eCourts portal", () => {
    expect(COURT_STATUS_LINKS).toHaveLength(1);
    const hrefs = COURT_STATUS_LINKS.map((l) => l.href);
    expect(hrefs).toContain("https://ecourts.gov.in");
    for (const href of hrefs) {
      expect(href.startsWith("https://")).toBe(true);
    }
  });

  it("storage helpers no-op safely outside a browser", () => {
    // No window/localStorage under vitest node env: reads yield nothing,
    // writes must not throw.
    expect(listSavedCnrs()).toEqual({});
    expect(getSavedCnr("any-matter")).toBeNull();
    expect(() =>
      saveCnrForMatter("any-matter", "MHPU010012342023"),
    ).not.toThrow();
    expect(() => saveCnrForMatter("any-matter", null)).not.toThrow();
  });
});
