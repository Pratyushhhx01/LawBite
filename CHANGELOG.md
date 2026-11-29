# Changelog

All notable changes to the **LawBite** platform are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- **Track in Court (CNR):** guided live-case tracking across the Cases workspace — a standalone view (no open case needed), a dedicated section in every case detail, and the same card in each matter overview. Validates the 16-digit CNR locally with a filing-year hint, deep-links to eCourts Case Status (no portal scraping, see `docs/decisions/ADR-006`), persists saved CNRs per device, lists tracked cases with one-tap open, and schedules re-check reminders via the reminders API (`tests/cnr.test.ts`).
- **Case-scoped chat panel:** opening a linked conversation from a case or matter now loads that exact chat in a case-scoped view whose side panel lists only that case's saved chats; AI-mode switching stays folder-scoped and happens exclusively through the message-box `+` menu, with the address bar kept in sync (`/chat?caseId=…&conversation=…`) for refresh-safe deep links.
- **Click-to-open saved reports:** matter workspace reports now open in place in their native detail tab (risk analysis, comparison, or courtroom brief) instead of rendering as static cards (`tests/saved-reports-open.test.ts`).
- **Landing FAQ:** new "Can I track my live court case?" entry pointing visitors at Track in Court.

### Changed
- **Authenticated chat, no guest mode:** unauthenticated `/api/chat` calls are rejected with 401 (guest quota removed); `/chat` redirects to `/signin?next=…` preserving the deep link. Sign-in offers Google and GitHub only — the email sign-in form was removed.
- **Reminders:** the `.ics` calendar export button was removed from the deadline reminders header.
- **Landing footer:** bottom bar now shows only Trust Center and GitHub (Amendments/Matters links removed); the Refund entry was removed from the footer legal list (the `/legal/refund` page itself is unchanged).
- **Landing Showcase:** the desktop preview row is now desktop-only; phones get a dedicated phone-frame mockup with a mini feature grid so nothing clips at narrow widths.

### Fixed
- **Courtroom prep cross-examination:** FIR, privacy/search, and generic fact patterns previously generated an empty "Tactical Cross-Examination Questions" section; every branch now emits questions plus a safety-net fallback, with an empty-state message in the UI.

### Verification
- `npm run typecheck`: no new errors. `npm run lint`: clean.
- `npx vitest run`: new suites for CNR validation, case-chat deep links, saved-report routing, and courtroom-prep fallback coverage; full suite green in CI.
- `npm run build`: passes in CI (`Production build` job green).

---

## [2.1.1] - 2026-11-10

### Fixed
- **Matters document viewing:** Matter workspace document “View” actions now open via the secure proxy route (`/api/cases/documents/[docId]`) instead of direct `fileUrl`, ensuring authenticated streaming for S3-backed and data-URI documents.

### Security
- **Browser hardening:** Removed `'unsafe-eval'` from CSP `script-src`, added `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `X-DNS-Prefetch-Control: off`.
- **OAuth state validation:** Removed `account.skipStateCookieCheck` in Better Auth configuration to restore standard OAuth state cookie checks (requires end-to-end OAuth verification in target environments).

### Added
- **Baseline audit artifact:** `docs/BASELINE_AUDIT_2026-11-10.md` documenting verified strengths, findings, remediation status, and prioritized next steps for 5.0/5 readiness.

### Verification
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm test`: 728 passed, 45 skipped (3 suites), 0 failed
- `npm run build`: passed
- `npm audit --audit-level=high`: no high/critical vulnerabilities reported (7 moderate dev-dependency issues remain in eslint/typescript-eslint toolchain)

---

## [2.1.0] - 2026-11-08

### Added
- **Complete Technical Documentation Suite:** Published 10 comprehensive architectural specifications in `/docs`:
  - `ARCHITECTURE.md`: High-level system architecture, diagrams, component flows, and tech justifications.
  - `AI_SYSTEM.md`: Mercury 2.5 diffusion model token generation, reasoning tiers, and NVIDIA failover.
  - `LEGAL_RESEARCH.md`: 157+ Bare Acts, citation verifier grammar, case law database, and IPC-to-BNS diffs.
  - `DATABASE.md`: Neon PostgreSQL schema, 15 tables, ER diagrams, Kysely queries, and indexing.
  - `SECURITY.md`: Better Auth sessions, tenant isolation, CSRF/XSS mitigations, and security headers.
  - `TESTING.md`: Vitest test framework, 712 automated tests, coverage suites, and deployed smoke tests.
  - `DEPLOYMENT.md`: Production setup on Vercel and Neon, database migrations, and environment runbooks.
  - `PRIVACY.md`: Zero third-party model training, transient file handling, and legal disclaimer terms.
  - `BENCHMARK_REPORT.md`: Empirical evaluation on 50 legal QA questions, accuracy metrics, and reproduction guide.
  - `COMPETITIVE_ANALYSIS.md`: Rigorous comparative analysis against 6 existing Indian legal tech platforms.
