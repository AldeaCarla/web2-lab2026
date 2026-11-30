import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";

export async function seedStage95(pool, password = randomBytes(24).toString("base64url"), { portal = true } = {}) {
  const hash = await hashPassword(password);
  const accounts = {};
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const [key, role, scopes] of [
      ["administrator", "administrator", ["DEMO", "REAL"]],
      ["casier", "casier", ["DEMO", "REAL"]],
      ["cenzor", "cenzor", ["DEMO"]],
      ["membru-demo", "membru", ["DEMO"]],
      ["membru-real", "membru", ["REAL"]],
    ]) {
      const id = randomUUID();
      const email = `${key}@p25.test`;
      accounts[key] = { id, email, password };
      await client.query('INSERT INTO "User" (id,email,"displayName","updatedAt") VALUES ($1,$2,$3,now())', [id, email, key]);
      await client.query(`INSERT INTO "Account" (id,"accountId","providerId","userId",password,"updatedAt")
        VALUES ($1,$2::text,'credential',$2::text::uuid,$3,now())`, [randomUUID(), id, hash]);
      for (const scope of scopes) await client.query(`INSERT INTO "UserRole" (id, environment, "roleId", "userId")
        SELECT gen_random_uuid(), $1, id, $2 FROM "Role" WHERE code=$3`, [scope, id, role]);
    }

    for (const scope of portal ? ["DEMO", "REAL"] : []) {
      const apartment = randomUUID();
      const member = randomUUID();
      const neighbor = randomUUID();
      const former = randomUUID();
      const ownLabel = scope === "DEMO" ? "Bloc A · Apartamentul 08" : "Apartament REAL fictiv";
      await client.query(`INSERT INTO "Apartment" (id,environment,label) VALUES ($1,$2,$3), ($4,$2,'VECIN-SINTETIC')`, [apartment, scope, ownLabel, neighbor]);
      await client.query(`INSERT INTO "Member" (id,environment,"displayName") VALUES ($1,$2,'Membru fictiv'), ($3,$2,'FOST-LOCATAR')`, [member, scope, former]);
      await client.query(`INSERT INTO "PortalMemberLink" ("userId","memberId",environment) VALUES ($1,$2,$3)`, [accounts[`membru-${scope.toLowerCase()}`].id, member, scope]);
      const { rows: [assignment] } = await client.query(`
        INSERT INTO "ApartmentAssignment" (id,environment,"memberId","apartmentId","validFrom")
        VALUES (gen_random_uuid(),$1,$2,$3,(date_trunc('month',current_date)-interval '3 months')::date) RETURNING id
      `, [scope, member, apartment]);
      accounts[`membru-${scope.toLowerCase()}`].assignment = assignment.id;
      await client.query(`INSERT INTO "ApartmentAssignment" (id,environment,"memberId","apartmentId","validFrom","validTo")
        VALUES (gen_random_uuid(),$1,$2,$3,(date_trunc('month',current_date)-interval '5 months')::date,
          (date_trunc('month',current_date)-interval '3 months')::date)`, [scope, former, apartment]);
      const { rows: obligations } = await client.query(`
        INSERT INTO "Obligation" (id,environment,"apartmentId","periodStart","periodEnd","dueAt","amountMinor")
        SELECT gen_random_uuid(), $1, $2, (date_trunc('month',current_date)-n*interval '1 month')::date,
          (date_trunc('month',current_date)-(n-1)*interval '1 month'-interval '1 day')::date,
          current_date + delay, amount FROM (VALUES (1,5,32575),(2,-3,18120),(3,0,15000)) AS rows(n,delay,amount)
        RETURNING id, to_char("periodStart",'YYYY-MM') AS month, "amountMinor" AS amount
      `, [scope, apartment]);
      accounts[`membru-${scope.toLowerCase()}`].month = obligations.find(row => row.amount === "32575").month;
      await client.query(`INSERT INTO "Obligation" (id,environment,"apartmentId","periodStart","periodEnd","amountMinor")
        VALUES (gen_random_uuid(),$1,$2,(date_trunc('month',current_date)-interval '1 month')::date,
          (date_trunc('month',current_date)-interval '1 day')::date, 987654)`, [scope, neighbor]);
      const { rows: [bank] } = await client.query(`INSERT INTO "BankAccount" (id,environment,label)
        VALUES (gen_random_uuid(),$1,'Cont demonstrativ') RETURNING id`, [scope]);
      const { rows: [statement] } = await client.query(`INSERT INTO "Statement" (id,environment,"bankAccountId","periodStart","periodEnd")
        VALUES (gen_random_uuid(),$1,$2,current_date-150,current_date) RETURNING id`, [scope, bank.id]);
      for (const [amount, booking, allocation] of [[10000, 10, 10000], [19000, 8, 0], [81234, 130, 0]]) {
        const { rows: [credit] } = await client.query(`INSERT INTO "Transaction" (id,environment,"statementId","bookedAt","amountMinor","payerName",description)
          VALUES (gen_random_uuid(),$1,$2,current_date-$3::int,$4,'PLĂTITOR-SINTETIC','DESCRIERE-SINTETICĂ') RETURNING id,"bookedAt"`, [scope, statement.id, booking, amount]);
        await client.query(`INSERT INTO "PaymentIdentification" ("transactionId",environment,"apartmentId") VALUES ($1,$2,$3)`, [credit.id, scope, apartment]);
        if (allocation) await client.query(`INSERT INTO "Reconciliation" (id,environment,"transactionId","apartmentId","obligationId","amountMinor","effectiveAt")
          VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,$6)`, [scope, credit.id, apartment, obligations.find(row => row.amount === "32575").id, allocation, credit.bookedAt]);
      }
    }
    await client.query("COMMIT");
    return accounts;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
