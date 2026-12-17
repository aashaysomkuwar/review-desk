"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  allowed,
  users,
  type Workspace,
  type Item,
  type Status,
} from "../lib/workflow";

const filters = [
  "All",
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;
const labels = {
  submit: "Submit for review",
  reject: "Reject",
  approve: "Approve",
  cancel: "Cancel request",
};
const format = (when: number) =>
  new Date(when).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
type Desk = Workspace & { aiEnabled: boolean };
async function call(url: string, data?: unknown, method = "POST") {
  const result = await fetch(
    "/api/" + url,
    data
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  const value = await result.json();
  if (!result.ok)
    throw new Error(value.error?.message || "Request failed. Try again.");
  return value;
}
function Badge({ status }: { status: Status }) {
  return <span className={"badge " + status}>{status}</span>;
}
export default function DeskPage() {
  const [desk, setDesk] = useState<Desk | null>(null),
    [selected, pick] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("All"),
    [query, search] = useState("");
  const [mode, setMode] = useState<"view" | "form">("view"),
    [busy, setBusy] = useState(false);
  const [error, fail] = useState(""),
    [notice, notify] = useState("");
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [note, setNote] = useState("");
  async function run(task: () => Promise<void>) {
    setBusy(true);
    fail("");
    notify("");
    try {
      await task();
    } catch (err) {
      fail(err instanceof Error ? err.message : "Connection failed");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    call("requests")
      .then((x) => {
        if (active) setDesk(x);
      })
      .catch(() => fail("Unable to load requests. Reload the page."));
    return () => {
      active = false;
    };
  }, []);
  if (!desk)
    return <main role="status">{error || "Opening your workspace…"}</main>;
  const { items, role } = desk,
    creator = role === "Creator";
  const list = items.filter(
    (r) =>
      (filter === "All" || r.status === filter) &&
      (r.title + " " + r.description)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const item = list.find((r) => r.id === selected) || list[0];
  function reset() {
    search("");
    setFilter("All");
    fail("");
    notify("");
    setMode("view");
  }
  function switchRole() {
    run(async () => {
      const next = await call("demo", {
        role: creator ? "Reviewer" : "Creator",
      });
      reset();
      setDesk(next);
      pick(item?.id || "");
    });
  }
  function create(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      const next = await call("requests", { title, description });
      setDesk(next);
      pick(next.items[0].id);
      reset();
      setTitle("");
      setDescription("");
      setNote("");
      notify("Draft saved. You can submit it for review.");
    });
  }
  function move(action: string) {
    run(async () => {
      const next: Desk = await call("requests/" + item.id, { action }, "PATCH");
      setDesk(next);
      pick(item.id);
      setFilter("All");
      notify(
        "Request " +
          next.items.find((r) => r.id === item.id)?.status.toLowerCase() +
          ".",
      );
    });
  }
  function extract() {
    run(async () => {
      const v = await call("extract", { text: note });
      setTitle(v.title);
      setDescription(v.description);
      notify(v.source + " applied. Check the draft before saving.");
    });
  }
  const acts = item ? allowed(item, role) : [];
  return (
    <>
      <header>
        <div className="top">
          <div className="brand">
            <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
              <rect width="28" height="28" rx="8" fill="#bbf2bf" />
              <path
                d="M6 9h16M6 14h9M6 19h5M15 18l2.5 2.5 5-6"
                stroke="#143830"
                strokeWidth="2.1"
                fill="none"
              />
            </svg>
            Review Desk
          </div>
          <div className="user">
            <span className="avatar">{creator ? "AC" : "MP"}</span>
            <span className="name">
              {users[role].name}
              <small>{role}</small>
            </span>
            <button className="switch" disabled={busy} onClick={switchRole}>
              Switch to {creator ? "Reviewer" : "Creator"}
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="intro">
          <div>
            <p className="eyebrow">DEMO WORKSPACE</p>
            <h1>{creator ? "My requests" : "Review queue"}</h1>
            <p className="hint">
              {creator
                ? "Create a draft and follow it through review."
                : "Approve or reject submitted requests."}{" "}
              Use sample data only.
            </p>
          </div>
          {creator && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                reset();
                setMode("form");
              }}
            >
              ＋ New request
            </button>
          )}
        </div>
        <div className="controls">
          <div className="filters">
            {filters
              .filter((s) => creator || s !== "Draft")
              .map((s) => (
                <button
                  key={s}
                  aria-pressed={filter === s}
                  onClick={() => {
                    setFilter(s);
                    setMode("view");
                    notify("");
                    fail("");
                  }}
                >
                  {s}{" "}
                  <b>
                    {items.filter((r) => s === "All" || r.status === s).length}
                  </b>
                </button>
              ))}
          </div>
          <input
            type="search"
            aria-label="Search requests"
            placeholder="Search requests"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {(error || notice) && (
          <div
            role={error ? "alert" : "status"}
            className={error ? "error" : "notice"}
          >
            {error || notice}
          </div>
        )}
        <div className="split">
          <section className="list" aria-label="Requests">
            {list.map((r: Item) => (
              <button
                className="row"
                key={r.id}
                aria-pressed={mode === "view" && item?.id === r.id}
                onClick={() => {
                  pick(r.id);
                  setMode("view");
                  notify("");
                  fail("");
                }}
              >
                <span className="rowTitle">
                  {r.title}
                  <Badge status={r.status} />
                </span>
                <span className="snippet">{r.description}</span>
                <small>
                  {r.log[0].by} <span>·</span> {format(r.log.at(-1)!.at)}
                </small>
              </button>
            ))}
            {!list.length && (
              <div className="empty">
                No matching requests.
                <br />
                <button onClick={reset}>Clear filters</button>
              </div>
            )}
          </section>
          <section className="detail" aria-label="Request details">
            {mode === "form" ? (
              <form onSubmit={create}>
                <h2>New request</h2>
                <details>
                  <summary>Start from a note</summary>
                  <p className="hint">
                    {desk.aiEnabled
                      ? "Extract fields with AI. Use sample data only."
                      : "Local extraction uses the first line as the title. The AI option requires a server key."}
                  </p>
                  <textarea
                    aria-label="Source note"
                    placeholder="Team lunch: Budget for six people"
                    rows={3}
                    maxLength={1800}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={extract}
                    disabled={busy || !note.trim()}
                  >
                    Extract fields
                  </button>
                </details>
                <label>
                  Title
                  <input
                    required
                    maxLength={100}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="What do you need?"
                  />
                </label>
                <label>
                  Description
                  <textarea
                    rows={5}
                    required
                    maxLength={720}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add context, costs or a deadline"
                  />
                </label>
                <div className="actions">
                  <button type="button" onClick={reset}>
                    Back
                  </button>
                  <button
                    className="primary"
                    disabled={busy || !title.trim() || !description.trim()}
                  >
                    Save draft
                  </button>
                </div>
              </form>
            ) : item ? (
              <>
                <div className="kicker">
                  <Badge status={item.status} />
                  <small>REQ-{item.id.slice(0, 6).toUpperCase()}</small>
                </div>
                <h2>{item.title}</h2>
                <p className="copy">{item.description}</p>
                <h3>Activity</h3>
                <ol>
                  {item.log.map((e, i) => (
                    <li key={i}>
                      <div>
                        <strong>
                          {e.status === "Draft" ? "Draft created" : e.status}
                        </strong>
                        <small>{e.by}</small>
                      </div>
                      <time>{format(e.at)}</time>
                    </li>
                  ))}
                </ol>
                {creator && item.status === "Submitted" && (
                  <p className="hint">
                    Waiting for review. Switch to Reviewer to try a decision.
                  </p>
                )}
                {acts.length > 0 ? (
                  <div className="actions">
                    {acts
                      .slice()
                      .reverse()
                      .map((a) => (
                        <button
                          key={a}
                          disabled={busy}
                          className={
                            a === "submit" || a === "approve"
                              ? "primary"
                              : "danger"
                          }
                          onClick={() => move(a)}
                        >
                          {labels[a]}
                        </button>
                      ))}
                  </div>
                ) : (
                  <p className="hint">This request is closed.</p>
                )}
              </>
            ) : (
              <div className="empty">Select a request to see its activity.</div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
