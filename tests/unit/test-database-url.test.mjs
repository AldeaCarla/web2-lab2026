import { describe, expect, it } from "vitest";
import { parseTestDatabaseUrl } from "../db/test-database.mjs";

describe("fail-closed pentru conexiunea DB de test", () => {
  it("acceptă numai endpoint-ul local p25_test dedicat", () => {
    const url = parseTestDatabaseUrl(
      "postgresql://p25_test@127.0.0.1:5433/p25_test?schema=public",
    );

    expect(url.username).toBe("p25_test");
    expect(url.hostname).toBe("127.0.0.1");
    expect(url.port).toBe("5433");
    expect(url.pathname).toBe("/p25_test");
    expect(parseTestDatabaseUrl("postgresql://p25_test@127.0.0.1:5433/p25_test?schema=p25_test_012345abcdef").searchParams.get("schema")).toBe("p25_test_012345abcdef");
  });

  it.each([
    undefined,
    "postgresql://p25_demo@localhost:5432/p25_demo",
    "postgresql://p25_test@localhost:5432/p25_test",
    "postgresql://p25_test@localhost:5433/p25_demo",
    "postgresql://p25_other@localhost:5433/p25_test",
    "postgresql://p25_test@localhost:5433/p25_test?host=real-db.internal",
    "postgresql://p25_test@localhost:5433/p25_test?schema=other",
    "not a URL",
  ])("refuză endpoint-ul nepermis %s", (value) => {
    expect(() => parseTestDatabaseUrl(value)).toThrow();
  });
});
