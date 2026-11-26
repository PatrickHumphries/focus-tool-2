import { describe, expect, it } from "vitest";
import { addDays, dayOf, isDay, monthGrid } from "@/lib/dates";
import { mapGoogleEvent } from "@/server/services/google-calendar";

describe("calendar dates", () => {
  it("validates day strings strictly", () => {
    expect(isDay("2026-02-28")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2026-2-3")).toBe(false);
  });

  it("does arithmetic without timezone drift", () => {
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08"); // US DST weekend
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("builds a Monday-first 6-week grid", () => {
    const g = monthGrid("2026-11-18");
    expect(g).toHaveLength(42);
    expect(g[0]).toBe("2026-10-26");
    expect(g).toContain("2026-11-30");
  });

  it("buckets timed instants into the viewer's local day (west of UTC)", () => {
    // 02:30 UTC on the 19th is still the evening of the 18th in Los Angeles.
    const instant = new Date("2026-11-19T02:30:00Z");
    expect(dayOf(instant, "America/Los_Angeles")).toBe("2026-11-18");
    expect(dayOf(instant, "UTC")).toBe("2026-11-19");
  });
});

describe("Google event mapping", () => {
  it("treats all-day events as calendar dates with an inclusive end", () => {
    const e = mapGoogleEvent({ id: "a", summary: "Holiday", start: { date: "2026-11-26" }, end: { date: "2026-11-27" } });
    expect(e).toMatchObject({ allDay: true, startDate: "2026-11-26", endDate: "2026-11-26", startAt: null });
    const multi = mapGoogleEvent({ id: "b", start: { date: "2026-11-26" }, end: { date: "2026-11-29" } });
    expect(multi).toMatchObject({ startDate: "2026-11-26", endDate: "2026-11-28", title: "(No title)" });
  });

  it("keeps timed events as instants and drops cancelled ones", () => {
    const e = mapGoogleEvent({ id: "c", start: { dateTime: "2026-11-18T09:00:00-08:00" }, end: { dateTime: "2026-11-18T10:00:00-08:00" } });
    expect(e?.startAt).toBe("2026-11-18T17:00:00.000Z");
    expect(mapGoogleEvent({ id: "d", status: "cancelled", start: { date: "2026-11-18" } })).toBeNull();
  });
});
