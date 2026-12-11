const STATUS = {
  SUCCESS: { label: "Concluído", className: "success" },
  FAILED_RETRYABLE: { label: "Falha recuperável", className: "warning" },
  PROCESSING: { label: "Processando", className: "processing" },
  DEAD_LETTER: { label: "Fila de descarte", className: "dead" }
};

export function statusInfo(status) {
  return STATUS[status] ?? { label: "Desconhecido", className: "unknown" };
}

export function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(date);
}

export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
