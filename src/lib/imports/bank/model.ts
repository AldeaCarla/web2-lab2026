export const bankFormats = ["csv", "xlsx"] as const;
export type BankFormat = typeof bankFormats[number];
export type BankRow = {
  position: number;
  date: string;
  amount: bigint;
  bankId: string | null;
  reference: string | null;
  description: string | null;
  payer: string | null;
  iban: string | null;
  balance: bigint | null;
};
export type BankStatement = {
  format: BankFormat;
  account: string;
  currency: "RON";
  start: string;
  end: string;
  opening: bigint | null;
  closing: bigint | null;
  rows: BankRow[];
};
