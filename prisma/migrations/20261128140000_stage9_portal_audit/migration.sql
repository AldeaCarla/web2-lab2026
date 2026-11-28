CREATE TYPE "AuditScope" AS ENUM ('DEMO', 'REAL', 'GLOBAL', 'HISTORICAL');

ALTER TABLE "AuthAuditEvent" ADD COLUMN "scope" "AuditScope" NOT NULL DEFAULT 'HISTORICAL';

UPDATE "AuthAuditEvent"
SET "details" = "details" - 'email'
WHERE "action" = 'invitation.created' AND "details" ? 'email';

CREATE INDEX "AuthAuditEvent_scope_createdAt_idx" ON "AuthAuditEvent"("scope", "createdAt");

CREATE TABLE "PortalMemberLink" (
    "userId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "environment" "Environment" NOT NULL DEFAULT 'REAL',
    CONSTRAINT "PortalMemberLink_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "PortalMemberLink_real_only" CHECK ("environment" = 'REAL'),
    CONSTRAINT "PortalMemberLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PortalMemberLink_memberId_environment_fkey" FOREIGN KEY ("memberId", "environment") REFERENCES "Member"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PortalMemberLink_memberId_environment_key" ON "PortalMemberLink"("memberId", "environment");
