// json-server v1 is ESM-only and dropped the old programmatic API
// (create/router/defaults); the supported entry point is its CLI.
// This wrapper keeps `node server.js` / `npm start` working and
// preserves the previous behaviour: PORT env (default 3000, read by
// the CLI) and listening on all interfaces unless HOST is set.
const { spawn } = require('node:child_process');
const path = require('node:path');

const bin = require.resolve('json-server/lib/bin.js');
const db = path.join(__dirname, 'db.json');
const host = process.env.HOST || '0.0.0.0';

const child = spawn(process.execPath, [bin, '--host', host, db], {
  stdio: 'inherit',
  env: process.env,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 1);
  }
});
