ALTER TABLE "Transaction" ADD COLUMN "wrongTransferAt" TIMESTAMPTZ(6),
  ADD CONSTRAINT "Transaction_wrong_transfer_is_credit" CHECK ("wrongTransferAt" IS NULL OR "amountMinor" > 0);
