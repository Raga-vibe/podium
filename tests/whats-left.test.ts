import { describe, expect, it } from "vitest";

import { computeTimeLeft } from "../server/db/podium.js";

// The deadline is 2026-11-09T23:59:00-08:00 (Nov 9, 11:59 PM PT).
const NOW = new Date("2026-11-08T12:00:00Z");

describe("computeTimeLeft", () => {
  it("returns days and hours left before the deadline", () => {
    const deadline = new Date("2026-11-09T23:59:00-08:00");
    expect(computeTimeLeft(deadline, NOW)).toEqual({
      days: 1,
      hours: 19,
      overdue: false,
    });
  });

  it("returns null when no deadline is set", () => {
    expect(computeTimeLeft(null, NOW)).toBeNull();
  });

  it("marks a deadline 1 hour ago as overdue by 0 days 1 hour, not -1 days 23 hours", () => {
    const deadline = new Date(NOW.getTime() - 60 * 60 * 1000);
    expect(computeTimeLeft(deadline, NOW)).toEqual({
      days: 0,
      hours: 1,
      overdue: true,
    });
  });

  it("marks a deadline 25 hours ago as overdue by 1 day 1 hour, not -2 days 23 hours", () => {
    const deadline = new Date(NOW.getTime() - 25 * 60 * 60 * 1000);
    expect(computeTimeLeft(deadline, NOW)).toEqual({
      days: 1,
      hours: 1,
      overdue: true,
    });
  });

  it("marks a deadline exactly now as not overdue", () => {
    expect(computeTimeLeft(NOW, NOW)).toEqual({
      days: 0,
      hours: 0,
      overdue: false,
    });
  });
});
