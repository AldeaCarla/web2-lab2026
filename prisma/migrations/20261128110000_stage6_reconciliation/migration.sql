CREATE TABLE "Reconciliation" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "transactionId" UUID NOT NULL,
    "obligationId" UUID NOT NULL,
    "score" INTEGER,
    "explanation" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Reconciliation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Reconciliation_transactionId_environment_fkey"
        FOREIGN KEY ("transactionId", "environment") REFERENCES "Transaction"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Reconciliation_obligationId_environment_fkey"
        FOREIGN KEY ("obligationId", "environment") REFERENCES "Obligation"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Reconciliation_transactionId_environment_key" ON "Reconciliation"("transactionId", "environment");
CREATE UNIQUE INDEX "Reconciliation_obligationId_environment_key" ON "Reconciliation"("obligationId", "environment");
