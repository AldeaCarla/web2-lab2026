import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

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
        await expect(service.bootstrapFirstAdministrator({ environments: ["DEMO", "REAL"], token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-blocked"), name: "Blocked", password: "Parola-test-123" })).rejects.toThrow();
        return;
      }
      await prisma.user.updateMany({ where: { id: { in: ownedStates.map(({ id }) => id) } }, data: { disabledAt: new Date() } });
      const attempts = await Promise.allSettled([
        service.bootstrapFirstAdministrator({ environments: ["DEMO", "REAL"], token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-a"), name: "Bootstrap A", password: "Parola-test-123" }),
        service.bootstrapFirstAdministrator({ environments: ["DEMO", "REAL"], token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-b"), name: "Bootstrap B", password: "Parola-test-123" }),
      ]);
      const successes = attempts.filter((result) => result.status === "fulfilled");
      expect(successes).toHaveLength(1);
      expect(attempts.filter((result) => result.status === "rejected")).toHaveLength(1);
      const bootstrappedId = successes[0].value.userId;
      createdIds.push(bootstrappedId);
      expect((await prisma.authSetup.findUniqueOrThrow({ where: { id: 1 } })).completedAt).not.toBeNull();
      expect(await prisma.userRole.count({ where: { userId: bootstrappedId, environment: { in: ["DEMO", "REAL"] }, role: { code: "administrator" } } })).toBe(2);
      await expect(service.bootstrapFirstAdministrator({ environments: ["DEMO", "REAL"], token: process.env.P25_BOOTSTRAP_TOKEN, email: email("bootstrap-repeat"), name: "Repeat", password: "Parola-test-123" })).rejects.toThrow();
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
    const invitation = await service.createInvitation(actorId, email("member-invite"), "membru", ["REAL"]);
    const accepted = await service.acceptInvitation(invitation.token, "Membru Test", "Parola-test-123");
    users.push(accepted.userId);
    const grants = await prisma.userRole.findMany({ where: { userId: accepted.userId }, include: { role: true } });
    expect(grants.map((grant) => grant.environment)).toEqual(["REAL"]);
    const created = await prisma.authAuditEvent.findMany({ where: { actorId, action: "invitation.created", scope: "GLOBAL" } });
    expect(created.length).toBeGreaterThan(0);
    expect(created.every(({ details }) => Object.keys(details).sort().join() === "invitationId,roleCode")).toBe(true);
    expect(await prisma.authAuditEvent.count({ where: { targetId: accepted.userId, action: "invitation.accepted" } })).toBe(1);
    await expect(service.acceptInvitation(invitation.token, "Retry", "Parola-test-123")).rejects.toThrow();
  });

  it("refuză invitația veche fără granturi și serializează invitațiile concurente pentru administrator", async () => {
    const legacyToken = randomBytes(32).toString("hex");
    const legacyEmail = email("legacy-no-grants");
    const legacy = await prisma.invitation.create({ data: {
      email: legacyEmail, roleCode: "administrator", invitedBy: actorId,
      tokenHash: createHash("sha256").update(legacyToken).digest("hex"),
      expiresAt: new Date(Date.now() + 60_000),
    } });
    await expect(service.acceptInvitation(legacyToken, "Invitat vechi", "Parola-test-123")).rejects.toThrow("nu mai este autorizată");
    expect(await prisma.user.count({ where: { email: legacyEmail } })).toBe(0);
    expect((await prisma.invitation.findUnique({ where: { id: legacy.id } })).acceptedAt).toBeNull();

    const invitations = await Promise.all(["parallel-invite-a", "parallel-invite-b"].map(name =>
      service.createInvitation(actorId, email(name), "administrator", ["REAL"])));
    const results = await Promise.allSettled(invitations.map(({ token }) =>
      service.acceptInvitation(token, "Administrator invitat", "Parola-test-123")));
    const accepted = results.flatMap(result => result.status === "fulfilled" ? [result.value.userId] : []);
    users.push(...accepted);
    expect(accepted).toHaveLength(1);
    expect(await prisma.userRole.findMany({ where: { userId: accepted[0] }, select: { environment: true } })).toEqual([{ environment: "REAL" }]);
    await service.deactivateUser(actorId, accepted[0]);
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
    const invitation = await service.createInvitation(actorId, email("reset"), "casier", ["DEMO", "REAL"]);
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
    await expect(service.createInvitation(cashier.id, email("forbidden"), "membru", ["REAL"])).rejects.toThrow("Acces interzis");
    await expect(service.changeUserRole(cashier.id, actorId, "casier", ["DEMO", "REAL"])).rejects.toThrow("Acces interzis");
    const invitation = await service.createInvitation(actorId, email("expired"), "casier", ["DEMO", "REAL"]);
    await prisma.invitation.update({ where: { tokenHash: (await import("node:crypto")).createHash("sha256").update(invitation.token).digest("hex") }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(service.acceptInvitation(invitation.token, "Expired", "Parola-test-123")).rejects.toThrow();
  });

  it("revocă sesiunea la dezactivare și nu permite autentificarea ulterioară", async () => {
    const invitation = await service.createInvitation(actorId, email("disable"), "casier", ["DEMO", "REAL"]);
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
      service.changeUserRole(actorId, targetA.id, "administrator", ["DEMO", "REAL"]),
      service.changeUserRole(actorId, targetB.id, "administrator", ["DEMO", "REAL"]),
    ]);
    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await prisma.user.count({ where: { disabledAt: null, grants: { some: { role: { code: "administrator" } } } } })).toBe(2);
    await expect(service.changeUserRole(actorId, actorId, "casier", ["DEMO", "REAL"])).rejects.toThrow("propriul rol");
    await expect(service.deactivateUser(actorId, actorId)).rejects.toThrow();
    const unpromoted = attempts[0].status === "fulfilled" ? targetB : targetA;
    await expect(service.changeUserRole(actorId, unpromoted.id, "administrator", ["DEMO", "REAL"])).rejects.toThrow("doi administratori");
    const promoted = attempts[0].status === "fulfilled" ? targetA : targetB;
    await service.deactivateUser(actorId, promoted.id);
    expect(await prisma.user.count({ where: { disabledAt: null, grants: { some: { role: { code: "administrator" } } } } })).toBe(1);
    await expect(service.changeUserRole(actorId, actorId, "casier", ["DEMO", "REAL"])).rejects.toThrow("propriul rol");
    await expect(service.deactivateUser(actorId, actorId)).rejects.toThrow();
    expect(await prisma.user.count({ where: { disabledAt: null, grants: { some: { role: { code: "administrator" } } } } })).toBe(1);
  });
  it("scopurile explicite nu permit acordarea implicită sau escaladarea concurentă", async () => {
    const target = await createUser("scope-target", "casier", ["REAL"]);
    await service.changeUserRole(actorId, target.id, "administrator", ["REAL"]);
    const cashier = await createUser("scope-cashier", "casier", ["REAL"]);
    const snapshot = async () => Promise.all([
      prisma.userRole.findMany({ where: { userId: { in: [actorId, target.id, cashier.id] } }, orderBy: { id: "asc" } }),
      prisma.invitation.count(), prisma.authAuditEvent.count(),
    ]);
    const before = await snapshot();
    await expect(service.createInvitation(target.id, email("outside"), "cenzor", ["DEMO"])).rejects.toThrow();
    await expect(service.createInvitation(actorId, email("implicit"), "cenzor", [])).rejects.toThrow();
    await expect(service.changeUserRole(target.id, cashier.id, "administrator", ["DEMO"])).rejects.toThrow();
    await expect(service.changeUserRole(target.id, actorId, "casier", ["REAL"])).rejects.toThrow();
    await expect(service.deactivateUser(target.id, actorId)).rejects.toThrow();
    expect(await snapshot()).toEqual(before);

    await service.changeUserRole(actorId, target.id, "administrator", ["DEMO"]);
    const attempts = await Promise.allSettled([
      service.createInvitation(target.id, email("demoted"), "cenzor", ["REAL"]),
      service.changeUserRole(target.id, cashier.id, "administrator", ["REAL"]),
    ]);
    expect(attempts.every(result => result.status === "rejected")).toBe(true);
    await service.deactivateUser(actorId, target.id);
    const invitation = await service.createInvitation(actorId, email("scoped-cenzor"), "cenzor", ["DEMO"]);
    const accepted = await service.acceptInvitation(invitation.token, "Cenzor", "Parola-test-123");
    users.push(accepted.userId);
    expect(await prisma.userRole.findMany({ where: { userId: accepted.userId }, select: { environment: true } })).toEqual([{ environment: "DEMO" }]);
  });

  it("respinge acțiunile server trimise direct de cenzor, fără scrieri", async () => {
    const invitation = await service.createInvitation(actorId, email("direct-cenzor"), "cenzor", ["DEMO", "REAL"]);
    const accepted = await service.acceptInvitation(invitation.token, "Cenzor", "Parola-test-123");
    users.push(accepted.userId);
    const session = await auth.api.signInEmail({ body: { email: email("direct-cenzor"), password: "Parola-test-123" }, returnHeaders: true });
    request.headers = new Headers({ cookie: session.headers.get("set-cookie") });
    const [reconciliation, finance, accounts, portal, authz] = await Promise.all([
      import("../../src/app/reconciliere/actions.ts"), import("../../src/app/finante/actions.ts"),
      import("../../src/app/actions/auth-admin.ts"), import("../../src/app/actions/portal-admin.ts"),
      import("../../src/lib/authz.ts"),
    ]);
    expect((await authz.getAuthorizedContext("DEMO")).roles).toEqual(["cenzor"]);
    const snapshot = async () => Promise.all([
      prisma.authAuditEvent.count(), prisma.reconciliation.findMany(), prisma.reconciliationSetting.findMany(),
      prisma.apartmentIbanRule.findMany(), prisma.penaltyPolicyVersion.findMany(), prisma.penaltyAdjustment.findMany(),
      prisma.obligation.findMany(), prisma.invitation.count(), prisma.userRole.count(), prisma.portalMemberLink.count(),
    ]);
    try {
      const before = await snapshot();
      const form = new FormData();
      for (const op of ["auto", "identify", "associate", "cancel", "return", "pendingReturn", "learnIban", "disableIban", "settings"]) {
        form.set("operation", op);
        for (const action of [reconciliation.reconcileDemo, reconciliation.reconcileReal]) {
          await expect(action({ message: "" }, form)).resolves.toMatchObject({ error: true, message: "Acces interzis." });
        }
      }
      for (const op of ["policy", "dueDate", "adjust"]) {
        form.set("operation", op);
        await expect(finance.saveDemoPenalty({ message: "" }, form)).resolves.toMatchObject({ error: true, message: "Acces interzis." });
      }
      await expect(accounts.inviteUser(email("blocked-cenzor"), "administrator", ["REAL"])).rejects.toThrow("Acces interzis");
      await expect(accounts.updateUserRole(accepted.userId, "administrator", ["REAL"])).rejects.toThrow("Acces interzis");
      await expect(accounts.disableUser(actorId)).rejects.toThrow("Acces interzis");
      for (const environment of ["DEMO", "REAL"]) {
        for (const op of ["assign", "end", "revoke"]) {
          form.set("operation", op);
          await expect(portal.managePortal(environment, form)).resolves.toMatchObject({ error: "Acces interzis." });
        }
      }
      expect(await snapshot()).toEqual(before);
    } finally {
      request.headers = new Headers();
    }
  });

  it("păstrează un administrator REAL sub restrângeri concurente și refuză invitația devenită neautorizată", async () => {
    const peer = await createUser("real-peer", "casier");
    await service.changeUserRole(actorId, peer.id, "administrator", ["DEMO", "REAL"]);
    const invitations = await Promise.all([actorId, peer.id].map((id, index) =>
      service.createInvitation(id, email(`stale-peer-${index}`), "cenzor", ["REAL"])));
    try {
      const attempts = await Promise.allSettled([
        service.deactivateUser(actorId, peer.id), service.deactivateUser(peer.id, actorId),
      ]);
      expect(attempts.map(result => result.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(await prisma.user.count({
        where: { disabledAt: null, grants: { some: { environment: "REAL", role: { code: "administrator" } } } },
      })).toBe(1);
      const disabled = attempts[0].status === "fulfilled" ? 1 : 0;
      await expect(service.acceptInvitation(invitations[disabled].token, "Invitație veche", "Parola-test-123")).rejects.toThrow("nu mai este autorizată");
      expect(await prisma.user.count({ where: { email: email(`stale-peer-${disabled}`) } })).toBe(0);
    } finally {
      await prisma.user.update({ where: { id: actorId }, data: { disabledAt: null } });
      await prisma.user.update({ where: { id: peer.id }, data: { disabledAt: new Date() } });
    }
  });

  it("limitează portalul REAL la atribuirea activă și serializează schimbarea locatarului", async () => {
    const { updatePortalAssignment, removePortalAccess, endPortalAssignment } = await import("../../src/lib/portal/admin");
    const { loadMemberPortal } = await import("../../src/lib/portal/data");
    const old = await createUser("portal-old", "membru", ["REAL"]);
    const next = await createUser("portal-next", "membru", ["REAL"]);
    const other = await createUser("portal-other", "membru", ["REAL"]);
    const demoOnly = await createUser("portal-demo", "membru", ["DEMO"]);
    const cashier = await createUser("portal-cashier", "casier");
    const apartmentId = randomUUID();
    const label = "T9-" + suffix;
    const day = (date) => new Date(date + "T00:00:00Z");
    const actor = (userId, validFrom, replace = false, memberId = "") => ({ userId, memberId, apartmentId, validFrom, replace });
    const asOf = day("2041-05-20");
    await prisma.apartment.createMany({ data: [
      { id: apartmentId, environment: "REAL", label },
      { id: apartmentId, environment: "DEMO", label: label + "-DEMO" },
    ] });
    let bank;
    let statement;
    try {
      expect(await loadMemberPortal(old.id, asOf)).toBeNull();
      await expect(updatePortalAssignment(cashier.id, actor(old.id, "2041-01-01"))).rejects.toThrow(/Acces/);
      await expect(updatePortalAssignment(actorId, actor(demoOnly.id, "2041-01-01"))).rejects.toThrow(/REAL/);
      await updatePortalAssignment(actorId, actor(old.id, "2041-01-01"));
      const oldLink = await prisma.portalMemberLink.findUniqueOrThrow({ where: { userId: old.id } });
      await expect(updatePortalAssignment(actorId, actor(other.id, "2041-02-01", false, oldLink.memberId))).rejects.toThrow(/altui cont/);
      const oldEvent = await prisma.authAuditEvent.findFirst({ where: { targetId: old.id, action: "member.linked" } });
      expect(oldEvent).toMatchObject({ scope: "REAL", actorId });
      await expect(updatePortalAssignment(actorId, actor(next.id, "2041-03-15"))).rejects.toThrow(/suprapune/);
      expect(await prisma.member.count({ where: { environment: "REAL", displayName: "portal-next" } })).toBe(0);
      expect(await prisma.authAuditEvent.count({ where: { targetId: next.id, action: "member.linked" } })).toBe(0);
      const candidates = [next, other];
      const results = await Promise.allSettled(candidates.map((user) => updatePortalAssignment(actorId, actor(user.id, "2041-03-15", true))));
      expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      const current = candidates[results.findIndex(({ status }) => status === "fulfilled")];
      const currentLink = await prisma.portalMemberLink.findUniqueOrThrow({ where: { userId: current.id } });
      const history = await prisma.apartmentAssignment.findMany({ where: { apartmentId, environment: "REAL" }, orderBy: { validFrom: "asc" } });
      expect(history).toHaveLength(2);
      expect(history[0].validTo).toEqual(day("2041-03-15"));
      expect(history[1]).toMatchObject({ memberId: currentLink.memberId, validFrom: day("2041-03-15"), validTo: null });

      const makeObligation = (environment, start, end, amountMinor) => prisma.obligation.create({
        data: { environment, apartmentId, periodStart: day(start), periodEnd: day(end), amountMinor },
      });
      await makeObligation("REAL", "2041-01-01", "2041-01-31", 1100n);
      await makeObligation("REAL", "2041-03-01", "2041-03-31", 2200n);
      await makeObligation("REAL", "2041-03-16", "2041-03-31", 3300n);
      const april = await makeObligation("REAL", "2041-04-01", "2041-04-30", 6000n);
      await makeObligation("DEMO", "2041-04-01", "2041-04-30", 9900n);
      bank = await prisma.bankAccount.create({ data: { environment: "REAL", label } });
      statement = await prisma.statement.create({ data: {
        environment: "REAL", bankAccountId: bank.id, periodStart: day("2041-03-01"), periodEnd: day("2041-05-31"),
      } });
      for (const [date, amountMinor] of [["2041-03-14", 1000n], ["2041-03-15", 2000n], ["2041-05-22", 3000n]]) {
        const transaction = await prisma.transaction.create({ data: {
          environment: "REAL", statementId: statement.id, bookedAt: day(date), amountMinor, description: "Detaliu bancar privat",
        } });
        await prisma.paymentIdentification.create({ data: { environment: "REAL", transactionId: transaction.id, apartmentId } });
        await prisma.reconciliation.create({ data: { environment: "REAL", transactionId: transaction.id,
          obligationId: april.id, apartmentId, amountMinor, effectiveAt: transaction.bookedAt } });
      }

      const formerAdvance = await prisma.transaction.create({ data: {
        environment: "REAL", statementId: statement.id, bookedAt: day("2041-03-14"), amountMinor: 4321n,
      } });
      await prisma.paymentIdentification.create({ data: { environment: "REAL", transactionId: formerAdvance.id, apartmentId } });
      expect((await loadMemberPortal(old.id, day("2041-03-14"))).advance).toBe(4321n);
      expect(await loadMemberPortal(old.id, day("2041-03-14"))).toMatchObject({
        apartment: label, obligations: [{ amountMinor: 1100n }], payments: [],
      });
      expect(await loadMemberPortal(old.id, day("2041-03-15"))).toBeNull();
      const portal = await loadMemberPortal(current.id, asOf);
      expect(portal).toEqual({
        apartment: label, advance: 0n,
        obligations: [{ periodStart: day("2041-04-01"), dueAt: null, amountMinor: 6000n, paid: 3000n, remaining: 3000n, status: "Achitată parțial",
          penalty: { gross: null, waived: null, remaining: null } }],
        payments: [{ bookedAt: day("2041-03-15"), amountMinor: 2000n, periodStart: day("2041-04-01") }],
      });

      const original = await prisma.reconciliation.findFirstOrThrow({
        where: { obligationId: april.id, environment: "REAL", amountMinor: 2000n },
      });
      await prisma.allocationRelease.create({ data: {
        environment: "REAL", allocationId: original.id, amountMinor: 500n,
        effectiveAt: day("2041-04-12"), reason: "Corecție sintetică",
      } });
      await prisma.reconciliation.create({ data: {
        environment: "REAL", transactionId: original.transactionId, apartmentId, obligationId: april.id,
        amountMinor: 500n, effectiveAt: day("2041-04-13"),
      } });
      expect((await loadMemberPortal(current.id, day("2041-04-11"))).obligations[0].paid).toBe(3000n);
      expect((await loadMemberPortal(current.id, day("2041-04-12"))).obligations[0].paid).toBe(2500n);
      const corrected = await loadMemberPortal(current.id, day("2041-04-13"));
      expect(corrected.obligations[0].paid).toBe(3000n);
      expect((await loadMemberPortal(current.id, day("2041-04-12"))).advance).toBe(500n);
      expect(corrected.advance).toBe(0n);
      expect(corrected.payments.map(({ amountMinor }) => amountMinor)).toEqual([500n, -500n, 2000n]);

      const conflict = await prisma.apartmentAssignment.create({ data: {
        environment: "REAL", apartmentId, memberId: oldLink.memberId,
        validFrom: day("2041-04-10"), validTo: day("2041-04-11"),
      } });
      try {
        expect(await loadMemberPortal(current.id, asOf)).toBeNull();
      } finally {
        await prisma.apartmentAssignment.delete({ where: { id_environment: { id: conflict.id, environment: "REAL" } } });
      }

      await service.changeUserRole(actorId, current.id, "casier", ["DEMO", "REAL"]);
      expect(await loadMemberPortal(current.id, asOf)).toBeNull();
      await service.changeUserRole(actorId, current.id, "membru", ["REAL"]);
      expect(await loadMemberPortal(current.id, asOf)).toBeNull();
      await updatePortalAssignment(actorId, actor(current.id, "2041-03-15", false, currentLink.memberId));
      expect(await loadMemberPortal(current.id, asOf)).not.toBeNull();
      await endPortalAssignment(actorId, current.id, history[1].id, "2041-05-20");
      expect(await loadMemberPortal(current.id, asOf)).toBeNull();
      await removePortalAccess(actorId, current.id);
      expect(await loadMemberPortal(current.id, day("2041-05-19"))).toBeNull();
      await service.deactivateUser(actorId, old.id);
      expect(await loadMemberPortal(old.id, day("2041-02-01"))).toBeNull();
      expect(await prisma.apartmentAssignment.count({ where: { apartmentId, environment: "REAL" } })).toBe(2);
    } finally {
      const members = await prisma.apartmentAssignment.findMany({ where: { apartmentId, environment: "REAL" }, select: { memberId: true } });
      await prisma.$transaction([
        prisma.allocationRelease.deleteMany({ where: { allocation: { apartmentId, environment: "REAL" } } }),
        prisma.reconciliation.deleteMany({ where: { obligation: { apartmentId, environment: "REAL" } } }),
        prisma.paymentIdentification.deleteMany({ where: { apartmentId, environment: "REAL" } }),
        ...(statement ? [
          prisma.transaction.deleteMany({ where: { statementId: statement.id } }),
          prisma.statement.delete({ where: { id_environment: { id: statement.id, environment: "REAL" } } }),
        ] : []),
        ...(bank ? [prisma.bankAccount.delete({ where: { id_environment: { id: bank.id, environment: "REAL" } } })] : []),
        prisma.obligation.deleteMany({ where: { apartmentId } }),
        prisma.portalMemberLink.deleteMany({ where: { userId: { in: [old.id, next.id, other.id] } } }),
        prisma.apartmentAssignment.deleteMany({ where: { apartmentId } }),
        prisma.member.deleteMany({ where: { environment: "REAL", id: { in: members.map(({ memberId }) => memberId) } } }),
        prisma.apartment.deleteMany({ where: { id: apartmentId } }),
      ]);
    }
  }, 15000);

  it("auditează modificarea scadenței doar pentru administrator în mediul DEMO", async () => {
    const { setDemoDueDate } = await import("../../src/lib/finances/settings");
    const { getFinances } = await import("../../src/lib/finances/data");
    const cashier = await createUser("penalty-cashier", "casier");
    const environment = "DEMO";
    const apartment = await prisma.apartment.create({ data: { environment, label: "T9-scadență-" + suffix } });
    const dueAt = new Date("2079-07-12T00:00:00Z");
    const obligation = await prisma.obligation.create({ data: {
      environment, apartmentId: apartment.id, amountMinor: 1250n,
      periodStart: new Date("2079-07-01T00:00:00Z"), periodEnd: new Date("2079-07-31T00:00:00Z"),
    } });
    try {
      await expect(setDemoDueDate(cashier.id, obligation.id, dueAt)).rejects.toThrow(/Acces/);
      expect(await prisma.authAuditEvent.count({ where: { actorId: cashier.id } })).toBe(0);
      const version = (await getFinances(environment)).balances.find(row => row.id === obligation.id).version;
      await expect(setDemoDueDate(actorId, obligation.id, dueAt, version)).resolves.toBeUndefined();
      expect(await prisma.obligation.findUnique({ where: { id_environment: { id: obligation.id, environment } } })).toMatchObject({ dueAt });
      expect(await prisma.authAuditEvent.findFirst({ where: { actorId, action: "penalty.dueDate.changed" } })).toMatchObject({
        scope: "DEMO", details: { obligationId: obligation.id, previous: null, next: "2079-07-12" },
      });
      await expect(setDemoDueDate(actorId, randomUUID(), dueAt, version)).rejects.toThrow(/nu există/);
      expect(await prisma.authAuditEvent.count({ where: { actorId, action: "penalty.dueDate.changed" } })).toBe(1);
    } finally {
      await prisma.obligation.delete({ where: { id_environment: { id: obligation.id, environment } } });
      await prisma.apartment.delete({ where: { id_environment: { id: apartment.id, environment } } });
    }
  });

});
