import test from "node:test";
import assert from "node:assert/strict";
import { IntegrationService } from "../server/domain/integration-service.js";
import { MemoryIntegrationStore } from "../server/store.js";
import { ProtheusMockAdapter } from "../server/adapters/protheus-mock-adapter.js";

const fixture = (overrides = {}) => ({
  id: "INT-TEST-0001", entity: "Pedido", reference: "PV-1", source: "CRM demo",
  destination: "ERP mock", operation: "POST /orders", status: "FAILED_RETRYABLE",
  message: "timeout", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
  attempts: 1, maxAttempts: 3, retryOutcome: "SUCCESS", payload: { number: "PV-1" }, ...overrides
});
const makeService = (records = [fixture()], adapter = new ProtheusMockAdapter()) => {
  const store = new MemoryIntegrationStore(records);
  let tick = 0;
  const service = new IntegrationService({ store, adapter, clock: () => `2026-01-01T00:00:0${tick++}Z` });
  return { service, store };
};

test("lista registros por status e pesquisa textual", () => {
  const { service } = makeService([fixture(), fixture({ id: "INT-TEST-0002", status: "SUCCESS", entity: "Cliente" })]);
  assert.equal(service.list({ status: "FAILED_RETRYABLE" }).length, 1);
  assert.equal(service.list({ q: "cliente" }).length, 1);
  assert.equal(service.list().length, 2);
});

test("calcula métricas por estado", () => {
  const { service } = makeService([
    fixture(), fixture({ id: "INT-2", status: "SUCCESS" }),
    fixture({ id: "INT-3", status: "PROCESSING" }), fixture({ id: "INT-4", status: "DEAD_LETTER" })
  ]);
  assert.deepEqual(service.metrics(), { total: 4, success: 1, retryable: 1, processing: 1, deadLetter: 1 });
});

test("retorna detalhe com eventos de auditoria", () => {
  const { service } = makeService();
  const detail = service.detail("INT-TEST-0001");
  assert.equal(detail.payload.number, "PV-1");
  assert.equal(detail.events[0].type, "CREATED");
});

test("retentativa simulada pode concluir com sucesso e registra eventos", async () => {
  const { service } = makeService();
  const result = await service.retry("INT-TEST-0001", "test-retry-0001");
  assert.equal(result.simulated, true);
  assert.equal(result.integration.status, "SUCCESS");
  assert.equal(result.integration.attempts, 2);
  assert.deepEqual(service.detail("INT-TEST-0001").events.map((event) => event.type), ["CREATED", "RETRY_REQUESTED", "RETRY_SUCCEEDED"]);
});

test("falha persistente move para dead letter ao alcançar o limite", async () => {
  const { service } = makeService([fixture({ attempts: 2, retryOutcome: "FAILURE" })]);
  const result = await service.retry("INT-TEST-0001", "test-retry-0002");
  assert.equal(result.integration.status, "DEAD_LETTER");
  assert.equal(result.integration.attempts, 3);
});

test("mesma chave idempotente não repete a operação", async () => {
  const { service } = makeService();
  const first = await service.retry("INT-TEST-0001", "idempotency-0001");
  const second = await service.retry("INT-TEST-0001", "idempotency-0001");
  assert.deepEqual(second, first);
  assert.equal(service.detail("INT-TEST-0001").events.filter((event) => event.type === "RETRY_REQUESTED").length, 1);
});

test("rejeita chave idempotente curta", async () => {
  const { service } = makeService();
  await assert.rejects(service.retry("INT-TEST-0001", "short"), { code: "INVALID_IDEMPOTENCY_KEY", statusCode: 400 });
});

test("não permite retentativa em estado concluído", async () => {
  const { service } = makeService([fixture({ status: "SUCCESS" })]);
  await assert.rejects(service.retry("INT-TEST-0001", "retry-success-01"), { code: "RETRY_NOT_ALLOWED", statusCode: 409 });
});

test("não permite ultrapassar o limite de tentativas", async () => {
  const { service } = makeService([fixture({ attempts: 3 })]);
  await assert.rejects(service.retry("INT-TEST-0001", "retry-limit-01"), { code: "MAX_ATTEMPTS_REACHED", statusCode: 409 });
});

test("retorna NOT_FOUND para identificador inexistente", () => {
  const { service } = makeService();
  assert.throws(() => service.detail("INT-MISSING"), { code: "NOT_FOUND", statusCode: 404 });
});


test("requisições concorrentes com a mesma chave executam uma única retentativa", async () => {
  let calls = 0;
  const adapter = { async send() {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 15));
    return { ok: true, httpStatus: 200, code: "MOCK_ACCEPTED", message: "ok" };
  } };
  const { service } = makeService([fixture()], adapter);
  const [first, second] = await Promise.all([
    service.retry("INT-TEST-0001", "parallel-retry-0001"),
    service.retry("INT-TEST-0001", "parallel-retry-0001")
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(first, second);
});

test("bloqueia chave diferente enquanto a retentativa do registro está em andamento", async () => {
  let release;
  const adapter = { send: () => new Promise((resolve) => { release = () => resolve({ ok: true, httpStatus: 200, code: "MOCK_ACCEPTED", message: "ok" }); }) };
  const { service } = makeService([fixture()], adapter);
  const first = service.retry("INT-TEST-0001", "parallel-retry-0002");
  await assert.rejects(service.retry("INT-TEST-0001", "parallel-retry-0003"), { code: "RETRY_NOT_ALLOWED", statusCode: 409 });
  release();
  const result = await first;
  assert.equal(result.integration.status, "SUCCESS");
});
