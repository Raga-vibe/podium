import { and, eq } from "drizzle-orm";
import { fail } from "@agent-native/core/action";

import { getOwner } from "./access.js";
import { getDb } from "./index.js";
import {
  briefs,
  drafts,
  hackathons,
  milestones,
  projects,
  requirements,
  rubricCriteria,
  scores,
} from "./schema.js";

/** Transaction client type, derived from the db handle. */
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** The signed-in user, for stamping ownership on seeded rows. */
type Owner = { ownerEmail: string; orgId: string | null };

/** The hackathon page the starter board comes from. Its url identifies a user's Builder.io board. */
export const SEED_HACKATHON_URL = "https://www.builder.io/hackathon";

/** The Nous Research Hermes Agent Plugin Hackathon announcement on X. Its url identifies a user's Hermes board. */
export const HERMES_HACKATHON_URL =
  "https://x.com/nousresearch/status/2118094256438936062";

/** Compare hackathon URLs ignoring scheme, a leading www., casing and a trailing slash. */
function sameHackathonUrl(a: string, b: string): boolean {
  const normalize = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/+$/, "");
  return normalize(a) === normalize(b);
}

const DEADLINE = "2026-11-10T07:59:00Z";

const SEED_REQUIREMENTS: Array<{
  title: string;
  detail: string;
  category: "build" | "demo" | "submission" | "eligibility";
}> = [
  {
    title: "Build on the Agent-Native framework",
    detail: "Use actions, skills and app-state; no LLM calls in actions or UI",
    category: "build",
  },
  {
    title: "Ship a working app, not just a chat demo",
    detail: "A real product surface with UI, actions and data",
    category: "build",
  },
  {
    title: "Record a demo under 2 minutes",
    detail: "Show the full flow: import, board, score, draft",
    category: "demo",
  },
  {
    title: "Submit before the deadline",
    detail: "Nov 9, 2026 23:59 PT",
    category: "submission",
  },
  {
    title: "Built during the hackathon",
    detail: "Started from the Agent-Native Chat template on Nov 5, 2026",
    category: "eligibility",
  },
];

/** The official Builder.io Agent-Native Hackathon judging criteria and weights (total 100). */
const SEED_RUBRIC: Array<{ name: string; weight: number; description: string }> = [
  {
    name: "Usefulness & Execution",
    weight: 40,
    description: "Does the app solve a real problem, and does it work well end to end?",
  },
  {
    name: "Creativity & Design",
    weight: 20,
    description: "How original is the idea, and how polished is the experience?",
  },
  {
    name: "Innovation",
    weight: 20,
    description: "Does it do something new, or use the agent-native pattern in a fresh way?",
  },
  {
    name: "Use of Agent-Native",
    weight: 20,
    description:
      "How well does it use actions, skills and app-state, with the agent as a first-class user?",
  },
];

const SEED_PROJECT = {
  name: "Podium",
  pitch:
    "Turns any hackathon page into a live mission board and coaches the builder toward a winning entry.",
};

/** Hermes deadline: Nov 11, 2026 5:00 PM EST. */
const HERMES_DEADLINE = "2026-11-11T22:00:00Z";

/**
 * Hermes starter requirements. These mirror the known entry shape from the
 * announcement (plugin catalog entry plus a demo video), the same way the
 * Builder.io seed uses generic-but-true rows; the agent can import the real
 * rules from the announcement page to replace them.
 */
const HERMES_REQUIREMENTS: Array<{
  title: string;
  detail: string;
  category: "build" | "demo" | "submission" | "eligibility";
}> = [
  {
    title: "Build a Hermes agent plugin",
    detail: "A plugin for the Hermes agent plugin catalog",
    category: "build",
  },
  {
    title: "Publish the plugin to the Hermes plugin catalog",
    detail: "Entry is through the plugin catalog",
    category: "submission",
  },
  {
    title: "Record a demo video",
    detail: "Show the plugin working end to end",
    category: "demo",
  },
  {
    title: "Submit before the deadline",
    detail: "Nov 11, 2026 5:00 PM EST",
    category: "submission",
  },
];

/**
 * The Hermes judging criteria from the announcement: usefulness, reliability,
 * polish and creativity. No official weights are published, so they are
 * split equally; the agent can correct them from the announcement page.
 */
