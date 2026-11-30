import {
  createSharesTable,
  ownableColumns,
} from "@agent-native/core/db/schema";
import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const hackathons = pgTable(
  "hackathons",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    organizer: text("organizer"),
    organizerTimezone: text("organizer_timezone"),
    submissionDeadline: timestamp("submission_deadline", {
      withTimezone: true,
    }),
    prizeSummary: text("prize_summary"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...ownableColumns(),
  },
  (t) => [
    // One board per hackathon page per user. Different users may each hold
    // the same page (e.g. everyone gets their own Builder.io starter board),
    // so the uniqueness is per owner, not global.
    uniqueIndex("hackathons_owner_email_url_uidx").on(t.ownerEmail, t.url),
    index("hackathons_owner_email_idx").on(t.ownerEmail),
  ],
);

/**
 * Share grants for hackathon boards. Boards are private by design and the
 * app ships no share UI, so this table normally stays empty; it exists so
 * the framework's access helpers (accessFilter / assertAccess) can scope
 * boards to their owner.
 */
export const hackathonShares = createSharesTable("hackathon_shares");

export const requirements = pgTable(
  "requirements",
  {
    id: text("id").primaryKey(),
    hackathonId: text("hackathon_id").notNull(),
    title: text("title").notNull(),
    detail: text("detail"),
    category: text("category").notNull(),
    done: boolean("done").notNull().default(false),
    source: text("source").notNull().default("user"),
    status: text("status").notNull().default("accepted"),
    order: integer("order").notNull().default(0),
    ...ownableColumns(),
  },
  (t) => [index("requirements_hackathon_id_idx").on(t.hackathonId)],
);

export const milestones = pgTable(
  "milestones",
  {
    id: text("id").primaryKey(),
    hackathonId: text("hackathon_id").notNull(),
    label: text("label").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    ...ownableColumns(),
  },
  (t) => [index("milestones_hackathon_id_idx").on(t.hackathonId)],
);

export const rubricCriteria = pgTable(
  "rubric_criteria",
  {
    id: text("id").primaryKey(),
    hackathonId: text("hackathon_id").notNull(),
    name: text("name").notNull(),
    weight: integer("weight").notNull(),
    description: text("description"),
    ...ownableColumns(),
  },
  (t) => [index("rubric_criteria_hackathon_id_idx").on(t.hackathonId)],
);

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  // One project per board: the column UNIQUE is the constraint (migration
  // v1). No second explicit unique index on the same column.
  hackathonId: text("hackathon_id").notNull().unique(),
  name: text("name").notNull(),
  pitch: text("pitch"),
  repoUrl: text("repo_url"),
  demoUrl: text("demo_url"),
  liveUrl: text("live_url"),
  ...ownableColumns(),
});

export const scores = pgTable(
  "scores",
  {
    id: text("id").primaryKey(),
    hackathonId: text("hackathon_id").notNull(),
    criterionId: text("criterion_id").notNull(),
    score: integer("score").notNull(),
    rationale: text("rationale"),
    topFix: text("top_fix"),
    userNote: text("user_note"),
    previousScore: integer("previous_score"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...ownableColumns(),
  },
  (t) => [
    index("scores_hackathon_id_idx").on(t.hackathonId),
    index("scores_criterion_id_idx").on(t.criterionId),
    // One score per criterion per board, enforced by the database (migration
    // v4), not just by the delete-before-insert in save-scores.
    uniqueIndex("scores_hackathon_id_criterion_id_uidx").on(
      t.hackathonId,
      t.criterionId,
    ),
  ],
);

export const drafts = pgTable("drafts", {
  id: text("id").primaryKey(),
  // One draft per board: the column UNIQUE is the constraint (migration
  // v1). No second explicit unique index on the same column.
  hackathonId: text("hackathon_id").notNull().unique(),
  body: text("body").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  ...ownableColumns(),
});

export const briefs = pgTable(
  "briefs",
  {
    id: text("id").primaryKey(),
    hackathonId: text("hackathon_id"),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...ownableColumns(),
  },
  (t) => [
    // get-briefs filters by owner and orders by created_at DESC: without
    // this it is a sequential scan plus a sort, and the table grows
    // unbounded (save-brief never deletes old rows).
    index("briefs_owner_email_created_at_idx").on(t.ownerEmail, t.createdAt),
  ],
);
