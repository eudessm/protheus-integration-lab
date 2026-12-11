import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../server/index.js";

test("API local valida saúde, lista, detalhe, filtros e retentativa simulada", async (t) => {
  const app = await createApp();
  const server = app.server;
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).erpConnection, false);

  const list = await fetch(`${baseUrl}/api/integrations`);
  const body = await list.json();
  assert.equal(body.items.length, 8);

  const detail = await fetch(`${baseUrl}/api/integrations/INT-2026-0042`);
  assert.equal((await detail.json()).id, "INT-2026-0042");

  const invalidFilter = await fetch(`${baseUrl}/api/integrations?status=INVALID`);
  assert.equal(invalidFilter.status, 400);

  const missing = await fetch(`${baseUrl}/api/integrations/INT-MISSING`);
  assert.equal(missing.status, 404);

  const invalidRetry = await fetch(`${baseUrl}/api/integrations/INT-2026-0040/retry`, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "tiny" }, body: "{}"
  });
  assert.equal(invalidRetry.status, 400);

  const retry = await fetch(`${baseUrl}/api/integrations/INT-2026-0042/retry`, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "api-test-retry-0042" }, body: "{}"
  });
  const retryBody = await retry.json();
  assert.equal(retry.status, 200);
  assert.equal(retryBody.simulated, true);
  assert.equal(retryBody.integration.status, "SUCCESS");
});
