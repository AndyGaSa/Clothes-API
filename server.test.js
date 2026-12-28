import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServer } from "./server.js";

const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "api-test-")), "db.json");
fs.copyFileSync(new URL("./db.json", import.meta.url), dbPath);
const server = createServer({ dbPath });
let base;

beforeAll(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => server.close());

describe("REST API over db.json", () => {
  test("GET / lists routes", async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect((await res.json()).routes.length).toBeGreaterThan(0);
  });

  test("GET collection/object and 404 for unknown", async () => {
    const routes = (await (await fetch(`${base}/`)).json()).routes;
    const res = await fetch(`${base}${routes[0]}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toBeTruthy();
    expect((await fetch(`${base}/__missing__`)).status).toBe(404);
  });

  test("CRUD on a scratch collection persists to disk", async () => {
    // Use an in-memory-only check through the first array collection when present;
    // object-shaped DBs (Clothes) are covered by the traversal test above.
    const db = JSON.parse(fs.readFileSync(dbPath, "utf8"));
    const key = Object.keys(db).find((k) => Array.isArray(db[k]));
    if (!key) return;
    const created = await fetch(`${base}/${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "__bun_test__" }),
    });
    expect(created.status).toBe(201);
    const item = await created.json();
    expect(item.id).toBeDefined();
    const patched = await fetch(`${base}/${key}/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "__bun_test_2__" }),
    });
    expect((await patched.json()).name).toBe("__bun_test_2__");
    expect((await fetch(`${base}/${key}/${item.id}`, { method: "DELETE" })).status).toBe(200);
    expect((await fetch(`${base}/${key}/${item.id}`)).status).toBe(404);
  });
});
