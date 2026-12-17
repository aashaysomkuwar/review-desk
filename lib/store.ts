import type { Store } from "./api";
import type { Workspace } from "./workflow";
type Row = { data: Workspace; expires: number };
export function memory(rows = new Map<string, Row>()): Store {
  return {
    async read(id) {
      const row = rows.get(id);
      if (row && row.expires > Date.now()) return structuredClone(row.data);
    },
    async save(id, data, previous) {
      for (const [k, v] of rows) if (v.expires <= Date.now()) rows.delete(k);
      if ((rows.get(id)?.data.revision ?? null) !== previous) return false;
      rows.set(id, {
        data: structuredClone(data),
        expires: Date.now() + 86400000,
      });
      return true;
    },
  };
}
export type Query = (
  sql: string,
  values: (string | number)[],
) => Promise<{ rows: { content: string }[]; changes: number }>;
export function database(query: Query): Store {
  return {
    async read(id) {
      const result = await query(
        "SELECT content FROM sessions WHERE id=? AND expires_at>?",
        [id, Date.now()],
      );
      if (result.rows[0]) return JSON.parse(result.rows[0].content);
    },
    async save(id, data, previous) {
      if (previous === null)
        await query("DELETE FROM sessions WHERE expires_at<=?", [Date.now()]);
      const values = [
        data.revision,
        JSON.stringify(data),
        Date.now() + 86400000,
        id,
      ];
      const result =
        previous === null
          ? await query(
              "INSERT INTO sessions (revision,content,expires_at,id) VALUES (?,?,?,?)",
              values,
            )
          : await query(
              "UPDATE sessions SET revision=?, content=?, expires_at=? WHERE id=? AND revision=?",
              [...values, previous],
            );
      return result.changes === 1;
    },
  };
}
