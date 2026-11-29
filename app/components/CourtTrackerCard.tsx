"use client";

import { useState } from "react";
import Link from "next/link";
import {
  COURT_STATUS_LINKS,
  filingYearFromCnr,
  getSavedCnr,
  isValidCnr,
  normalizeCnr,
  saveCnrForMatter,
} from "@/lib/cnr";

interface CourtTrackerCardProps {
  matterId?: string;
  matterName?: string;
  /** Called after the saved CNR changes so parents can refresh lists. */
  onSavedCnr?: () => void;
}

const REMINDER_OPTIONS = [
  { value: 7, label: "in 7 days" },
  { value: 14, label: "in 14 days" },
  { value: 30, label: "in 30 days" },
];

export default function CourtTrackerCard({
  matterId = "standalone",
  matterName = "",
  onSavedCnr,
}: CourtTrackerCardProps) {
  const [draft, setDraft] = useState("");
  // Read once per mount (remounted per matter via `key` at call sites), so
  // no effect-to-state sync is needed.
  const [savedCnr, setSavedCnr] = useState<string | null>(() =>
    getSavedCnr(matterId),
  );
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reminderDays, setReminderDays] = useState(7);
  const [savingReminder, setSavingReminder] = useState(false);

  const filingYear = savedCnr && !editing ? filingYearFromCnr(savedCnr) : null;

  function handleSave() {
    setError("");
    setNotice("");
    if (!isValidCnr(draft)) {
      setError(
        "Enter the 16-character CNR from your order sheet or vakalatnama (letters and digits only).",
      );
      return;
    }
    saveCnrForMatter(matterId, draft);
    setSavedCnr(normalizeCnr(draft));
    setDraft("");
    setEditing(false);
    setNotice("CNR saved on this device.");
    onSavedCnr?.();
  }

  function handleRemove() {
    saveCnrForMatter(matterId, null);
    setSavedCnr(null);
    setDraft("");
    setEditing(false);
    setError("");
    setNotice("CNR removed from this device.");
    onSavedCnr?.();
  }

  async function handleRemind() {
    if (!savedCnr) return;
    setSavingReminder(true);
    setError("");
    setNotice("");
    try {
      const deadlineAt = new Date(
        Date.now() + reminderDays * 24 * 60 * 60 * 1000,
      ).toISOString();
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: matterName
            ? `Check case status — ${matterName} (CNR ${savedCnr})`
            : `Check case status (CNR ${savedCnr})`,
          deadlineAt,
          type: "other",
        }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      setNotice(
        `Reminder set for ${reminderDays} days from now. You'll find it under Reminders.`,
      );
    } catch {
      setError("Could not create the reminder. Please try again.");
    } finally {
      setSavingReminder(false);
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.04] to-transparent p-5">
      <h3 className="text-sm font-bold text-white">Track in Court</h3>
      <p className="mt-1 text-xs leading-relaxed text-white/50">
        Look up this matter&apos;s live status on the official portals with its
        CNR number. LawBite doesn&apos;t fetch court records automatically —
        eCourts requires a CAPTCHA — so you complete the search on the portal
        itself.
      </p>

      {savedCnr && !editing ? (
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-semibold tracking-wider text-white">
                {savedCnr}
              </p>
              <p className="mt-0.5 text-[11px] text-white/40">
                {filingYear ? `Looks like a ${filingYear} filing · ` : ""}
                saved on this device
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(savedCnr);
                  setEditing(true);
                }}
                className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-white/70 transition-colors hover:bg-white/5 hover:text-white"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-white/40 transition-colors hover:bg-red-500/10 hover:text-red-400"
              >
                Remove
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {COURT_STATUS_LINKS.map((link) => (
              <a
                key={link.id}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5 text-left text-xs text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                <span>
                  <span className="block font-medium">{link.label}</span>
                  <span className="mt-0.5 block text-[11px] text-white/40">
                    {link.description}
                  </span>
                </span>
                <span aria-hidden>↗</span>
              </a>
            ))}
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-3 sm:flex-row sm:items-center">
            <label
              htmlFor={`cnr-remind-${matterId}`}
              className="flex-1 text-xs text-white/60"
            >
              Remind me to re-check the status
            </label>
            <div className="flex gap-2">
              <select
                id={`cnr-remind-${matterId}`}
                value={reminderDays}
                onChange={(e) => setReminderDays(Number(e.target.value))}
                className="rounded-lg border border-white/10 bg-[#141414] px-2 py-1.5 text-xs text-white outline-none [&>option]:bg-[#141414]"
              >
                {REMINDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRemind}
                disabled={savingReminder}
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-white/90 disabled:opacity-50"
              >
                {savingReminder ? "Saving…" : "Set reminder"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          <label
            htmlFor={`cnr-input-${matterId}`}
            className="block text-xs font-medium text-white/60"
          >
            16-digit CNR number
          </label>
          <div className="flex gap-2">
            <input
              id={`cnr-input-${matterId}`}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="e.g. MHPU010012342023"
              maxLength={19}
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs tracking-wider text-white placeholder:text-white/25 placeholder:font-sans placeholder:tracking-normal outline-none focus:border-white/25"
            />
            <button
              type="button"
              onClick={handleSave}
              className="shrink-0 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-white/90"
            >
              Save
            </button>
          </div>
          <p className="text-[11px] text-white/35">
            Find it on any order sheet or your vakalatnama. Spaces and hyphens
            are ignored.
          </p>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}
      {notice && !error && (
        <p className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {notice}{" "}
          <Link href="/reminders" className="underline hover:text-emerald-200">
            View reminders →
          </Link>
        </p>
      )}
    </div>
  );
}
