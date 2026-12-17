import { z } from "zod";
import {
  actions,
  draft,
  Problem,
  roles,
  seed,
  transition,
  type Workspace,
} from "./workflow";
import { extract } from "./extract";

export interface Store {
  read(id: string): Promise<Workspace | undefined>;
  save(id: string, data: Workspace, previous: number | null): Promise<boolean>;
}
type Settings = { key?: string; model?: string };
export async function api(
  request: Request,
  store: Store,
  settings: Settings = {},
) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  function send(body: unknown, status = 200) {
    return Response.json(body, { status, headers });
  }
  try {
    const { pathname, origin } = new URL(request.url);
    const method = request.method;
    const match = pathname.match(/^\/api\/requests\/([\w-]+)$/);
    let payload: unknown;
    if (method !== "GET") {
      if (
        request.headers.get("origin") &&
        new URL(request.headers.get("origin")!).host !==
          (request.headers.get("host") || new URL(origin).host)
      )
        throw new Problem(403, "ORIGIN", "Cross-origin writes are disabled.");
      if (!request.headers.get("content-type")?.startsWith("application/json"))
        throw new Problem(415, "MEDIA_TYPE", "Expected application/json.");
      const raw = await request.text();
      if (raw.length > 8192)
        throw new Problem(413, "SIZE", "Request body is too large.");
      try {
        payload = JSON.parse(raw);
      } catch {
        throw new Problem(400, "INVALID_JSON", "Invalid JSON.");
      }
    }
    let id = request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)desk=([\da-f-]{36})(?:;|$)/)?.[1];
    let ws = id ? await store.read(id) : undefined;
    if (!ws || !id) {
      if (pathname !== "/api/requests" || method !== "GET")
        throw new Problem(
          401,
          "NO_SESSION",
          "Reload to open a demo workspace.",
        );
      id = crypto.randomUUID();
      ws = seed();
      if (!(await store.save(id, ws, null)))
        throw Error("Session could not be initialized");
      headers.set(
        "Set-Cookie",
        "desk=" +
          id +
          "; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400" +
          (origin.startsWith("https:") ? "; Secure" : ""),
      );
    }
    const visible = () => ({
      ...ws!,
      items: ws!.items.filter((r) =>
        ws!.role === "Creator" ? r.createdBy === "alex" : r.status !== "Draft",
      ),
      aiEnabled: Boolean(settings.key),
    });
    if (method === "GET" && pathname === "/api/requests")
      return send(visible());
    if (method === "GET" && match) {
      const item = visible().items.find((r) => r.id === match[1]);
      if (!item) throw new Problem(404, "NOT_FOUND", "Request not found.");
      return send(item);
    }
    const previous = ws.revision;
    let status = 200;
    if (method === "POST" && pathname === "/api/demo") {
      ws.role = z
        .object({ role: z.enum(roles) })
        .strict()
        .parse(payload).role;
    } else if (method === "POST" && pathname === "/api/extract") {
      if (ws.role !== "Creator")
        throw new Problem(
          403,
          "FORBIDDEN",
          "Only creators can extract a draft.",
        );
      return send(await extract(payload, settings.key, settings.model));
    } else if (method === "POST" && pathname === "/api/requests") {
      if (ws.items.length >= 100)
        throw new Problem(409, "LIMIT", "This demo contains 100 requests.");
      ws.items.unshift(draft(ws.role, payload));
      status = 201;
    } else if (method === "PATCH" && match) {
      const { action } = z
        .object({ action: z.enum(actions) })
        .strict()
        .parse(payload);
      const i = ws.items.findIndex((r) => r.id === match[1]);
      if (i < 0) throw new Problem(404, "NOT_FOUND", "Request not found.");
      ws.items[i] = transition(ws.items[i], ws.role, action);
    } else throw new Problem(404, "NOT_FOUND", "Unknown route.");
    ws.revision++;
    if (!(await store.save(id, ws, previous)))
      throw new Problem(
        409,
        "STALE",
        "Another change was saved. Refresh and try again.",
      );
    return send(visible(), status);
  } catch (e) {
    if (e instanceof z.ZodError)
      return send(
        {
          error: {
            code: "VALIDATION",
            message: "Check the highlighted fields.",
            fields: e.flatten().fieldErrors,
          },
        },
        422,
      );
    if (e instanceof Problem)
      return send({ error: { code: e.code, message: e.message } }, e.status);
    return send(
      {
        error: {
          code: "SERVER_ERROR",
          message: "Could not save the request. Please try again.",
        },
      },
      500,
    );
  }
}
