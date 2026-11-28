DROP INDEX "Reconciliation_obligationId_environment_key";
CREATE INDEX "Reconciliation_obligationId_environment_idx" ON "Reconciliation"("obligationId", "environment");

ALTER TABLE "Obligation" ADD COLUMN "dueAt" DATE;

CREATE TABLE "PenaltySetting" (
    "environment" "Environment" NOT NULL,
    "dailyBasisPoints" INTEGER NOT NULL CHECK ("dailyBasisPoints" BETWEEN 0 AND 10000),
    CONSTRAINT "PenaltySetting_pkey" PRIMARY KEY ("environment")
);
