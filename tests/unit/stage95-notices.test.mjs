import { expect, it } from "vitest";
import { dueNotice } from "../../src/lib/portal/notices.ts";

it("uses Bucharest calendar days at each boundary, including the DST transition", () => {
  const due = new Date("2026-03-29");
  const alert = (at, remaining = 1n) => dueNotice(due, remaining, new Date(at));
  expect(alert("2026-03-21T21:59:59Z")).toBeNull();
  expect(alert("2026-03-21T22:00:00Z")).toBe("Scadență apropiată");
  expect(alert("2026-03-28T21:59:59Z")).toBe("Scadență apropiată");
  expect(alert("2026-03-28T22:00:00Z")).toBe("Scadentă astăzi");
  expect(alert("2026-03-29T21:00:00Z")).toBe("Scadență depășită");
  expect(alert("2026-03-29T21:00:00Z", 0n)).toBeNull();
  expect(dueNotice(null, 1n, due)).toBeNull();
});
