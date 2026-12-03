import assert from "node:assert/strict";
import test from "node:test";
import { historyQuerySchema, historySummaryQuerySchema } from "../src/validators/history.schemas.js";

const from = "2026-10-01T00:00:00.000Z";
const to = "2026-10-02T00:00:00.000Z";

test("history query defaults to a bounded page and accepts ISO date filters", () => {
  const parsed = historyQuerySchema.safeParse({ from, to });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.limit, 50);
  assert.equal(parsed.data.from, from);
});

test("history query caps page size and rejects NoSQL-shaped, unknown, and lexically invalid cursors", () => {
  assert.equal(historyQuerySchema.safeParse({ limit: "100" }).data.limit, 100);
  assert.equal(historyQuerySchema.safeParse({ limit: "101" }).success, false);
  assert.equal(historyQuerySchema.safeParse({ cursor: "eyJpZCI6eyIkbmUiOjF9fQ" }).success, true, "decoding and ObjectId checks occur in the controller");
  assert.equal(historyQuerySchema.safeParse({ $where: "true" }).success, false);
  assert.equal(historyQuerySchema.safeParse({ extra: "ignored?" }).success, false);
  assert.equal(historyQuerySchema.safeParse({ cursor: "bad cursor" }).success, false);
});

test("history date filters require valid ISO date-times and a non-reversed range", () => {
  assert.equal(historyQuerySchema.safeParse({ from: "yesterday" }).success, false);
  assert.equal(historyQuerySchema.safeParse({ from: to, to: from }).success, false);
  assert.equal(historySummaryQuerySchema.safeParse({ from, to }).success, true);
  assert.equal(historySummaryQuerySchema.safeParse({ from: to, to: from }).success, false);
  assert.equal(historySummaryQuerySchema.safeParse({ limit: 10 }).success, false);
});
