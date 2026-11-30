import { sendToAgentChat } from "@agent-native/core/client/agent-chat";
import { useEffect, useState } from "react";
import { toast } from "sonner";

/** Shared Podium types (mirror the action outputs in actions/). */

export interface HackathonSummary {
  id: string;
  name: string;
  url: string;
  organizer: string | null;
  organizerTimezone: string | null;
  submissionDeadline: string | null;
  prizeSummary: string | null;
  createdAt: string | null;
  requirementCount: number;
  doneCount: number;
  openCount: number;
  weightedTotal: number | null;
}

export interface Requirement {
  id: string;
  hackathonId: string;
  title: string;
  detail: string | null;
  category: string;
  done: boolean;
  source: string;
  status: string;
  /** Explicit lifecycle state (see server/db/states.ts): proposed (awaiting review), open (accepted, not done), or done. */
  state?: "proposed" | "open" | "done";
  order: number;
}

export interface Milestone {
  id: string;
  hackathonId: string;
  label: string;
  at: string | null;
}

export interface RubricCriterion {
  id: string;
  hackathonId: string;
  name: string;
  weight: number;
  description: string | null;
}

export interface Project {
  id: string;
  hackathonId: string;
  name: string;
  pitch: string | null;
  repoUrl: string | null;
  demoUrl: string | null;
  liveUrl: string | null;
}

export interface Score {
  id: string;
  hackathonId: string;
  criterionId: string;
  score: number;
  rationale: string | null;
  topFix: string | null;
  userNote: string | null;
  previousScore: number | null;
  /** Explicit lifecycle state (see server/db/states.ts): scored (fresh), disputed (carries the disagreement note, awaiting rescore), or rescored. */
  state?: "scored" | "disputed" | "rescored";
  createdAt: string | null;
}

export interface HackathonDetail {
  hackathon: {
    id: string;
    name: string;
    url: string;
    organizer: string | null;
    organizerTimezone: string | null;
    submissionDeadline: string | null;
    prizeSummary: string | null;
    createdAt: string | null;
  };
  requirements: Requirement[];
  milestones: Milestone[];
  rubricCriteria: RubricCriterion[];
  project: Project | null;
  scores: Score[];
  draft: { id: string; hackathonId: string; body: string; updatedAt: string | null } | null;
  weightedTotal: number | null;
}

export interface Brief {
  id: string;
  hackathonId: string | null;
  hackathonName: string | null;
  body: string;
  createdAt: string | null;
}

export const REQUIREMENT_CATEGORIES = [
  "build",
  "demo",
  "submission",
  "eligibility",
] as const;

export type RequirementCategory =
  (typeof REQUIREMENT_CATEGORIES)[number];

export const REQUIREMENT_CATEGORY_LABELS: Record<RequirementCategory, string> = {
  build: "Build",
  demo: "Demo",
  submission: "Submission",
  eligibility: "Eligibility",
};

/** The Nous Research Hermes Agent Plugin Hackathon announcement on X. Its
 * url identifies a user's Hermes board. Matches server/db/seed.ts. */
export const HERMES_HACKATHON_URL =
  "https://x.com/nousresearch/status/2118094256438936062";

/** The Builder.io Agent-Native Hackathon page. Its url identifies a user's
 * Builder.io starter board. Matches server/db/seed.ts. */
export const SEED_HACKATHON_URL = "https://www.builder.io/hackathon";

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
export const MINUTE_MS = 60_000;
export const SECOND_MS = 1_000;

// One shared clock for every countdown on the page, instead of one
// setInterval per Countdown instance. Each subscriber only re-renders when
// its own interval has elapsed, so a deadline days out ticks once a minute
// while a deadline under a day away ticks every second.
const clockListeners = new Set<(now: Date) => void>();
let clockTimer: number | null = null;

function ensureClock() {
  if (clockTimer !== null) return;
  clockTimer = window.setInterval(() => {
    const now = new Date();
    for (const listener of [...clockListeners]) listener(now);
  }, SECOND_MS);
}

function stopClockIfIdle() {
  if (clockListeners.size === 0 && clockTimer !== null) {
    window.clearInterval(clockTimer);
    clockTimer = null;
  }
}

function useSharedClock(intervalMs: number, onTick: (now: Date) => void): void {
  useEffect(() => {
    let last = Date.now();
    const listener = (n: Date) => {
      if (n.getTime() - last >= intervalMs) {
        last = n.getTime();
        onTick(n);
      }
    };
    clockListeners.add(listener);
    ensureClock();
    return () => {
      clockListeners.delete(listener);
      stopClockIfIdle();
    };
  }, [intervalMs, onTick]);
}

/** Live clock that ticks on the shared timer so countdowns stay fresh. */
export function useNow(intervalMs = SECOND_MS): Date {
  const [now, setNow] = useState(() => new Date());
  useSharedClock(intervalMs, setNow);
  return now;
}