const HERMES_RUBRIC: Array<{ name: string; weight: number; description: string }> = [
  {
    name: "Usefulness",
    weight: 25,
    description: "Does the plugin solve a real problem for Hermes users?",
  },
  {
    name: "Reliability",
    weight: 25,
    description: "Does it work consistently and handle failures gracefully?",
  },
  {
    name: "Polish",
    weight: 25,
    description: "How polished and well-presented is the plugin and its demo?",
  },
  {
    name: "Creativity",
    weight: 25,
    description: "How original is the plugin idea?",
  },
];

async function insertRequirements(
  tx: Tx,
  hackathonId: string,
  owner: Owner,
  reqs: typeof SEED_REQUIREMENTS,
): Promise<void> {
  await tx.insert(requirements).values(
    reqs.map((r, i) => ({
      id: crypto.randomUUID(),
      hackathonId,
      title: r.title,
      detail: r.detail,
      category: r.category,
      done: false,
      source: "agent",
      status: "accepted",
      order: i,
      ownerEmail: owner.ownerEmail,
      orgId: owner.orgId,
    })),
  );
}

async function insertRubric(
  tx: Tx,
  hackathonId: string,
  owner: Owner,
  criteria: typeof SEED_RUBRIC,
): Promise<void> {
  await tx.insert(rubricCriteria).values(
    criteria.map((c) => ({
      id: crypto.randomUUID(),
      hackathonId,
      name: c.name,
      weight: c.weight,
      description: c.description,
      ownerEmail: owner.ownerEmail,
      orgId: owner.orgId,
    })),
  );
}

async function insertSeedHackathonRow(
  tx: Tx,
  hackathonId: string,
  owner: Owner,
): Promise<void> {
  // onConflictDoNothing on the per-owner URL unique index: two concurrent
  // seeds can both miss the existing check above, and without this the
  // second insert dies on the unique index with a raw 500.
  await tx
    .insert(hackathons)
    .values({
      id: hackathonId,
      name: "Builder.io Agent-Native Hackathon",
      url: SEED_HACKATHON_URL,
      organizer: "Builder.io",
      organizerTimezone: "America/Los_Angeles",
      submissionDeadline: new Date(DEADLINE),
      prizeSummary:
        "Prizes for the top agent-native apps built on the Agent-Native framework (see hackathon page for details)",
      ownerEmail: owner.ownerEmail,
      orgId: owner.orgId,
    })
    .onConflictDoNothing({
      target: [hackathons.ownerEmail, hackathons.url],
    });
}

async function insertSeedChildren(tx: Tx, hackathonId: string, owner: Owner): Promise<void> {
  await insertRequirements(tx, hackathonId, owner, SEED_REQUIREMENTS);
  await tx.insert(milestones).values({
    id: crypto.randomUUID(),
    hackathonId,
    label: "Submissions close",
    at: new Date(DEADLINE),
    ownerEmail: owner.ownerEmail,
    orgId: owner.orgId,
  });
  await insertRubric(tx, hackathonId, owner, SEED_RUBRIC);
  await tx.insert(projects).values({
    id: crypto.randomUUID(),
    hackathonId,
    name: SEED_PROJECT.name,
    pitch: SEED_PROJECT.pitch,
    repoUrl: null,
    demoUrl: null,
    liveUrl: null,
    ownerEmail: owner.ownerEmail,
    orgId: owner.orgId,
  });
}

/** The current user's own Builder.io starter board, if they have one. */
async function findMyStarterBoard(ownerEmail: string): Promise<{ id: string } | null> {
  const db = getDb();
  const mine = await db
    .select({ id: hackathons.id, url: hackathons.url })
    .from(hackathons)
    .where(eq(hackathons.ownerEmail, ownerEmail));
  return mine.find((h) => sameHackathonUrl(h.url, SEED_HACKATHON_URL)) ?? null;
}

/**
 * Ensure the current user has their own Builder.io starter board. Creates
 * it (fresh id, owned by them) when they don't have one; does nothing when
 * they already do. Boards are never shared: every user gets their own copy.
 * The insert is conflict-safe: two concurrent seeds both miss the check
 * above, and the loser re-reads the winner's board instead of failing.
 */
