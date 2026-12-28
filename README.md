# Clothes-api

REST API over `db.json`, zero dependencies (replaces json-server).
Made for the Koinobori e-commerce clothing shop:
https://github.com/AndyGaSa/Koinobori_E-commerce

```sh
bun install   # no dependencies
bun run start # bun server.js, PORT env (default 3000), HOST env (default 0.0.0.0)
bun test
```

Node hosts keep working: `bun run start:node` (`node server.js`).

Routes: `GET /`, `GET /stock` (nested objects are traversable, e.g.
`/stock/clothes`), plus `POST`/`PUT`/`PATCH`/`DELETE` on array collections.
Writes persist to `db.json` (`DB_PATH` env overrides the file).
