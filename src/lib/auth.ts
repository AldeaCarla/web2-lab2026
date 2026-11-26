import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { prisma } from "./prisma";
import { sendPasswordReset } from "./password-reset-delivery";

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32) {
  throw new Error("BETTER_AUTH_SECRET trebuie configurat cu cel puțin 32 de caractere.");
}

export const auth = betterAuth({
  secret,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => sendPasswordReset({ email: user.email, url }),
  },
  session: {
    // Better Auth/cookies enforce a maximum persistent cookie age of 400 days.
    expiresIn: 60 * 60 * 24 * 400,
    updateAge: 60 * 60 * 24,
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { disabledAt: true } });
          return user && !user.disabledAt ? undefined : false;
        },
      },
    },
  },
  user: {
    modelName: "User",
    fields: { name: "displayName" },
    additionalFields: {
      disabledAt: { type: "date", required: false, input: false },
    },
  },
  sessionModel: "Session",
  account: { modelName: "Account" },
  verification: { modelName: "Verification" },
  disabledPaths: ["/delete-user", "/delete-user/callback"],
  advanced: {
    database: { generateId: "uuid" },
  },
});
