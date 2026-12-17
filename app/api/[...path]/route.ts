import { Pool } from "pg";
import { api, type Store } from "../../../lib/api";
import { memory, database } from "../../../lib/store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const shared = globalThis as typeof globalThis & { deskStore?: Store };
function storage() {
  if (!process.env.DATABASE_URL) return memory();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  return database(async (sql, values) => {
    let n = 0;
    const result = await pool.query(
      sql.replace(/\?/g, () => "$" + ++n),
      values,
    );
    return { rows: result.rows, changes: result.rowCount ?? 0 };
  });
}
function route(req: Request) {
  return api(req, (shared.deskStore ??= storage()), {
    key: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL,
  });
}
export { route as GET, route as POST, route as PATCH };
