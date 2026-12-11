import { AppError } from "./errors.js";

const RETRYABLE_STATUS = "FAILED_RETRYABLE";

export class IntegrationService {
  #store;
  #adapter;
  #idempotency = new Map();
  #clock;

  constructor({ store, adapter, clock = () => new Date().toISOString() }) {
    this.#store = store;
    this.#adapter = adapter;
    this.#clock = clock;
  }

  list({ status = "ALL", q = "" } = {}) {
    const normalized = String(q).trim().toLocaleLowerCase("pt-BR");
    return this.#store.list()
      .filter((record) => status === "ALL" || record.status === status)
      .filter((record) => !normalized || [record.id, record.entity, record.reference, record.source]
        .some((value) => String(value).toLocaleLowerCase("pt-BR").includes(normalized)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  detail(id) {
    const record = this.#store.get(id);
    if (!record) throw new AppError("Integração não encontrada.", { statusCode: 404, code: "NOT_FOUND" });
    return { ...record, events: this.#store.getEvents(id) };
  }

  metrics() {
    const records = this.#store.list();
    const count = (status) => records.filter((record) => record.status === status).length;
    return {
      total: records.length,
      success: count("SUCCESS"),
      retryable: count(RETRYABLE_STATUS),
      processing: count("PROCESSING"),
      deadLetter: count("DEAD_LETTER")
    };
  }

  async retry(id, idempotencyKey) {
    if (typeof idempotencyKey !== "string" || idempotencyKey.trim().length < 8 || idempotencyKey.length > 120) {
      throw new AppError("Informe uma chave Idempotency-Key entre 8 e 120 caracteres.", {
        statusCode: 400, code: "INVALID_IDEMPOTENCY_KEY"
      });
    }

    const key = `${id}:${idempotencyKey.trim()}`;
    if (this.#idempotency.has(key)) {
      return structuredClone(await this.#idempotency.get(key));
    }

    const record = this.#store.get(id);
    if (!record) throw new AppError("Integração não encontrada.", { statusCode: 404, code: "NOT_FOUND" });
    if (record.status !== RETRYABLE_STATUS) {
      throw new AppError("Somente falhas recuperáveis podem receber retentativa.", {
        statusCode: 409, code: "RETRY_NOT_ALLOWED", details: { currentStatus: record.status }
      });
    }
    if (record.attempts >= record.maxAttempts) {
      throw new AppError("Limite de tentativas atingido.", {
        statusCode: 409, code: "MAX_ATTEMPTS_REACHED", details: { maxAttempts: record.maxAttempts }
      });
    }

    // Reserve o evento antes do primeiro await para bloquear retentativas concorrentes.
    const operation = this.#executeRetry(record);
    this.#idempotency.set(key, operation);
    try {
      const response = await operation;
      this.#idempotency.set(key, response);
      return structuredClone(response);
    } catch (error) {
      this.#idempotency.delete(key);
      throw error;
    }
  }

  async #executeRetry(record) {
    const requestedAt = this.#clock();
    const attempts = record.attempts + 1;
    this.#store.update(record.id, {
      status: "PROCESSING",
      attempts,
      updatedAt: requestedAt,
      message: "Retentativa em andamento no adaptador simulado."
    });
    this.#store.addEvent(record.id, {
      type: "RETRY_REQUESTED",
      at: requestedAt,
      message: "Retentativa solicitada pelo operador local."
    });

    let result;
    try {
      result = await this.#adapter.send(record);
    } catch {
      result = {
        ok: false,
        httpStatus: 502,
        code: "MOCK_ADAPTER_ERROR",
        message: "O adaptador simulado retornou uma falha inesperada."
      };
    }

    const status = result.ok ? "SUCCESS" : (attempts >= record.maxAttempts ? "DEAD_LETTER" : RETRYABLE_STATUS);
    const updatedAt = this.#clock();
    const updated = this.#store.update(record.id, {
      status,
      updatedAt,
      message: result.message,
      lastHttpStatus: result.httpStatus,
      lastResultCode: result.code
    });
    this.#store.addEvent(record.id, {
      type: result.ok ? "RETRY_SUCCEEDED" : "RETRY_FAILED",
      at: updated.updatedAt,
      message: `${result.message} (HTTP ${result.httpStatus}, tentativa ${attempts}/${record.maxAttempts}).`
    });

    return {
      simulated: true,
      integration: updated,
      result: { ...result, attempt: attempts }
    };
  }}
