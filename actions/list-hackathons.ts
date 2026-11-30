import { defineAction } from "@agent-native/core/action";
import { accessFilter } from "@agent-native/core/sharing";
import { inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../server/db/index.js";
import {
  latestScores,
  serializeHackathon,
  weightedTotal,
} from "../server/db/podium.js";
import { hackathonShares, hackathons, requirements, rubricCriteria, scores } from "../server/db/schema.js";

const hackathonSummarySchema = z.object({
  id: z.string().describe("Hackathon id"),
  name: z.string().describe("Hackathon name"),
  url: z.string().describe("Hackathon page URL"),
  organizer: z.string().nullable().describe("Organizer name, or null"),
  organizerTimezone: z.string().nullable().describe("Organizer timezone, or null"),
  submissionDeadline: z.string().nullable().describe("Submission deadline as an ISO string, or null"),
  prizeSummary: z.string().nullable().describe("Prize summary, or null"),
  createdAt: z.string().nullable().describe("Creation time as an ISO string"),
  requirementCount: z.number().describe("Total number of requirements"),
  doneCount: z.number().describe("Number of completed requirements"),
  openCount: z.number().describe("Number of open requirements"),
  weightedTotal: z.number().nullable().describe("Weighted rubric total 0-10, or null when unscored"),
});

export default defineAction({
  description: "List all hackathons with requirement counts and latest weighted rubric total.",
  schema: z.object({}),
  outputSchema: z.object({
    hackathons: z.array(hackathonSummarySchema).describe("Hackathons ordered by submission deadline, soonest first"),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async () => {
    const db = getDb();
    // Only the caller's own boards (plus any explicitly shared with them).
    // Boards are private by design, so this is the user's own list.
    // Ordered by deadline in SQL, soonest first, no deadline last.
    const all = await db
      .select()
      .from(hackathons)
      .where(accessFilter(hackathons, hackathonShares))
      .orderBy(sql`${hackathons.submissionDeadline} ASC NULLS LAST`);
    const ids = all.map((h) => h.id);
    // Column-limited selects: only counts and the weighted total are
    // computed here, so the requirement detail text and the score
    // rationale/top-fix/user-note text are never fetched.
    const [allReqs, allScores, allRubric] = await Promise.all([
      ids.length > 0
        ? db
            .select({
              hackathonId: requirements.hackathonId,
              done: requirements.done,
            })
            .from(requirements)
            .where(inArray(requirements.hackathonId, ids))
        : Promise.resolve([]),
      ids.length > 0
        ? db
            .select({
              hackathonId: scores.hackathonId,
              criterionId: scores.criterionId,
              score: scores.score,
              createdAt: scores.createdAt,
            })
            .from(scores)
            .where(inArray(scores.hackathonId, ids))
        : Promise.resolve([]),
      ids.length > 0
        ? db
            .select({
              hackathonId: rubricCriteria.hackathonId,
              id: rubricCriteria.id,
              weight: rubricCriteria.weight,
            })
            .from(rubricCriteria)
            .where(inArray(rubricCriteria.hackathonId, ids))
        : Promise.resolve([]),
    ]);
    const reqsByHackathon = new Map<string, typeof allReqs>();
    for (const r of allReqs) {
      const list = reqsByHackathon.get(r.hackathonId) ?? [];
      list.push(r);
      reqsByHackathon.set(r.hackathonId, list);
    }
    const scoresByHackathon = new Map<string, typeof allScores>();
    for (const s of allScores) {
      const list = scoresByHackathon.get(s.hackathonId) ?? [];
      list.push(s);
      scoresByHackathon.set(s.hackathonId, list);
    }
    const rubricByHackathon = new Map<string, typeof allRubric>();
    for (const c of allRubric) {
      const list = rubricByHackathon.get(c.hackathonId) ?? [];
      list.push(c);
      rubricByHackathon.set(c.hackathonId, list);
    }
    return {
      hackathons: all.map((h) => {
        const reqs = reqsByHackathon.get(h.id) ?? [];
        const done = reqs.filter((r) => r.done).length;
        return {
          ...serializeHackathon(h),
          requirementCount: reqs.length,
          doneCount: done,
          openCount: reqs.length - done,
          // Latest score per criterion only: a rescored criterion must not
          // count twice, or the Home card total disagrees with the board.
          weightedTotal: weightedTotal(
            latestScores(scoresByHackathon.get(h.id) ?? []),
            rubricByHackathon.get(h.id) ?? [],
          ),
        };
      }),
    };
  },
});
