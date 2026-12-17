import { api } from "../lib/api";
import { database } from "../lib/store";
declare const HTML: string;
declare const SOURCE: string;
declare const DEMO: string;

function download(request: Request, video: boolean) {
  const encoded = video ? DEMO : SOURCE;
  if (!encoded) return new Response("File unavailable", { status: 404 });
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const headers = new Headers({
    "Content-Type": video ? "video/mp4" : "application/zip",
    "Content-Disposition": video
      ? 'inline; filename="Review_Desk_Demo.mp4"'
      : 'attachment; filename="Review_Desk_Source.zip"',
    "Cache-Control": "public, max-age=300",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  });
  const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  const first = Number(range?.[1] || 0);
  const last = Math.min(
    Number(range?.[2] || bytes.length - 1),
    bytes.length - 1,
  );
  if (first > last) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + bytes.length },
    });
  }
  if (range) {
    headers.set("Content-Range", `bytes ${first}-${last}/${bytes.length}`);
  }
  headers.set("Content-Length", String(last - first + 1));
  return new Response(
    request.method === "HEAD" ? null : bytes.slice(first, last + 1),
    {
      status: range ? 206 : 200,
      headers,
    },
  );
}
type Binding = {
  prepare: (sql: string) => {
    bind: (...v: (string | number)[]) => {
      all: () => Promise<{
        results: { content: string }[];
        meta: { changes: number };
      }>;
    };
  };
};
export default {
  async fetch(request: Request, env: { DB: Binding }) {
    const path = new URL(request.url).pathname;
    if (path === "/source.zip" || path === "/walkthrough.mp4") {
      return download(request, path === "/walkthrough.mp4");
    }
    if (path.startsWith("/api/")) {
      return api(
        request,
        database(async (sql, values) => {
          const result = await env.DB.prepare(sql)
            .bind(...values)
            .all();
          return { rows: result.results, changes: result.meta.changes };
        }),
      );
    }
    return new Response(HTML, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  },
};
