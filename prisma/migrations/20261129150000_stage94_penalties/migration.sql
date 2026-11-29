-- CreateTable
CREATE TABLE "PenaltyPolicyVersion" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "startsOn" DATE NOT NULL,
    "dailyBasisPoints" INTEGER NOT NULL,
    "capBasisPoints" INTEGER NOT NULL,
    "graceDays" INTEGER NOT NULL,
    "actorId" UUID NOT NULL,
    "recordedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PenaltyPolicyVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PenaltyAssessment" (
    "obligationId" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "policyId" UUID NOT NULL,
    "dueAt" DATE NOT NULL,
    "firstDay" DATE NOT NULL,
    "principalMinor" BIGINT NOT NULL,
    "graceDays" INTEGER NOT NULL,
    "capBasisPoints" INTEGER NOT NULL,

    CONSTRAINT "PenaltyAssessment_pkey" PRIMARY KEY ("obligationId","environment")
);

-- CreateTable
CREATE TABLE "PenaltyAdjustment" (
    "id" UUID NOT NULL,
    "obligationId" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "grossMinor" BIGINT NOT NULL,
    "remainingMinor" BIGINT NOT NULL,
    "rawNumerator" DECIMAL(30,0) NOT NULL,
    "day" DATE NOT NULL,
    "recordedAt" TIMESTAMPTZ(6) NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" UUID NOT NULL,
    "reversalId" UUID,

    CONSTRAINT "PenaltyAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PenaltyPolicyVersion_environment_startsOn_key" ON "PenaltyPolicyVersion"("environment", "startsOn");

-- CreateIndex
CREATE UNIQUE INDEX "PenaltyPolicyVersion_id_environment_key" ON "PenaltyPolicyVersion"("id", "environment");

-- CreateIndex
CREATE INDEX "PenaltyAdjustment_obligationId_environment_recordedAt_idx" ON "PenaltyAdjustment"("obligationId", "environment", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PenaltyAdjustment_id_obligationId_environment_key" ON "PenaltyAdjustment"("id", "obligationId", "environment");

-- AddForeignKey
ALTER TABLE "PenaltyPolicyVersion" ADD CONSTRAINT "PenaltyPolicyVersion_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenaltyAssessment" ADD CONSTRAINT "PenaltyAssessment_obligationId_environment_fkey" FOREIGN KEY ("obligationId", "environment") REFERENCES "Obligation"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenaltyAssessment" ADD CONSTRAINT "PenaltyAssessment_policyId_environment_fkey" FOREIGN KEY ("policyId", "environment") REFERENCES "PenaltyPolicyVersion"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenaltyAdjustment" ADD CONSTRAINT "PenaltyAdjustment_obligationId_environment_fkey" FOREIGN KEY ("obligationId", "environment") REFERENCES "Obligation"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenaltyAdjustment" ADD CONSTRAINT "PenaltyAdjustment_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenaltyAdjustment" ADD CONSTRAINT "PenaltyAdjustment_reversalId_obligationId_environment_fkey" FOREIGN KEY ("reversalId", "obligationId", "environment") REFERENCES "PenaltyAdjustment"("id", "obligationId", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PenaltyPolicyVersion" ADD CONSTRAINT "PenaltyPolicyVersion_demo_parameters" CHECK (
    "environment" = 'DEMO' AND "dailyBasisPoints" BETWEEN 0 AND 10000
    AND "capBasisPoints" BETWEEN 0 AND 10000 AND "graceDays" >= 0
);
ALTER TABLE "PenaltyAssessment" ADD CONSTRAINT "PenaltyAssessment_demo_terms" CHECK (
    "environment" = 'DEMO' AND "principalMinor" > 0 AND "graceDays" >= 0
    AND "capBasisPoints" BETWEEN 1 AND 10000 AND "firstDay" > "dueAt"
);
ALTER TABLE "PenaltyAdjustment" ADD CONSTRAINT "PenaltyAdjustment_demo_amounts" CHECK (
    "environment" = 'DEMO' AND "amountMinor" > 0 AND "rawNumerator" >= 0
    AND "remainingMinor" BETWEEN 0 AND "grossMinor" AND length(btrim("reason")) BETWEEN 1 AND 200
);
