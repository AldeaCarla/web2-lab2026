export function bankImportsEnabled() {
  if (process.env.P25_ENABLE_BANK_IMPORTS !== "1") return false;
  try {
    const url = new URL(process.env.DATABASE_URL ?? "");
    return url.protocol === "postgresql:" && ["127.0.0.1", "localhost"].includes(url.hostname)
      && url.port === "5433" && url.username === "p25_test" && url.pathname === "/p25_test";
  } catch {
    return false;
  }
}
