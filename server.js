// Zero-dependency REST API over db.json (replaces json-server).
// Runs with Bun (`bun server.js`, the default via `bun run start`)
// and with plain Node (`node server.js`) so existing Node hosts keep working.
//
// Routes (same shape json-server exposed):
//   GET    /                 -> { routes: [...] }
//   GET    /<collection>     -> array (exact-match query filters, _limit, _page)
//   GET    /<collection>/<id>
//   POST   /<collection>     -> creates, assigns numeric id when missing
//   PUT|PATCH /<collection>/<id>
//   DELETE /<collection>/<id>
//   GET    /<object>         -> nested objects are traversable, e.g. /stock/clothes
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

function loadDb(dbPath) {
  return JSON.parse(fs.readFileSync(dbPath, "utf8"));
}

function resolvePath(db, segments) {
  let node = db;
  for (const segment of segments) {
    if (Array.isArray(node)) {
      node = node.find((item) => String(item?.id) === segment);
    } else if (node && typeof node === "object" && segment in node) {
      node = node[segment];
    } else {
      return undefined;
    }
    if (node === undefined) return undefined;
  }
  return node;
}

function createServer({ dbPath = process.env.DB_PATH || path.join(__dirname, "db.json") } = {}) {
  const db = loadDb(dbPath);
  const persist = () => fs.writeFileSync(dbPath, `${JSON.stringify(db, null, 2)}\n`);

  return http.createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end(body === undefined ? "" : JSON.stringify(body));
    };
    if (req.method === "OPTIONS") return send(204);

    const url = new URL(req.url, "http://localhost");
    const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (segments.length === 0) {
      return send(200, { routes: Object.keys(db).map((key) => `/${key}`) });
    }

    const isItem = segments.length >= 2;
    const parent = resolvePath(db, isItem ? segments.slice(0, -1) : segments);
    const target = resolvePath(db, segments);

    try {
      if (req.method === "GET") {
        if (target === undefined) return send(404, {});
        if (Array.isArray(target)) {
          let rows = target;
          for (const [key, value] of url.searchParams) {
            if (key.startsWith("_")) continue;
            rows = rows.filter((row) => String(row?.[key]) === value);
          }
          const limit = Number(url.searchParams.get("_limit"));
          const page = Number(url.searchParams.get("_page"));
          if (limit > 0) {
            const start = page > 0 ? (page - 1) * limit : 0;
            rows = rows.slice(start, start + limit);
          }
          return send(200, rows);
        }
        return send(200, target);
      }

      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString() || "{}") : {};

      if (req.method === "POST") {
        if (!Array.isArray(target)) return send(404, {});
        const item = { ...body };
        if (item.id === undefined) {
          item.id = target.reduce((max, row) => Math.max(max, Number(row?.id) || 0), 0) + 1;
        }
        target.push(item);
        persist();
        return send(201, item);
      }

      if (!Array.isArray(parent) || target === undefined) return send(404, {});
      const index = parent.indexOf(target);
      if (req.method === "PUT") parent[index] = { ...body, id: target.id };
      else if (req.method === "PATCH") parent[index] = { ...target, ...body, id: target.id };
      else if (req.method === "DELETE") parent.splice(index, 1);
      else return send(405, {});
      persist();
      return send(200, req.method === "DELETE" ? {} : parent[index]);
    } catch (error) {
      return send(500, { error: String(error?.message || error) });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "0.0.0.0";
  createServer().listen(port, host, () => {
    console.log(`API listening on http://${host}:${port}`);
  });
}

module.exports = { createServer };
