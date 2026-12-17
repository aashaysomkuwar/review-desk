import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { api, type Store } from "../lib/api";
import { database, memory } from "../lib/store";
import { draft, transition } from "../lib/workflow";

function session(store: Store) {
  let cookie = "";
  return async (
    method = "GET",
    path = "requests",
    body?: unknown,
    expected = 200,
  ) => {
    const res = await api(
      new Request("https://example.test/api/" + path, {
        method,
        headers: { cookie, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      store,
    );
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie")!.split(";")[0];
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data.error));
    return data;
  };
}
const values = {
  title: "Equipment",
  description: "USB-C dock for the new hire",
};
for (const kind of ["Memory", "SQL"]) {
  test(
    kind + " | create, submit, switch, approve and prevent further changes",
    async () => {
      const db = new DatabaseSync(":memory:");
      db.exec(readFileSync("drizzle/0001_sessions.sql", "utf8"));
      const store =
        kind === "Memory"
          ? memory()
          : database(async (sql, values) => {
              const stmt = db.prepare(sql);
              if (sql.startsWith("SELECT"))
                return {
                  rows: stmt.all(...values) as { content: string }[],
                  changes: 0,
                };
              return { rows: [], changes: Number(stmt.run(...values).changes) };
            });
      const call = session(store);
      await call();
      const draft = (await call("POST", "requests", values, 201)).items[0];
      assert.equal(draft.status, "Draft");
      const path = "requests/" + draft.id;
      await call("PATCH", path, { action: "approve" }, 403);
      await call("PATCH", path, { action: "submit" });
      await call("PATCH", path, { action: "submit" }, 409);
      await call("POST", "demo", { role: "Reviewer" });
      await call("POST", "requests", values, 403);
      await call("PATCH", path, { action: "approve" });
      assert.equal((await call("GET", path)).status, "Approved");
      await call("PATCH", path, { action: "reject" }, 409);
      await call("POST", "demo", { role: "Creator" });
      await call("PATCH", path, { action: "cancel" }, 409);
      const other = session(store);
      await other();
      await other("GET", path, undefined, 404);
      db.close();
    },
  );
}
test("Reject malformed and forged fields", async () => {
  const call = session(memory());
  await call();
  for (const bad of [
    {},
    { ...values, title: " " },
    { ...values, role: "Reviewer" },
    { ...values, status: "Approved" },
    { ...values, createdBy: "someone" },
  ])
    await call("POST", "requests", bad, 422);
  await call("PATCH", "requests/abc", { action: "delete" }, 422);
});
test("Creator may cancel an owned draft or submission", () => {
  const d = draft("Creator", values);
  assert.equal(transition(d, "Creator", "cancel").status, "Cancelled");
  assert.equal(
    transition(transition(d, "Creator", "submit"), "Creator", "cancel").status,
    "Cancelled",
  );
  assert.throws(() =>
    transition({ ...d, createdBy: "someone" }, "Creator", "submit"),
  );
  assert.throws(() => transition(d, "Reviewer", "approve"));
});
test("Rejection is final", () => {
  const d = transition(draft("Creator", values), "Creator", "submit");
  const rejected = transition(d, "Reviewer", "reject");
  assert.equal(rejected.status, "Rejected");
  assert.throws(() => transition(rejected, "Creator", "cancel"));
});
test("Local note extraction has no workflow side effects", async () => {
  const call = session(memory());
  const start = await call();
  const result = await call("POST", "extract", {
    text: "USB-C dock: replace the broken dock",
  });
  assert.equal(result.title, "USB-C dock");
  assert.equal(result.source, "Local template");
  assert.equal((await call()).revision, start.revision);
});
test("Competing writes cannot overwrite a later review", async () => {
  const store = memory();
  const original = { items: [], role: "Creator" as const, revision: 0 };
  assert.ok(await store.save("example", original, null));
  assert.ok(await store.save("example", { ...original, revision: 1 }, 0));
  assert.equal(
    await store.save("example", { ...original, revision: 1 }, 0),
    false,
  );
});
test("A request without a workspace cookie cannot write", async () => {
  await session(memory())("POST", "requests", values, 401);
});
