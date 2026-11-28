BEGIN;
-- DropForeignKey
ALTER TABLE "Reconciliation" DROP CONSTRAINT "Reconciliation_obligationId_environment_fkey";

-- DropIndex
DROP INDEX "Reconciliation_transactionId_environment_key";

-- AlterTable
ALTER TABLE "Apartment" ADD COLUMN     "code" TEXT NOT NULL DEFAULT gen_random_uuid()::text;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "returnPending" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Reconciliation" ADD COLUMN     "amountMinor" BIGINT,
ADD COLUMN     "apartmentId" UUID,
ADD COLUMN     "effectiveAt" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "PaymentIdentification" (
    "transactionId" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "apartmentId" UUID NOT NULL,
    "score" INTEGER,
    "explanation" TEXT,
    "confirmedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentIdentification_pkey" PRIMARY KEY ("transactionId","environment")
);

-- CreateTable
CREATE TABLE "AllocationRelease" (
    "id" UUID NOT NULL,
    "allocationId" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "effectiveAt" TIMESTAMPTZ(6) NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "AllocationRelease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankReturn" (
    "debitId" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "creditId" UUID NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "effectiveAt" TIMESTAMPTZ(6) NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "BankReturn_pkey" PRIMARY KEY ("debitId","environment")
);

-- CreateTable
CREATE TABLE "ReconciliationSetting" (
    "environment" "Environment" NOT NULL,
    "automaticThreshold" INTEGER NOT NULL DEFAULT 95,
    "manualThreshold" INTEGER NOT NULL DEFAULT 60,
    "newestFirst" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ReconciliationSetting_pkey" PRIMARY KEY ("environment")
);

-- CreateTable
CREATE TABLE "ApartmentIbanRule" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "apartmentId" UUID NOT NULL,
    "digest" CHAR(64) NOT NULL,
    "masked" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabledAt" TIMESTAMPTZ(6),

    CONSTRAINT "ApartmentIbanRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentIdentification_environment_apartmentId_idx" ON "PaymentIdentification"("environment", "apartmentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentIdentification_transactionId_environment_apartmentId_key" ON "PaymentIdentification"("transactionId", "environment", "apartmentId");

-- CreateIndex
CREATE INDEX "AllocationRelease_allocationId_environment_idx" ON "AllocationRelease"("allocationId", "environment");

-- CreateIndex
CREATE INDEX "BankReturn_creditId_environment_idx" ON "BankReturn"("creditId", "environment");

-- CreateIndex
CREATE INDEX "ApartmentIbanRule_environment_digest_idx" ON "ApartmentIbanRule"("environment", "digest");

-- CreateIndex
CREATE INDEX "ApartmentIbanRule_environment_apartmentId_idx" ON "ApartmentIbanRule"("environment", "apartmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Apartment_environment_code_key" ON "Apartment"("environment", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Obligation_id_environment_apartmentId_key" ON "Obligation"("id", "environment", "apartmentId");

-- CreateIndex
CREATE INDEX "Reconciliation_transactionId_environment_idx" ON "Reconciliation"("transactionId", "environment");

-- CreateIndex
CREATE UNIQUE INDEX "Reconciliation_id_environment_key" ON "Reconciliation"("id", "environment");

-- Preserve the original allocation ids, recorded metadata, and relationships.
UPDATE "Reconciliation" r
SET "amountMinor" = t."amountMinor", "effectiveAt" = t."bookedAt", "apartmentId" = o."apartmentId"
FROM "Transaction" t, "Obligation" o
WHERE t.id = r."transactionId" AND t.environment = r.environment
  AND o.id = r."obligationId" AND o.environment = r.environment;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Reconciliation" r JOIN "Obligation" o
      ON o.id = r."obligationId" AND o.environment = r.environment
    GROUP BY o.id, o.environment, o."amountMinor"
    HAVING sum(r."amountMinor") > o."amountMinor"
  ) THEN
    RAISE EXCEPTION 'Historical allocations exceed an obligation';
  END IF;
END $$;

INSERT INTO "PaymentIdentification" ("transactionId", environment, "apartmentId", score, explanation, "confirmedAt")
SELECT "transactionId", environment, "apartmentId", score, explanation, "createdAt" FROM "Reconciliation";

ALTER TABLE "Reconciliation"
  ALTER COLUMN "amountMinor" SET NOT NULL,
  ALTER COLUMN "apartmentId" SET NOT NULL,
  ALTER COLUMN "effectiveAt" SET NOT NULL,
  ADD CONSTRAINT "Reconciliation_positive_amount" CHECK ("amountMinor" > 0);
ALTER TABLE "AllocationRelease" ADD CONSTRAINT "AllocationRelease_positive_amount" CHECK ("amountMinor" > 0);
ALTER TABLE "BankReturn" ADD CONSTRAINT "BankReturn_valid_amount" CHECK ("amountMinor" > 0 AND "debitId" <> "creditId");
ALTER TABLE "ReconciliationSetting" ADD CONSTRAINT "ReconciliationSetting_valid_thresholds"
  CHECK (0 <= "manualThreshold" AND "manualThreshold" < "automaticThreshold" AND "automaticThreshold" <= 100);

WITH codes AS (
  SELECT id, environment, substring(label from '^Bloc A.*[Aa]p[.]? ([0-9]+)$') AS code
  FROM "Apartment"
), unique_codes AS (
  SELECT *, count(*) OVER (PARTITION BY environment, code) AS occurrences FROM codes WHERE code IS NOT NULL
)
UPDATE "Apartment" a SET code = (u.code::integer)::text
FROM unique_codes u WHERE a.id = u.id AND a.environment = u.environment AND u.occurrences = 1;

CREATE UNIQUE INDEX "ApartmentIbanRule_active_key" ON "ApartmentIbanRule"(environment, "apartmentId", digest)
WHERE "disabledAt" IS NULL;

-- AddForeignKey
ALTER TABLE "PaymentIdentification" ADD CONSTRAINT "PaymentIdentification_transactionId_environment_fkey" FOREIGN KEY ("transactionId", "environment") REFERENCES "Transaction"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentIdentification" ADD CONSTRAINT "PaymentIdentification_apartmentId_environment_fkey" FOREIGN KEY ("apartmentId", "environment") REFERENCES "Apartment"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reconciliation" ADD CONSTRAINT "Reconciliation_obligationId_environment_apartmentId_fkey" FOREIGN KEY ("obligationId", "environment", "apartmentId") REFERENCES "Obligation"("id", "environment", "apartmentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reconciliation" ADD CONSTRAINT "Reconciliation_transactionId_environment_apartmentId_fkey" FOREIGN KEY ("transactionId", "environment", "apartmentId") REFERENCES "PaymentIdentification"("transactionId", "environment", "apartmentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AllocationRelease" ADD CONSTRAINT "AllocationRelease_allocationId_environment_fkey" FOREIGN KEY ("allocationId", "environment") REFERENCES "Reconciliation"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankReturn" ADD CONSTRAINT "BankReturn_creditId_environment_fkey" FOREIGN KEY ("creditId", "environment") REFERENCES "Transaction"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankReturn" ADD CONSTRAINT "BankReturn_debitId_environment_fkey" FOREIGN KEY ("debitId", "environment") REFERENCES "Transaction"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApartmentIbanRule" ADD CONSTRAINT "ApartmentIbanRule_apartmentId_environment_fkey" FOREIGN KEY ("apartmentId", "environment") REFERENCES "Apartment"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