- **Repository Professionalization:**
  - Standardized `README.md` with live badges, Mermaid diagrams, and feature directory.
  - Added `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CITATION.cff`, and `LICENSE` (MIT).
  - Added GitHub issue templates for bug reports and feature requests, and a pull request template.
- **SEO & Discoverability Infrastructure:**
  - Upgraded `app/layout.tsx` with canonical URL, Schema.org JSON-LD structured data (`SoftwareApplication`, `Organization`, `WebSite`).
  - Updated `app/sitemap.ts` and `app/robots.ts` with all public routes and production base URLs.
  - Added `public/llms.txt` and `public/llms-full.txt` for AI agent and crawler discoverability.
  - Upgraded `app/(info)/tools/page.tsx` and `app/components/Footer.tsx` with direct discovery links to Legal Matter Management and Statutory Amendments.

---

## [2.0.0] - 2026-11-08

### Added
- **Legal Matter Management (`/matters`):**
  - Dedicated multi-tenant workspaces for litigation and advisory matters.
  - Full lifecycle tracking: stages (Pre-litigation, Pleadings, Evidence, Arguments, Judgment/Decree, Appeal, Closed), key dates, filing deadlines, opposing counsel, and judicial officers.
  - Client dossiers, notes, documents, and cross-feature reports storage with strict tenant isolation.
- **Contract Risk Analyzer (`/api/contract-risk`):**
  - Clause-by-clause automated risk audit checking Indian Contract Act §§23/27/28, unilateral indemnities, termination covenants, and state stamp duty schedules.
- **Document Comparison Engine (`/api/document-compare`):**
  - Side-by-side contract revision redlining with risk escalation metrics and statutory exposure analysis.
- **Courtroom Preparation Mode (`/api/courtroom-prep`):**
  - Examination-in-chief planning, witness cross-examination outlines, impeachment traps with contradictory exhibits, and judicial tendency summaries.
- **Indian Statutory Amendment Tracker (`/amendments`):**
  - Central statute enforcement timelines, gazette notifications, and historical legislative amendments.
- **Connected Legal Workflows:**
  - Ability to attach Contract Risk audits, Document Comparison redlines, and Courtroom Prep strategies directly to matter dossiers with a single click.

### Security
- Hardened multi-tenant isolation across all matter service queries (`lib/matter-service.ts`) ensuring cross-tenant unauthorized reads return HTTP 404/403.
- Enforced 10MB file size limits on document parsers.

---

## [1.5.0] - 2026-11-08

### Added
- **Indian Case-Law Research Engine:**
  - Supreme Court and High Court judgment search with preserved canonical citations, court benches, dates, and verbatim paragraph numbers.
- **Good-Law Precedent Checker:**
  - Deterministic subsequent treatment verification (*Followed*, *Distinguished*, *Overruled*, *Reversed*, *Affirmed*, *Referred to*).
  - Explicit prohibition of LLM guessing; unverified citations report as `Unknown / Unverified`.
- **IPC to BNS Transition Mapping:**
  - Granular bidirectional cross-referencing between IPC 1860 and BNS 2023 with exact textual diffs, newly criminalized acts (e.g. organized crime, snatching), and transitional scope guidance.

---

## [1.0.0] - 2026-11-07

### Added
- **Initial Production Release of LawBite:**
  - 157+ Indian Bare Acts indexed in structured JSON and PostgreSQL vector chunks.
  - Deterministic Citation Verification Engine validating section existence in real time.
  - Inception Labs Mercury 2.5 dLLM primary inference with automatic failover to NVIDIA NIM.
  - Better Auth authentication with Google and GitHub OAuth providers.
  - SSE streaming legal chat with Default, Deep Analysis, Talk to AI, and AI Lawyer modes.
  - Document Drafter and clause review engine for legal notices, complaints, and contracts.
