import { api } from "./api.js";
import { formatDate, formatTime, statusInfo } from "./format.js";

const $ = (selector) => document.querySelector(selector);
const ui = {
  search: $("#search-input"), filter: $("#status-filter"), refresh: $("#refresh-button"),
  body: $("#integrations-body"), empty: $("#queue-empty"), count: $("#queue-count"),
  detail: $("#detail-content"), toast: $("#toast"), updated: $("#last-updated")
};
let selectedId = null;
let records = [];
let toastTimer;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showToast(message, type = "info") {
  ui.toast.textContent = message;
  ui.toast.className = `toast toast--${type}`;
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 4200);
}

async function loadMetrics() {
  const data = await api.metrics();
  $("#metric-total").textContent = String(data.total).padStart(2, "0");
  $("#metric-success").textContent = String(data.success).padStart(2, "0");
  $("#metric-retryable").textContent = String(data.retryable).padStart(2, "0");
  $("#metric-processing").textContent = String(data.processing).padStart(2, "0");
  $("#metric-dead").textContent = String(data.deadLetter).padStart(2, "0");
}

function makeStatus(status) {
  const info = statusInfo(status);
  const pill = node("span", `status-pill status-${info.className}`);
  pill.append(node("i", "status-dot"), node("span", "", info.label));
  return pill;
}

function renderRows() {
  ui.body.replaceChildren();
  records.forEach((record) => {
    const row = node("tr", selectedId === record.id ? "is-selected" : "");
    row.tabIndex = 0;
    row.setAttribute("aria-selected", String(selectedId === record.id));
    row.dataset.id = record.id;
    const eventCell = node("td", "event-cell");
    eventCell.append(node("strong", "event-id", record.id), node("span", "event-entity", `${record.entity} · ${record.reference}`));
    const flowCell = node("td", "flow-cell");
    flowCell.append(node("span", "flow-source", record.source), node("span", "flow-destination", `↳ ${record.destination}`));
    const statusCell = node("td");
    statusCell.append(makeStatus(record.status));
    const attemptsCell = node("td", "attempt-cell", `${record.attempts} / ${record.maxAttempts}`);
    const timeCell = node("td", "time-cell", formatTime(record.updatedAt));
    row.append(eventCell, flowCell, statusCell, attemptsCell, timeCell);
    ui.body.append(row);
  });
  ui.empty.hidden = records.length !== 0;
  ui.count.textContent = `${records.length} ${records.length === 1 ? "evento" : "eventos"}`;
}

function renderDetail(record) {
  ui.detail.replaceChildren();
  const heading = node("div", "selected-record-heading");
  heading.append(node("span", "detail-id", record.id), makeStatus(record.status));
  ui.detail.append(heading);

  const title = node("h3", "detail-entity", record.entity);
  const reference = node("p", "detail-reference", `REFERÊNCIA / ${record.reference}`);
  ui.detail.append(title, reference);

  const errorBox = node("div", `diagnostic-box diagnostic-${statusInfo(record.status).className}`);
  errorBox.append(node("span", "diagnostic-label", "ÚLTIMO DIAGNÓSTICO"), node("p", "", record.message));
  ui.detail.append(errorBox);

  const attributes = node("div", "detail-attributes");
  for (const [label, value] of [
    ["ORIGEM", record.source], ["DESTINO", record.destination],
    ["OPERAÇÃO", record.operation], ["ATUALIZADO", formatDate(record.updatedAt)],
    ["TENTATIVAS", `${record.attempts} de ${record.maxAttempts}`]
  ]) {
    const item = node("div", "attribute-row");
    item.append(node("span", "attribute-label", label), node("strong", "attribute-value", value));
    attributes.append(item);
  }
  ui.detail.append(attributes);

  const payloadDetails = node("details", "payload-details");
  const payloadSummary = node("summary", "", "INSPECIONAR PAYLOAD JSON");
  const payload = node("pre", "payload-view", JSON.stringify(record.payload, null, 2));
  payloadDetails.append(payloadSummary, payload);
  ui.detail.append(payloadDetails);

  const eventSection = node("section", "audit-section");
  eventSection.append(node("h4", "audit-title", "TRILHA DE AUDITORIA"));
  const timeline = node("ol", "audit-list");
  (record.events ?? []).slice().reverse().forEach((event) => {
    const item = node("li", "audit-item");
    item.append(node("span", "audit-time", formatTime(event.at)), node("div", "audit-copy"));
    const copy = item.querySelector(".audit-copy");
    copy.append(node("strong", "", event.type.replaceAll("_", " ")), node("p", "", event.message));
    timeline.append(item);
  });
  eventSection.append(timeline);
  ui.detail.append(eventSection);

  if (record.status === "FAILED_RETRYABLE" && record.attempts < record.maxAttempts) {
    const retry = node("button", "retry-button", "Executar retentativa simulada ↗");
    retry.type = "button";
    retry.addEventListener("click", () => retryRecord(record.id, retry));
    ui.detail.append(retry);
    ui.detail.append(node("p", "retry-note", "A ação altera somente os dados em memória deste laboratório; nenhuma requisição é enviada ao Protheus."));
  }
}

function renderPlaceholder() {
  ui.detail.replaceChildren();
  const placeholder = node("div", "detail-placeholder");
  placeholder.append(node("span", "", "⌁"), node("strong", "", "Selecione um evento"), node("p", "", "O payload, o diagnóstico e a trilha de auditoria aparecerão aqui."));
  ui.detail.append(placeholder);
}

async function selectRecord(id) {
  selectedId = id;
  renderRows();
  try { renderDetail(await api.detail(id)); }
  catch (error) { showToast(error.message, "error"); renderPlaceholder(); }
}

async function loadRows() {
  const data = await api.list({ status: ui.filter.value, q: ui.search.value });
  records = data.items;
  renderRows();
  ui.updated.textContent = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date());
  if (selectedId && records.some((record) => record.id === selectedId)) {
    renderDetail(await api.detail(selectedId));
  } else if (records.length) {
    selectedId = records[0].id;
    renderRows();
    renderDetail(await api.detail(selectedId));
  } else {
    selectedId = null;
    renderPlaceholder();
  }
}

async function refreshAll() {
  ui.refresh.disabled = true;
  try {
    await Promise.all([loadRows(), loadMetrics()]);
  } catch (error) {
    showToast(`Não foi possível atualizar: ${error.message}`, "error");
  } finally {
    ui.refresh.disabled = false;
  }
}

async function retryRecord(id, button) {
  button.disabled = true;
  button.textContent = "Processando simulação…";
  try {
    const result = await api.retry(id);
    showToast(result.result.ok ? "Retentativa simulada com sucesso." : "A falha persistiu na simulação.", result.result.ok ? "success" : "error");
    await refreshAll();
  } catch (error) {
    showToast(error.message, "error");
    button.disabled = false;
    button.textContent = "Executar retentativa simulada ↗";
  }
}

ui.body.addEventListener("click", (event) => {
  const row = event.target.closest("tr[data-id]");
  if (row) selectRecord(row.dataset.id);
});
ui.body.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches("tr[data-id]")) {
    event.preventDefault();
    selectRecord(event.target.dataset.id);
  }
});
ui.search.addEventListener("input", debounce(loadRows, 180));
ui.filter.addEventListener("change", loadRows);
ui.refresh.addEventListener("click", refreshAll);
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
    event.preventDefault();
    ui.search.focus();
  }
});

function debounce(callback, delay) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => callback(...args), delay); };
}

refreshAll();