/** Tick interval for a countdown: seconds are only shown when under a day
 * away, so a deadline days out only needs a 60s tick. */
export function countdownTickMs(deadlineIso: string | null, now: Date): number {
  if (!deadlineIso) return MINUTE_MS;
  const abs = Math.abs(new Date(deadlineIso).getTime() - now.getTime());
  return abs >= DAY_MS ? MINUTE_MS : SECOND_MS;
}

/** Adaptive clock for a countdown: 60s ticks while days remain, 1s ticks
 * under a day. Re-subscribes when the interval changes (once, when the
 * deadline crosses the one-day mark). */
export function useCountdownNow(deadlineIso: string | null): Date {
  const [now, setNow] = useState(() => new Date());
  useSharedClock(countdownTickMs(deadlineIso, now), setNow);
  return now;
}

export interface TimeLeft {
  totalMs: number;
  overdue: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function timeLeft(deadlineIso: string | null, now: Date): TimeLeft | null {
  if (!deadlineIso) return null;
  const totalMs = new Date(deadlineIso).getTime() - now.getTime();
  const abs = Math.abs(totalMs);
  return {
    totalMs,
    overdue: totalMs < 0,
    days: Math.floor(abs / DAY_MS),
    hours: Math.floor((abs % DAY_MS) / HOUR_MS),
    minutes: Math.floor((abs % HOUR_MS) / MINUTE_MS),
    seconds: Math.floor((abs % MINUTE_MS) / SECOND_MS),
  };
}

export function formatCountdown(left: TimeLeft | null): string {
  if (!left) return "No deadline set";
  const parts: string[] = [];
  if (left.days > 0) parts.push(`${left.days}d`);
  parts.push(`${left.hours}h`);
  parts.push(`${left.minutes}m`);
  if (left.days === 0) parts.push(`${left.seconds}s`);
  return `${left.overdue ? "Overdue by " : ""}${parts.join(" ")}${left.overdue ? "" : " left"}`;
}

/** Deadline rendered in the viewer's local timezone, with the local zone label. */
export function formatLocal(iso: string | null): string {
  if (!iso) return "No deadline";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

/** Deadline rendered in the organizer's timezone, with a short zone label. */
export function formatInZone(iso: string | null, timeZone: string | null): string | null {
  if (!iso || !timeZone) return null;
  try {
    const when = new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date(iso));
    // The official deadline is stated as "Nov 9, 11:59 PM PT": show the
    // generic PT label for the Pacific zone instead of PST/PDT. Never append
    // the raw IANA name (America/Los_Angeles).
    if (timeZone === "America/Los_Angeles") {
      return when.replace(/\s(PST|PDT)$/, " PT");
    }
    return when;
  } catch {
    return null;
  }
}

/** Ask the agent to do AI work, with the relevant ids as context. The agent
 * works in the chat panel, so confirm the send with a toast: without it the
 * button looks dead on mobile, where the sidebar is a hidden drawer. */
export function askAgent(message: string, context: Record<string, unknown>): void {
  sendToAgentChat({
    message,
    context: JSON.stringify(context),
    submit: true,
    openSidebar: true,
  });
  toast.success("Sent to the agent. Watch the chat panel for the result.");
}

/** Latest score for a criterion (newest createdAt wins), mirroring the
 * server's latestScores. A plain first-match find would read a stale score
 * when a criterion was rescored. */
export function scoreOf(scores: Score[], criterionId: string): Score | undefined {
  let latest: Score | undefined;
  for (const s of scores) {
    if (s.criterionId !== criterionId) continue;
    if (!latest || (s.createdAt ?? "") >= (latest.createdAt ?? "")) {
      latest = s;
    }
  }
  return latest;
}

/**
 * Compare hackathon URLs ignoring scheme, a leading www., casing and a
 * trailing slash, so the demo board is recognised whatever exact form its
 * stored URL has (https://builder.io/hackathon vs https://www.builder.io/hackathon/).
 */
export function sameHackathonUrl(a: string, b: string): boolean {
  const normalize = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/+$/, "");
  return normalize(a) === normalize(b);
}

export function weakestCriterion(
  criteria: RubricCriterion[],
  scores: Score[],
): { criterion: RubricCriterion; score: Score } | null {
  // Latest score per criterion (newest createdAt wins), mirroring the
  // server's latestScores: a plain first-match find would read a stale
  // score when a criterion was rescored.
  const latestByCriterion = new Map<string, Score>();
  for (const score of scores) {
    const current = latestByCriterion.get(score.criterionId);
    if (
      !current ||
      (score.createdAt ?? "") >= (current.createdAt ?? "")
    ) {
      latestByCriterion.set(score.criterionId, score);
    }
  }
  let weakest: { criterion: RubricCriterion; score: Score } | null = null;
  for (const criterion of criteria) {
    const score = latestByCriterion.get(criterion.id);
    if (!score) continue;
    if (!weakest || score.score < weakest.score.score) {
      weakest = { criterion, score };
    }
  }
  return weakest;
}
