import { describe, expect, it } from "vitest";
import {
  COURT_STATUS_LINKS,
  filingYearFromCnr,
  isValidCnr,
  normalizeCnr,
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

  it("links only to official court portals", () => {
    const hrefs = COURT_STATUS_LINKS.map((l) => l.href);
    expect(hrefs).toContain("https://ecourts.gov.in");
    expect(hrefs).toContain("https://njdg.ecourts.gov.in");
    expect(hrefs).toContain("https://main.sci.gov.in");
    for (const href of hrefs) {
      expect(href.startsWith("https://")).toBe(true);
    }
  });
});