export async function seedBuilderHackathon(): Promise<{
  seeded: boolean;
  reason?: string;
  hackathonId?: string;
}> {
  const owner = getOwner();
  const existing = await findMyStarterBoard(owner.ownerEmail);
  if (existing) {
    return {
      seeded: false,
      reason: "you already have the Builder.io board",
      hackathonId: existing.id,
    };
  }
  const hackathonId = crypto.randomUUID();
  const db = getDb();
  const landed = await db.transaction(async (tx) => {
    await insertSeedHackathonRow(tx, hackathonId, owner);
    const [row] = await tx
      .select({ id: hackathons.id })
      .from(hackathons)
      .where(eq(hackathons.id, hackathonId))
      .limit(1);
    if (!row) return false;
    await insertSeedChildren(tx, hackathonId, owner);
    return true;
  });
  if (!landed) {
    const again = await findMyStarterBoard(owner.ownerEmail);
    return {
      seeded: false,
      reason: "you already have the Builder.io board",
      ...(again?.id ? { hackathonId: again.id } : {}),
    };
  }
  return { seeded: true, hackathonId };
}

async function insertHermesHackathonRow(
  tx: Tx,
  hackathonId: string,
  owner: Owner,
): Promise<void> {
  await tx
    .insert(hackathons)
    .values({
      id: hackathonId,
      name: "Hermes Agent Plugin Hackathon",
      url: HERMES_HACKATHON_URL,
      organizer: "Nous Research",
      organizerTimezone: "America/New_York",
      submissionDeadline: new Date(HERMES_DEADLINE),
      prizeSummary: "$20,000 in prizes (see announcement for details)",
      ownerEmail: owner.ownerEmail,
      orgId: owner.orgId,
    })
    .onConflictDoNothing({
      target: [hackathons.ownerEmail, hackathons.url],
    });
}

async function insertHermesChildren(tx: Tx, hackathonId: string, owner: Owner): Promise<void> {
  await insertRequirements(tx, hackathonId, owner, HERMES_REQUIREMENTS);
  await tx.insert(milestones).values({
    id: crypto.randomUUID(),
    hackathonId,
    label: "Submissions close",
    at: new Date(HERMES_DEADLINE),
    ownerEmail: owner.ownerEmail,
    orgId: owner.orgId,
  });
  await insertRubric(tx, hackathonId, owner, HERMES_RUBRIC);
  // No project row: the user's Hermes plugin is theirs to add, not Podium.
}

/** The current user's own Hermes board, if they have one. */
async function findMyHermesBoard(ownerEmail: string): Promise<{ id: string } | null> {
  const db = getDb();
  const mine = await db
    .select({ id: hackathons.id, url: hackathons.url })
    .from(hackathons)
    .where(eq(hackathons.ownerEmail, ownerEmail));
  return mine.find((h) => sameHackathonUrl(h.url, HERMES_HACKATHON_URL)) ?? null;
}

/**
 * Ensure the current user has their own Hermes board. Creates it (fresh id,
 * owned by them) when they don't have one; does nothing when they already
 * do. Mirrors the Builder.io starter board, so the board list is general.
 * Conflict-safe like seedBuilderHackathon.
 */
export async function seedHermesHackathon(): Promise<{
  seeded: boolean;
  reason?: string;
  hackathonId?: string;
}> {
  const owner = getOwner();
  const existing = await findMyHermesBoard(owner.ownerEmail);
  if (existing) {
    return {
      seeded: false,
      reason: "you already have the Hermes board",
      hackathonId: existing.id,
    };
  }
  const hackathonId = crypto.randomUUID();
  const db = getDb();
  const landed = await db.transaction(async (tx) => {
    await insertHermesHackathonRow(tx, hackathonId, owner);
    const [row] = await tx
      .select({ id: hackathons.id })
      .from(hackathons)
      .where(eq(hackathons.id, hackathonId))
      .limit(1);
    if (!row) return false;
    await insertHermesChildren(tx, hackathonId, owner);
    return true;
  });
  if (!landed) {
    const again = await findMyHermesBoard(owner.ownerEmail);
    return {
      seeded: false,
      reason: "you already have the Hermes board",
      ...(again?.id ? { hackathonId: again.id } : {}),
    };
  }
  return { seeded: true, hackathonId };
}

/**
 * Ensure the current user has both starter boards: Builder.io and Hermes.
 * Creates whichever is missing; does nothing for boards they already have.
 * This is what makes the board list general instead of Builder.io only.
 * Pass skipHermes when the user cleared the Hermes board on purpose: it
 * stays cleared instead of coming back on the next Home visit.
 */
