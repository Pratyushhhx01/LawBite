# ADR-006: Guided CNR Tracking Without Scraping Court Portals

## Status

Accepted

## Context

Litigants routinely ask LawBite about *their own live case* ("my land dispute is pending in the district court — what is its status?"). The natural product answer is a "track this case" feature keyed on the 16-character CNR (Case Number Record) printed on every order sheet.

There is no official public eCourts API. The eCourts/NJDG search pages sit behind a CAPTCHA, and automated access violates their terms of use. Three integration paths exist:

1. **Scrape eCourts/NJDG directly.** Technically possible, but it means fighting CAPTCHAs, breaking on every portal redesign, risking IP blocks, and operating in a legal grey zone for a product whose entire brand is *verifiable, compliant* legal tech.
2. **Pay a third-party aggregator** for eCourts-derived data. This trades engineering effort for vendor dependence: per-hit pricing, uneven district coverage, polling lag behind the court file, and a data-licensing review we have not done.
3. **Guide the lookup instead of performing it.** Validate the CNR locally, hand the user one-click deep links to the official portals (where *they* clear the CAPTCHA), persist the CNR per matter, and nudge re-checks through the existing reminders system.

## Decision

We ship option 3 as `CourtTrackerCard` + `lib/cnr.ts`:

- **CNR is validated client-side** (`/^[A-Z0-9]{16}$/` after stripping spaces/hyphens/uppercase folding). A filing-year hint is derived from the last four characters as a soft sanity check only.
- **Exactly one outbound action: eCourts Case Status** (`https://ecourts.gov.in`). No scraper, no vendor SDK, no new backend route, no new database column.
- **Persistence is per-device `localStorage`** (`lawbite-case-cnrs` map), not a server column: a CNR preference does not justify a schema migration, and it keeps additional identifiers off our servers by default.
- **Re-check reminders reuse the existing, tested `POST /api/reminders` endpoint** — no new API surface.
- **The UI states the boundary explicitly**: LawBite does not fetch court records automatically because eCourts requires a CAPTCHA; the user completes the search on the portal.

## Consequences

- The feature cannot break when eCourts redesigns, cannot be IP-blocked, and adds no compliance exposure. It also cannot show live status inline — the user performs one manual step. That trade-off is stated in the UI and in `docs/KNOWN_LIMITATIONS.md` (§5).
- If a vendor API is adopted later, the seam already exists: `COURT_STATUS_LINKS` is a data-driven link list, and `CourtTrackerCard` is the single integration point, so a server-backed status fetch can replace the outbound link without touching callers.
- Living with per-device storage until cross-device sync is demanded; migrating saved CNRs server-side later is a small, additive change (`case_folder` column or a preferences table).
