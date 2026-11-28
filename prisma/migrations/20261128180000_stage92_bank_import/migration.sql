-- The legacy partial index uses only the pre-existing enum values.
BEGIN;
ALTER TYPE "ImportDocumentKind" ADD VALUE 'BANK_STATEMENT';
ALTER TABLE "BankAccount" ADD COLUMN "importAccountCode" TEXT;
CREATE UNIQUE INDEX "BankAccount_environment_importAccountCode_key" ON "BankAccount"("environment", "importAccountCode");

CREATE UNIQUE INDEX "ImportDocument_legacy_scope_key"
ON "ImportDocument"("environment", "kind", "scope", "periodStart")
WHERE "kind" IN ('MAINTENANCE', 'ASSOCIATION', 'RESIDENT');
DROP INDEX "ImportDocument_environment_kind_scope_periodStart_key";

CREATE TABLE "BankImport" (
  "id" UUID NOT NULL,
  "environment" "Environment" NOT NULL,
  "bankAccountId" UUID NOT NULL,
  "format" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "periodEnd" DATE NOT NULL,
  "openingBalanceMinor" BIGINT,
  "closingBalanceMinor" BIGINT,
  "confirmed" BOOLEAN NOT NULL,
  CONSTRAINT "BankImport_pkey" PRIMARY KEY ("id", "environment"),
  CONSTRAINT "BankImport_demo_ron_check" CHECK ("environment" = 'DEMO' AND "currency" = 'RON'),
  CONSTRAINT "BankImport_id_environment_fkey" FOREIGN KEY ("id", "environment") REFERENCES "ImportDocument"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "BankImport_bankAccountId_environment_fkey" FOREIGN KEY ("bankAccountId", "environment") REFERENCES "BankAccount"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BankImport_id_environment_bankAccountId_key" ON "BankImport"("id", "environment", "bankAccountId");

ALTER TABLE "Statement"
  ADD COLUMN "openingBalanceSource" TEXT,
  ADD COLUMN "closingBalanceSource" TEXT,
  ADD COLUMN "bankImportId" UUID,
  ADD CONSTRAINT "Statement_bankImportId_environment_bankAccountId_fkey" FOREIGN KEY ("bankImportId", "environment", "bankAccountId")
    REFERENCES "BankImport"("id", "environment", "bankAccountId") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Statement_balance_sources_check" CHECK (
    ("openingBalanceSource" IS NULL OR ("openingBalanceMinor" IS NOT NULL AND "openingBalanceSource" IN ('DECLARED','DERIVED'))) AND
    ("closingBalanceSource" IS NULL OR ("closingBalanceMinor" IS NOT NULL AND "closingBalanceSource" IN ('DECLARED','DERIVED')))
  );
CREATE UNIQUE INDEX "Statement_id_environment_bankAccountId_key" ON "Statement"("id", "environment", "bankAccountId");

ALTER TABLE "Transaction"
  ADD COLUMN "bankAccountId" UUID,
  ADD COLUMN "bankIdNamespace" TEXT,
  ADD COLUMN "bankTransactionId" TEXT,
  ADD COLUMN "reference" TEXT,
  ADD COLUMN "fingerprint" CHAR(64),
  ADD COLUMN "payerName" TEXT,
  ADD COLUMN "payerIban" TEXT,
  ADD CONSTRAINT "Transaction_bank_account_matches_statement" FOREIGN KEY ("statementId", "environment", "bankAccountId")
    REFERENCES "Statement"("id", "environment", "bankAccountId") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Transaction_stable_identity_check" CHECK (
    ("bankIdNamespace" IS NULL AND "bankTransactionId" IS NULL) OR
    ("bankAccountId" IS NOT NULL AND "bankIdNamespace" IS NOT NULL AND "bankTransactionId" IS NOT NULL)
  );
CREATE UNIQUE INDEX "Transaction_id_environment_statementId_key" ON "Transaction"("id", "environment", "statementId");
CREATE UNIQUE INDEX "Transaction_bank_identity_key" ON "Transaction"("environment", "bankAccountId", "bankIdNamespace", "bankTransactionId");

CREATE TABLE "BankImportRow" (
  "importId" UUID NOT NULL,
  "environment" "Environment" NOT NULL,
  "position" INTEGER NOT NULL,
  "transactionId" UUID NOT NULL,
  "bankAccountId" UUID NOT NULL,
  "statementId" UUID NOT NULL,
  "decision" TEXT NOT NULL,
  CONSTRAINT "BankImportRow_import_matches_account" FOREIGN KEY ("importId", "environment", "bankAccountId")
    REFERENCES "BankImport"("id", "environment", "bankAccountId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "BankImportRow_statement_matches_account" FOREIGN KEY ("statementId", "environment", "bankAccountId")
    REFERENCES "Statement"("id", "environment", "bankAccountId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "BankImportRow_transaction_matches_statement" FOREIGN KEY ("transactionId", "environment", "statementId")
    REFERENCES "Transaction"("id", "environment", "statementId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "BankImportRow_pkey" PRIMARY KEY ("importId", "environment", "position"),
  CONSTRAINT "BankImportRow_importId_environment_fkey" FOREIGN KEY ("importId", "environment") REFERENCES "BankImport"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "BankImportRow_transactionId_environment_fkey" FOREIGN KEY ("transactionId", "environment") REFERENCES "Transaction"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BankImportRow_importId_environment_transactionId_key" ON "BankImportRow"("importId", "environment", "transactionId");
CREATE INDEX "BankImportRow_transactionId_environment_idx" ON "BankImportRow"("transactionId", "environment");
COMMIT;