export async function seedStarterBoards(options?: {
  skipHermes?: boolean;
}): Promise<{
  seeded: boolean;
  hackathonIds: string[];
}> {
  const builder = await seedBuilderHackathon();
  const hermes = options?.skipHermes
    ? { seeded: false, hackathonId: undefined as string | undefined }
    : await seedHermesHackathon();
  const hackathonIds = [
    ...(builder.hackathonId ? [builder.hackathonId] : []),
    ...(hermes.hackathonId ? [hermes.hackathonId] : []),
  ];
  return { seeded: builder.seeded || hermes.seeded, hackathonIds };
}

/**
 * Restore the current user's demo board to its fresh state, in place. The
 * board is their own Builder.io starter board, found by its hackathon URL;
 * other users' boards are never touched. If they don't have one yet, one
 * is seeded for them first.
 *
 * The board's own requirements are kept: on the live board they are the
 * seven real rules imported from the hackathon page, which are better demo
 * content than the five generic seed rows. They are set back to open and
 * accepted; scores, draft and briefs are cleared; the milestone, project
 * and rubric are restored to the seed state. If the board has no
 * requirements at all, the seed set is inserted instead. Other hackathons
 * are never touched. Every child write is scoped to the board AND the
 * owner, so a board id alone can never touch another user's rows.
 */
export async function resetSeededHackathon(): Promise<{ hackathonId: string }> {
  const owner = getOwner();
  const db = getDb();
  const found = await findMyStarterBoard(owner.ownerEmail);
  if (!found) {
    const seeded = await seedBuilderHackathon();
    if (!seeded.hackathonId) {
      fail("Could not seed the demo board");
    }
    return { hackathonId: seeded.hackathonId };
  }
  const hackathonId = found.id;
  await db.transaction(async (tx) => {
    const scope = and(
      eq(requirements.hackathonId, hackathonId),
      eq(requirements.ownerEmail, owner.ownerEmail),
    );
    await tx
      .update(requirements)
      .set({ done: false, status: "accepted" })
      .where(scope);
    const remaining = await tx
      .select({ id: requirements.id })
      .from(requirements)
      .where(scope)
      .limit(1);
    if (remaining.length === 0) {
      await insertRequirements(tx, hackathonId, owner, SEED_REQUIREMENTS);
    }
    await tx
      .delete(scores)
      .where(
        and(
          eq(scores.hackathonId, hackathonId),
          eq(scores.ownerEmail, owner.ownerEmail),
        ),
      );
    await tx
      .delete(drafts)
      .where(
        and(
          eq(drafts.hackathonId, hackathonId),
          eq(drafts.ownerEmail, owner.ownerEmail),
        ),
      );
    await tx
      .delete(briefs)
      .where(
        and(
          eq(briefs.hackathonId, hackathonId),
          eq(briefs.ownerEmail, owner.ownerEmail),
        ),
      );
    await tx
      .delete(projects)
      .where(
        and(
          eq(projects.hackathonId, hackathonId),
          eq(projects.ownerEmail, owner.ownerEmail),
        ),
      );
    await tx.insert(projects).values({
      id: crypto.randomUUID(),
      hackathonId,
      name: SEED_PROJECT.name,
      pitch: SEED_PROJECT.pitch,
      repoUrl: null,
      demoUrl: null,
      liveUrl: null,
      ownerEmail: owner.ownerEmail,
      orgId: owner.orgId,
    });
    await tx
      .delete(rubricCriteria)
      .where(
        and(
          eq(rubricCriteria.hackathonId, hackathonId),
          eq(rubricCriteria.ownerEmail, owner.ownerEmail),
        ),
      );
    await insertRubric(tx, hackathonId, owner, SEED_RUBRIC);
    // The milestone is a seed fact (submissions close), so restore it too
    // instead of leaving a deleted milestone gone after a reset.
    await tx
      .delete(milestones)
      .where(
        and(
          eq(milestones.hackathonId, hackathonId),
          eq(milestones.ownerEmail, owner.ownerEmail),
        ),
      );
    await tx.insert(milestones).values({
      id: crypto.randomUUID(),
      hackathonId,
      label: "Submissions close",
      at: new Date(DEADLINE),
      ownerEmail: owner.ownerEmail,
      orgId: owner.orgId,
    });
  });
  return { hackathonId };
}
