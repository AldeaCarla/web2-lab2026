import { createHmac } from "node:crypto";
import type { AppEnvironment } from "../authz";

export function ibanRuleKey(environment: AppEnvironment, value: string | null) {
  if (!value) return null;
  const iban = value.replace(/\s+/g, "").toUpperCase();
  const demoKey = process.env.P25_IBAN_HMAC_DEMO;
  const realKey = process.env.P25_IBAN_HMAC_REAL;
  const key = environment === "DEMO" ? demoKey : realKey;
  if (!key || key.length < 32 || (demoKey && realKey && demoKey === realKey)
    || !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return null;
  return {
    digest: createHmac("sha256", key).update(iban).digest("hex"),
    masked: iban.slice(0, 2) + "••••" + iban.slice(-4),
  };
}

export function maskIbans(value: string) {
  return value.replace(/\b[A-Z]{2}\s*\d{2}(?:\s*[A-Z0-9]){11,30}\b/gi, (text) => {
    const normalized = text.replace(/\s+/g, "").toUpperCase();
    return normalized.slice(0, 2) + "••••" + normalized.slice(-4);
  });
}
