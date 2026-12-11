import { readFile } from "node:fs/promises";

const fixtureUrl = new URL("../data/demo-integrations.json", import.meta.url);

export async function loadDemoRecords() {
  const raw = await readFile(fixtureUrl, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Fixture deve conter uma lista de integrações.");
  return parsed.map((record) => ({ ...record, payload: structuredClone(record.payload) }));
}

export class MemoryIntegrationStore {
  #records;
  #events = new Map();

  constructor(records) {
    this.#records = new Map(records.map((record) => [record.id, structuredClone(record)]));
    for (const record of records) {
      this.#events.set(record.id, [{
        id: `${record.id}-EVT-001`,
        type: "CREATED",
        at: record.createdAt,
        message: "Evento recebido no laboratório de integração."
      }]);
    }
  }

  list() {
    return [...this.#records.values()].map((record) => structuredClone(record));
  }

  get(id) {
    const record = this.#records.get(id);
    return record ? structuredClone(record) : null;
  }

  update(id, changes) {
    const current = this.#records.get(id);
    if (!current) return null;
    const updated = { ...current, ...changes };
    this.#records.set(id, updated);
    return structuredClone(updated);
  }

  addEvent(id, event) {
    const events = this.#events.get(id);
    if (!events) return;
    events.push({ id: `${id}-EVT-${String(events.length + 1).padStart(3, "0")}`, ...event });
  }

  getEvents(id) {
    return structuredClone(this.#events.get(id) ?? []);
  }
}
