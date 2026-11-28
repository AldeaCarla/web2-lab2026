CREATE TYPE "ImportDocumentKind" AS ENUM ('MAINTENANCE', 'ASSOCIATION', 'RESIDENT');

ALTER TABLE "Transaction" ADD COLUMN "description" TEXT;

CREATE TABLE "ImportDocument" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "kind" "ImportDocumentKind" NOT NULL,
    "scope" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "filename" TEXT NOT NULL,
    "fileBytes" BYTEA,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ImportDocument_pkey" PRIMARY KEY ("id", "environment")
);

CREATE UNIQUE INDEX "ImportDocument_environment_sha256_key" ON "ImportDocument"("environment", "sha256");
CREATE UNIQUE INDEX "ImportDocument_environment_kind_scope_periodStart_key"
    ON "ImportDocument"("environment", "kind", "scope", "periodStart");
