-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Environment" AS ENUM ('DEMO', 'REAL');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRole" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "userId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("id","environment")
);

-- CreateTable
CREATE TABLE "Apartment" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Apartment_pkey" PRIMARY KEY ("id","environment")
);

-- CreateTable
CREATE TABLE "Member" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "displayName" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("id","environment")
);

-- CreateTable
CREATE TABLE "ApartmentAssignment" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "apartmentId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApartmentAssignment_pkey" PRIMARY KEY ("id","environment")
);

-- CreateTable
CREATE TABLE "BankAccount" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "label" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id","environment")
);

-- CreateTable
CREATE TABLE "Statement" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "bankAccountId" UUID NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "openingBalanceMinor" BIGINT,
    "closingBalanceMinor" BIGINT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Statement_pkey" PRIMARY KEY ("id","environment")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "statementId" UUID NOT NULL,
    "bookedAt" TIMESTAMPTZ(6) NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id","environment")
);

-- CreateTable
CREATE TABLE "Obligation" (
    "id" UUID NOT NULL,
    "environment" "Environment" NOT NULL,
    "apartmentId" UUID NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Obligation_pkey" PRIMARY KEY ("id","environment")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Role_code_key" ON "Role"("code");

-- CreateIndex
CREATE INDEX "UserRole_environment_userId_idx" ON "UserRole"("environment", "userId");

-- CreateIndex
CREATE INDEX "UserRole_roleId_idx" ON "UserRole"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "UserRole_userId_roleId_environment_key" ON "UserRole"("userId", "roleId", "environment");

-- CreateIndex
CREATE INDEX "Apartment_environment_label_idx" ON "Apartment"("environment", "label");

-- CreateIndex
CREATE INDEX "Member_environment_displayName_idx" ON "Member"("environment", "displayName");

-- CreateIndex
CREATE INDEX "ApartmentAssignment_environment_apartmentId_validFrom_idx" ON "ApartmentAssignment"("environment", "apartmentId", "validFrom");

-- CreateIndex
CREATE INDEX "ApartmentAssignment_environment_memberId_validFrom_idx" ON "ApartmentAssignment"("environment", "memberId", "validFrom");

-- CreateIndex
CREATE INDEX "BankAccount_environment_label_idx" ON "BankAccount"("environment", "label");

-- CreateIndex
CREATE INDEX "Statement_environment_bankAccountId_periodStart_idx" ON "Statement"("environment", "bankAccountId", "periodStart");

-- CreateIndex
CREATE INDEX "Transaction_environment_statementId_bookedAt_idx" ON "Transaction"("environment", "statementId", "bookedAt");

-- CreateIndex
CREATE INDEX "Obligation_environment_apartmentId_periodStart_idx" ON "Obligation"("environment", "apartmentId", "periodStart");

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApartmentAssignment" ADD CONSTRAINT "ApartmentAssignment_apartmentId_environment_fkey" FOREIGN KEY ("apartmentId", "environment") REFERENCES "Apartment"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApartmentAssignment" ADD CONSTRAINT "ApartmentAssignment_memberId_environment_fkey" FOREIGN KEY ("memberId", "environment") REFERENCES "Member"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Statement" ADD CONSTRAINT "Statement_bankAccountId_environment_fkey" FOREIGN KEY ("bankAccountId", "environment") REFERENCES "BankAccount"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_statementId_environment_fkey" FOREIGN KEY ("statementId", "environment") REFERENCES "Statement"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Obligation" ADD CONSTRAINT "Obligation_apartmentId_environment_fkey" FOREIGN KEY ("apartmentId", "environment") REFERENCES "Apartment"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma Schema Language does not currently express CHECK constraints.
ALTER TABLE "ApartmentAssignment"
  ADD CONSTRAINT "ApartmentAssignment_validTo_after_validFrom_check"
  CHECK ("validTo" IS NULL OR "validTo" > "validFrom");

ALTER TABLE "Statement"
  ADD CONSTRAINT "Statement_period_order_check"
  CHECK ("periodStart" <= "periodEnd");

ALTER TABLE "Obligation"
  ADD CONSTRAINT "Obligation_period_order_check"
  CHECK ("periodStart" <= "periodEnd");

