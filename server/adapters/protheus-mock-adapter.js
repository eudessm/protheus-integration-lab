/**
 * Adaptador didático. Não realiza chamadas HTTP nem se conecta ao Protheus.
 * O resultado vem do fixture para permitir demonstrações e testes determinísticos.
 */
export class ProtheusMockAdapter {
  async send(record) {
    if (record.retryOutcome === "SUCCESS") {
      return {
        ok: true,
        httpStatus: 200,
        code: "MOCK_ACCEPTED",
        message: "Payload aceito pelo endpoint simulado."
      };
    }

    return {
      ok: false,
      httpStatus: 503,
      code: "MOCK_TEMPORARY_UNAVAILABLE",
      message: "O destino simulado continua indisponível."
    };
  }
}
