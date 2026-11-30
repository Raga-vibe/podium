import { defineAction } from "@agent-native/core/action";
import { accessFilter } from "@agent-native/core/sharing";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getOwner } from "../server/db/access.js";
import { getDb } from "../server/db/index.js";
import { serializeBrief } from "../server/db/podium.js";
import { briefs, hackathonShares, hackathons } from "../server/db/schema.js";

export default defineAction({
  description: "Get the latest daily briefs, with the hackathon name when linked.",
  schema: z.object({
    limit: z
      .number()
      .int()
      .min(1)
      .max(5)
      .optional()
      .describe("How many briefs to return; defaults to 5. The Today card only shows the latest, so it asks for 1."),
  }),
  outputSchema: z.object({
    briefs: z.array(
      z.object({
        id: z.string().describe("Brief id"),
        hackathonId: z.string().nullable().describe("Linked hackathon id, or null"),
        hackathonName: z.string().nullable().describe("Linked hackathon name, or null"),
        body: z.string().describe("Brief body"),
        createdAt: z.string().nullable().describe("Creation time as an ISO string"),
      }),
    ).describe("Latest briefs, newest first"),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ limit }) => {
    const db = getDb();
    const owner = getOwner();
    // Briefs are the caller's own: a brief about another user's board, or
    // a general brief someone else wrote, never shows up here.
    const rows = await db
      .select()
      .from(briefs)
      .where(eq(briefs.ownerEmail, owner.ownerEmail))
      .orderBy(desc(briefs.createdAt))
      .limit(limit ?? 5);
    const names = new Map<string, string>();
    const ids = [...new Set(rows.map((r) => r.hackathonId).filter((id): id is string => id !== null))];
    if (ids.length > 0) {
      // Only the linked boards, id and name only: the old code fetched
      // every board the caller could see just to map at most 5 ids.
      const hs = await db
        .select({ id: hackathons.id, name: hackathons.name })
        .from(hackathons)
        .where(
          and(
            accessFilter(hackathons, hackathonShares),
            inArray(hackathons.id, ids),
          ),
        );
      for (const h of hs) names.set(h.id, h.name);
    }
    return {
      briefs: rows.map((r) =>
        serializeBrief(r, r.hackathonId ? (names.get(r.hackathonId) ?? null) : null),
      ),
    };
  },
});
