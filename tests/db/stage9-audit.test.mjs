import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createVerifiedTestPool } from "./test-database.mjs";

vi.mock("next/navigation", async (original) => ({
  ...await original(),
  useRouter: () => ({ replace() {}, refresh() {} }),
}));

const roles = vi.hoisted(() => ({ DEMO: [], REAL: [] }));
vi.mock("../../src/lib/authz", () => ({
  getAuthorizedContext: async (environment) => ({ environment, roles: roles[environment] }),
}));

it("jurnalul aplică domeniile, filtrează acțiunile și ascunde câmpurile istorice private", async () => {
  const { pool, connectionString } = await createVerifiedTestPool();
  await pool.end();
  process.env.DATABASE_URL = connectionString;
  const { prisma } = await import("../../src/lib/prisma");
  const { default: AuditPage } = await import("../../src/app/audit/page");
  const actor = await prisma.user.create({ data: { email: `stage9-audit-${randomUUID()}@p25.test` } });
  const displayedId = randomUUID();
  const hiddenId = randomUUID();
  const future = new Date("2099-01-01T00:00:00Z");

  async function page(query = {}) {
    return renderToStaticMarkup(await AuditPage({ searchParams: Promise.resolve(query) }));
  }

  try {
    await prisma.authAuditEvent.createMany({ data: [
      { actorId: actor.id, scope: "DEMO", action: "import.confirmed", details: { documentId: displayedId }, createdAt: future },
      { actorId: actor.id, scope: "REAL", action: "member.linked", details: { memberId: hiddenId }, createdAt: future },
      { actorId: actor.id, scope: "GLOBAL", action: "role.changed", details: { to: "membru" }, createdAt: future },
      { actorId: actor.id, scope: "HISTORICAL", action: "invitation.created",
        details: { email: "private-test@example.test", roleCode: "membru" }, createdAt: new Date("2099-01-02T00:00:00Z") },
    ] });
    roles.DEMO = ["casier"];
    roles.REAL = ["membru"];
    await expect(page()).rejects.toThrow(/404/);
    roles.DEMO = ["administrator"];
    const demo = await page();
    expect(demo).toContain(displayedId);
    expect(demo).not.toContain(hiddenId);
    expect(demo).not.toContain("private-test@example.test");
    roles.DEMO = [];
    roles.REAL = ["administrator"];
    const real = await page();
    expect(real).toContain(hiddenId);
    expect(real).not.toContain(displayedId);
    expect(real).not.toContain("private-test@example.test");
    expect(real.indexOf("Istoric")).toBeLessThan(real.indexOf(hiddenId));
    const filtered = await page({ action: "import.confirmed" });
    expect(filtered).not.toContain(hiddenId);
    expect(filtered).not.toContain(displayedId);
    expect(filtered).toContain("Nu există evenimente pentru selecția curentă.");
  } finally {
    await prisma.authAuditEvent.deleteMany({ where: { actorId: actor.id } });
    await prisma.user.delete({ where: { id: actor.id } });
    await prisma.$disconnect();
  }
}, 15000);
