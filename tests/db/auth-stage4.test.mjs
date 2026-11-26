import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

let prisma;
let auth;
let service;
let pool;
const suffix = randomUUID();
const email = (name) => `${name}-${suffix}@p25.test`;
const users = [];
let actorId;

async function createUser(name, roleCode, environments = ["DEMO", "REAL"]) {
  const user = await prisma.user.create({ data: { email: email(name), displayName: name } });
  users.push(user.id);
  if (roleCode) {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
    for (const environment of environments) await prisma.userRole.create({ data: { userId: user.id, roleId: role.id, environment } });
  }
  return user;
}

describe.skipIf(process.env.P25_TEST_MODE !== "1")("Etapa 4 — autentificare și autorizare", () => {
  beforeAll(async () => {
    const verified = await createVerifiedTestPool();
    pool = verified.pool;
    process.env.DATABASE_URL = verified.connectionString;
    process.env.P25_TEST_DATABASE_URL = verified.connectionString;
    process.env.P25_TEST_MODE = "1";
    process.env.BETTER_AUTH_SECRET = "p25-isolated-test-secret-never-used-outside-tests";
    process.env.BETTER_AUTH_URL = "http://localhost:3000";
    ({ prisma } = await import("../../src/lib/prisma.ts"));
    ({ auth } = await import("../../src/lib/auth.ts"));
    service = await import("../../src/lib/account-management.ts");
    actorId = (await createUser("admin", "administrator")).id;
  });

  afterAll(async () => {
    if (users.length) {
      await prisma.authAuditEvent.deleteMany({ where: { OR: [{ actorId: { in: users } }, { targetId: { in: users } }] } });
      await prisma.invitation.deleteMany({ where: { invitedBy: { in: users } } });
      await prisma.session.deleteMany({ where: { userId: { in: users } } });
      await prisma.account.deleteMany({ where: { userId: { in: users } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: users } } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    }
    await prisma?.$disconnect();
    await pool?.end();
  });

  it("creează un singur administrator prin bootstrap, inclusiv la două cereri concurente", async () => {
    const previousToken = process.env.P25_BOOTSTRAP_TOKEN;
    const setupBefore = await prisma.authSetup.findUnique({ where: { id: 1 } });
    const activeAdmins = await prisma.user.findMany({
      where: { disabledAt: null, grants: { some: { role: { code: "administrator" } } } },
      select: { id: true, disabledAt: true },
    });
    const foreignAdmins = activeAdmins.filter(({ id }) => !users.includes(id));
    const ownedStates = activeAdmins.filter(({ id }) => users.includes(id));
    const createdIds = [];
    const bootstrapEmails = [email("bootstrap-a"), email("bootstrap-b"), email("bootstrap-repeat"), email("bootstrap-blocked")];
    process.env.P25_BOOTSTRAP_TOKEN = "isolated-bootstrap-test-token-32-characters";
    try {
      if (foreignAdmins.length || setupBefore?.completedAt) {
        await expect(service.bootstrapFirstAdministrator({ token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-blocked"), name: "Blocked", password: "Parola-test-123" })).rejects.toThrow();
        return;
      }
      await prisma.user.updateMany({ where: { id: { in: ownedStates.map(({ id }) => id) } }, data: { disabledAt: new Date() } });
      const attempts = await Promise.allSettled([
        service.bootstrapFirstAdministrator({ token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-a"), name: "Bootstrap A", password: "Parola-test-123" }),
        service.bootstrapFirstAdministrator({ token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-b"), name: "Bootstrap B", password: "Parola-test-123" }),
      ]);
      const successes = attempts.filter((result) => result.status === "fulfilled");
      expect(successes).toHaveLength(1);
      expect(attempts.filter((result) => result.status === "rejected")).toHaveLength(1);
      const bootstrappedId = successes[0].value.userId;
      createdIds.push(bootstrappedId);
      expect((await prisma.authSetup.findUniqueOrThrow({ where: { id: 1 } })).completedAt).not.toBeNull();
      expect(await prisma.userRole.count({ where: { userId: bootstrappedId, environment: { in: ["DEMO", "REAL"] }, role: { code: "administrator" } } })).toBe(2);
      await expect(service.bootstrapFirstAdministrator({ token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-repeat"), name: "Repeat", password: "Parola-test-123" })).rejects.toThrow();
    } finally {
      const createdByBootstrap = await prisma.user.findMany({ where: { email: { in: bootstrapEmails } }, select: { id: true } });
      const cleanupIds = [...new Set([...createdIds, ...createdByBootstrap.map(({ id }) => id)])];
      if (cleanupIds.length) {
        await prisma.authAuditEvent.deleteMany({ where: { OR: [{ actorId: { in: cleanupIds } }, { targetId: { in: cleanupIds } }] } });
        await prisma.account.deleteMany({ where: { userId: { in: cleanupIds } } });
        await prisma.userRole.deleteMany({ where: { userId: { in: cleanupIds } } });
        await prisma.user.deleteMany({ where: { id: { in: cleanupIds } } });
      }
      await prisma.authSetup.update({ where: { id: 1 }, data: { completedAt: setupBefore?.completedAt ?? null } });
      for (const state of ownedStates) await prisma.user.update({ where: { id: state.id }, data: { disabledAt: state.disabledAt } });
      if (previousToken === undefined) delete process.env.P25_BOOTSTRAP_TOKEN;
      else process.env.P25_BOOTSTRAP_TOKEN = previousToken;
    }
  });

  it("permite doar acceptarea unei invitații valide și cu o singură utilizare", async () => {
    const invitation = await service.createInvitation(actorId, email("member-invite"), "membru");
    const accepted = await service.acceptInvitation(invitation.token, "Membru Test", "Parola-test-123");
    users.push(accepted.userId);
    const grants = await prisma.userRole.findMany({ where: { userId: accepted.userId }, include: { role: true } });
    expect(grants.map((grant) => grant.environment)).toEqual(["REAL"]);
    expect(await prisma.authAuditEvent.count({ where: { targetId: accepted.userId, action: "invitation.accepted" } })).toBe(1);
    await expect(service.acceptInvitation(invitation.token, "Retry", "Parola-test-123")).rejects.toThrow();
  });

  it("respinge înregistrarea publică și autentificarea cu parolă greșită", async () => {
    const { POST } = await import("../../src/app/api/auth/[...all]/route.ts");
    const signup = await POST(new Request("http://localhost:3000/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: email("open-signup"), password: "Parola-test-123", name: "Public" }) }));
    expect(signup.status).toBe(403);
    const deletion = await POST(new Request("http://localhost:3000/api/auth/delete-user", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));
    expect(deletion.status).toBe(404);
    await expect(auth.api.signInEmail({ body: { email: email("absent"), password: "Parola-gresita-123" } })).rejects.toThrow();
  });

  it("produce un link temporar de resetare prin sender-ul injectat, fără provider extern", async () => {
    const invitation = await service.createInvitation(actorId, email("reset"), "casier");
    const accepted = await service.acceptInvitation(invitation.token, "Reset Test", "Parola-test-123");
    users.push(accepted.userId);
    const delivery = await import("../../src/lib/password-reset-delivery.ts");
    const previousIdentifiers = new Set((await prisma.verification.findMany({ where: { identifier: { startsWith: "reset-password:" } }, select: { identifier: true } })).map(({ identifier }) => identifier));
    let sent;
    delivery.configurePasswordResetSender(async (message) => { sent = message; });
    await auth.api.requestPasswordReset({ body: { email: email("reset"), redirectTo: "http://localhost:3000/reset-password" } });
    expect(sent.email).toBe(email("reset"));
    expect(sent.url).toContain("/reset-password/");
    const createdIdentifiers = (await prisma.verification.findMany({ where: { identifier: { startsWith: "reset-password:" } }, select: { identifier: true } }))
      .map(({ identifier }) => identifier).filter((identifier) => !previousIdentifiers.has(identifier));
    expect(createdIdentifiers.length).toBeGreaterThan(0);
    await prisma.verification.deleteMany({ where: { identifier: { in: createdIdentifiers } } });
    delivery.configurePasswordResetSender(undefined);
  });

  it("respinge invitațiile expirate și invitarea de către non-administratori", async () => {
    const cashier = await createUser("cashier", "casier");
    await expect(service.createInvitation(cashier.id, email("forbidden"), "membru")).rejects.toThrow("Acces interzis");
    await expect(service.changeUserRole(cashier.id, actorId, "casier")).rejects.toThrow("Acces interzis");
    const invitation = await service.createInvitation(actorId, email("expired"), "casier");
    await prisma.invitation.update({ where: { tokenHash: (await import("node:crypto")).createHash("sha256").update(invitation.token).digest("hex") }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(service.acceptInvitation(invitation.token, "Expired", "Parola-test-123")).rejects.toThrow();
  });

  it("revocă sesiunea la dezactivare și nu permite autentificarea ulterioară", async () => {
    const invitation = await service.createInvitation(actorId, email("disable"), "casier");
    const accepted = await service.acceptInvitation(invitation.token, "Disable Test", "Parola-test-123");
    users.push(accepted.userId);
    const signedIn = await auth.api.signInEmail({ body: { email: email("disable"), password: "Parola-test-123" }, returnHeaders: true });
    const secondSession = await auth.api.signInEmail({ body: { email: email("disable"), password: "Parola-test-123" }, returnHeaders: true });
    expect(signedIn.response.user.id).toBe(accepted.userId);
    expect(await prisma.session.count({ where: { userId: accepted.userId } })).toBe(2);
    const { POST } = await import("../../src/app/api/auth/[...all]/route.ts");
    const changed = await POST(new Request("http://localhost:3000/api/auth/change-password", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", cookie: secondSession.headers.get("set-cookie") ?? "" },
      body: JSON.stringify({ currentPassword: "Parola-test-123", newPassword: "Parola-noua-456", revokeOtherSessions: false }),
    }));
    expect(changed.status).toBe(200);
    expect(await prisma.session.count({ where: { userId: accepted.userId } })).toBe(1);
    await service.deactivateUser(actorId, accepted.userId);
    expect(await prisma.session.count({ where: { userId: accepted.userId } })).toBe(0);
    await expect(auth.api.signInEmail({ body: { email: email("disable"), password: "Parola-noua-456" } })).rejects.toThrow();
  });

  it("serializează promovări și nu permite al treilea administrator", async () => {
    const targetA = await createUser("candidate-a", "casier");
    const targetB = await createUser("candidate-b", "casier");
    const attempts = await Promise.allSettled([
      service.changeUserRole(actorId, targetA.id, "administrator"),
      service.changeUserRole(actorId, targetB.id, "administrator"),
    ]);
    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await prisma.user.count({ where: { disabledAt: null, grants: { some: { role: { code: "administrator" } } } } })).toBe(2);
    await expect(service.changeUserRole(actorId, actorId, "casier")).rejects.toThrow("propriul rol");
    await expect(service.deactivateUser(actorId, actorId)).rejects.toThrow();
    const unpromoted = attempts[0].status === "fulfilled" ? targetB : targetA;
    await expect(service.changeUserRole(actorId, unpromoted.id, "administrator")).rejects.toThrow("doi administratori");
    const promoted = attempts[0].status === "fulfilled" ? targetA : targetB;
    await service.deactivateUser(actorId, promoted.id);
    expect(await prisma.user.count({ where: { disabledAt: null, grants: { some: { role: { code: "administrator" } } } } })).toBe(1);
    await expect(service.changeUserRole(actorId, actorId, "casier")).rejects.toThrow("propriul rol");
    await expect(service.deactivateUser(actorId, actorId)).rejects.toThrow();
    expect(await prisma.user.count({ where: { disabledAt: null, grants: { some: { role: { code: "administrator" } } } } })).toBe(1);
  });
});
