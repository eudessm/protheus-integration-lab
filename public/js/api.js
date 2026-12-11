async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { Accept: "application/json", ...(options.headers ?? {}) }
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.error?.message ?? `Falha HTTP ${response.status}`);
    error.status = response.status;
    error.code = body?.error?.code ?? "HTTP_ERROR";
    throw error;
  }
  return body;
}

export const api = {
  health: () => request("/api/health"),
  metrics: () => request("/api/metrics"),
  list: ({ status = "ALL", q = "" } = {}) => {
    const params = new URLSearchParams({ status, q });
    return request(`/api/integrations?${params}`);
  },
  detail: (id) => request(`/api/integrations/${encodeURIComponent(id)}`),
  retry: (id) => request(`/api/integrations/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: "{}"
  })
};
