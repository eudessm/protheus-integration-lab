import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadDemoRecords, MemoryIntegrationStore } from "./store.js";
import { ProtheusMockAdapter } from "./adapters/protheus-mock-adapter.js";
import { IntegrationService } from "./domain/integration-service.js";
import { AppError } from "./domain/errors.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PUBLIC = resolve(ROOT, "public");
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8", ".ico": "image/x-icon"
};

function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader("Cache-Control", "no-store");
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

async function readJson(req, limit = 16_384) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) throw new AppError("Corpo da requisição excede o limite.", { statusCode: 413, code: "BODY_TOO_LARGE" });
  }
  if (!raw) return {};
  try { return JSON.parse(raw); }
  catch { throw new AppError("JSON inválido.", { statusCode: 400, code: "INVALID_JSON" }); }
}

async function serveStatic(pathname, res) {
  const requested = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const target = resolve(PUBLIC, `.${requested}`);
  if (target !== PUBLIC && !target.startsWith(`${PUBLIC}${sep}`)) {
    throw new AppError("Caminho inválido.", { statusCode: 400, code: "INVALID_PATH" });
  }
  let body;
  try { body = await readFile(target); }
  catch { throw new AppError("Arquivo não encontrado.", { statusCode: 404, code: "NOT_FOUND" }); }
  res.writeHead(200, { "Content-Type": MIME[extname(target)] ?? "application/octet-stream" });
  res.end(body);
}

export async function createApp() {
  const records = await loadDemoRecords();
  const store = new MemoryIntegrationStore(records);
  const service = new IntegrationService({ store, adapter: new ProtheusMockAdapter() });

  const server = createServer(async (req, res) => {
    securityHeaders(res);
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      if (url.pathname.startsWith("/api/")) {
        if (req.method === "GET" && url.pathname === "/api/health") {
          return sendJson(res, 200, { status: "ok", mode: "local-simulation", erpConnection: false });
        }
        if (req.method === "GET" && url.pathname === "/api/metrics") {
          return sendJson(res, 200, service.metrics());
        }
        if (req.method === "GET" && url.pathname === "/api/integrations") {
          const allowed = new Set(["ALL", "SUCCESS", "FAILED_RETRYABLE", "PROCESSING", "DEAD_LETTER"]);
          const status = (url.searchParams.get("status") ?? "ALL").toUpperCase();
          if (!allowed.has(status)) throw new AppError("Filtro de status inválido.", { statusCode: 400, code: "INVALID_STATUS" });
          const q = url.searchParams.get("q") ?? "";
          return sendJson(res, 200, { items: service.list({ status, q }) });
        }
        const detailMatch = url.pathname.match(/^\/api\/integrations\/([A-Za-z0-9-]+)$/);
        if (req.method === "GET" && detailMatch) return sendJson(res, 200, service.detail(detailMatch[1]));
        const retryMatch = url.pathname.match(/^\/api\/integrations\/([A-Za-z0-9-]+)\/retry$/);
        if (req.method === "POST" && retryMatch) {
          await readJson(req);
          const key = req.headers["idempotency-key"];
          return sendJson(res, 200, await service.retry(retryMatch[1], key));
        }
        throw new AppError("Rota ou método não encontrado.", { statusCode: 404, code: "NOT_FOUND" });
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        throw new AppError("Método não permitido.", { statusCode: 405, code: "METHOD_NOT_ALLOWED" });
      }
      return await serveStatic(url.pathname, res);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      const appError = error instanceof AppError ? error : new AppError("Erro interno ao processar a solicitação.");
      sendJson(res, appError.statusCode, {
        error: { code: appError.code, message: appError.message, details: appError.details }
      });
    }
  });

  return { server, service };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const { server } = await createApp();
  const port = Number(process.env.PORT || 4173);
  server.listen(port, "127.0.0.1", () => {
    console.log(`Protheus Integration Lab disponível em http://127.0.0.1:${port}`);
    console.log("Modo local: nenhum ERP ou serviço externo será chamado.");
  });
}
