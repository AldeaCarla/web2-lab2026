import pg from "pg";

const { Pool } = pg;

export function parseTestDatabaseUrl(value) {
  if (!value) {
    throw new Error("P25_TEST_DATABASE_URL este obligatoriu pentru testele DB.");
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("P25_TEST_DATABASE_URL nu este un URL valid.");
  }

  const valid =
    url.protocol === "postgresql:" &&
    url.username === "p25_test" &&
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
    url.port === "5433" &&
    url.pathname === "/p25_test" &&
    !url.hash &&
    /^(public|p25_test_[a-f0-9]{12})$/.test(url.searchParams.get("schema") ?? "public") &&
    [...url.searchParams.keys()].every((key) =>
      ["schema", "application_name"].includes(key),
    );

  if (!valid) {
    throw new Error(
      "P25_TEST_DATABASE_URL trebuie să indice utilizatorul p25_test, localhost:5433 și baza p25_test.",
    );
  }

  return url;
}

function resolveConnectionString() {
  const testUrl = parseTestDatabaseUrl(process.env.P25_TEST_DATABASE_URL);

  if (!testUrl.password) {
    let applicationUrl;
    try {
      applicationUrl = new URL(process.env.DATABASE_URL);
    } catch {
      throw new Error(
        "DATABASE_URL trebuie să conțină parola locală folosită de serviciul PostgreSQL de test.",
      );
    }
    testUrl.password = applicationUrl.password;
  }

  if (!testUrl.password) {
    throw new Error("Parola PostgreSQL de test nu este disponibilă.");
  }

  testUrl.searchParams.set("application_name", "p25-db-tests");
  return testUrl.toString();
}

export async function createVerifiedTestPool() {
  const connectionString = resolveConnectionString();
  const schema = new URL(connectionString).searchParams.get("schema") ?? "public";
  const pool = new Pool({ connectionString, options: `-c search_path=${schema}` });

  try {
    const result = await pool.query(`
      SELECT current_database() AS database_name,
             current_user AS role_name,
             role.rolsuper AS is_superuser,
             role.rolcreatedb AS can_create_database,
             role.rolcreaterole AS can_create_role,
             (
               SELECT count(*)::int
               FROM pg_database AS database
               WHERE database.datname <> current_database()
                 AND database.datallowconn
                 AND has_database_privilege(current_user, database.datname, 'CONNECT')
             ) AS other_connectable_database_count
      FROM pg_roles AS role
      WHERE role.rolname = current_user
    `);

    const identity = result.rows[0];
    if (
      !identity ||
      identity.database_name !== "p25_test" ||
      identity.role_name !== "p25_test" ||
      identity.is_superuser ||
      identity.can_create_database ||
      identity.can_create_role ||
      identity.other_connectable_database_count !== 0
    ) {
      throw new Error(
        "Conexiunea DB nu este izolată: sunt acceptate doar baza p25_test și rolul neprivilegiat p25_test, fără acces la alte baze.",
      );
    }

    return { pool, connectionString };
  } catch (error) {
    await pool.end();
    throw error;
  }
}
