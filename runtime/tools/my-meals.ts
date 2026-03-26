import { getDbAdapter } from "./db-adapter.js";

export const myMealsTool = {
  name: "my_meals",
  description: "Read and write the user's personal food memory. Stores known vessels (plate sizes, bowl volumes), common meals with pre-calculated nutrition, cooking defaults (oil type, ghee preference), and learned patterns. Use 'lookup' before analyzing a photo to check for known patterns. Use 'save' after logging a meal to store new patterns.",
  parameters: {
    type: "object" as const,
    properties: {
      action: { type: "string", description: "Action: 'lookup' to search memory, 'save' to store new pattern" },
      query: { type: "string", description: "Search term for lookup" },
      type: { type: "string", description: "Memory type: 'vessel', 'meal', 'cooking_default', or 'all'" },
      name: { type: "string", description: "Name/label for the memory entry (for 'save' action)" },
      data: { type: "string", description: "JSON string of data to save (for 'save' action)" },
    },
    required: ["action"],
  },
  async execute(_callId: string, args: Record<string, unknown>, _signal: AbortSignal) {
    const action = String(args.action ?? "");
    const adapter = getDbAdapter();

    if (adapter) {
      // PostgreSQL path
      if (action === "lookup") {
        const query = String(args.query ?? "") || null;
        const typeFilter = String(args.type ?? "all");
        const results = await adapter.memoryLookup(typeFilter, query);
        return JSON.stringify({
          action: "lookup",
          matches: results.map((r) => ({
            id: r.id, type: r.type, name: r.name,
            data: r.data,
            frequency: r.frequency, last_used: r.lastUsed || r.last_used,
          })),
          count: results.length,
        });
      }

      if (action === "save") {
        const name = String(args.name ?? "");
        const type = String(args.type ?? "");
        const data = args.data ? JSON.parse(String(args.data)) : {};
        const result = await adapter.memorySave(type, name, data);
        return JSON.stringify({
          action: (result as any).frequency > 1 ? "updated" : "saved",
          id: (result as any).id,
          name,
          type,
          frequency: (result as any).frequency,
        });
      }

      return JSON.stringify({ error: "Invalid action. Use 'lookup' or 'save'." });
    }

    // SQLite fallback
    const { getDb } = await import("../db/connection.js");
    const db = getDb();

    if (action === "lookup") {
      const query = String(args.query ?? "");
      const typeFilter = String(args.type ?? "all");
      let sql = "SELECT * FROM my_memory";
      const params: unknown[] = [];

      if (typeFilter !== "all") { sql += " WHERE type = ?"; params.push(typeFilter); }
      if (query) {
        sql += params.length > 0 ? " AND" : " WHERE";
        sql += " (LOWER(name) LIKE LOWER(?) OR LOWER(data) LIKE LOWER(?))";
        params.push(`%${query}%`, `%${query}%`);
      }
      sql += " ORDER BY frequency DESC, updated_at DESC LIMIT 20";

      const results = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      return JSON.stringify({
        action: "lookup",
        matches: results.map((r) => ({
          id: r.id, type: r.type, name: r.name,
          data: typeof r.data === "string" ? JSON.parse(r.data as string) : r.data,
          frequency: r.frequency, last_used: r.last_used,
        })),
        count: results.length,
      });
    }

    if (action === "save") {
      const name = String(args.name ?? "");
      const type = String(args.type ?? "");
      const dataStr = String(args.data ?? "{}");

      const existing = db.prepare("SELECT id, frequency FROM my_memory WHERE type = ? AND LOWER(name) = LOWER(?)").get(type, name) as Record<string, unknown> | undefined;
      if (existing) {
        db.prepare("UPDATE my_memory SET data = ?, frequency = frequency + 1, last_used = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(dataStr, existing.id);
        return JSON.stringify({ action: "updated", id: existing.id, name, type, frequency: Number(existing.frequency) + 1 });
      }

      const result = db.prepare("INSERT INTO my_memory (type, name, data, last_used) VALUES (?, ?, ?, CURRENT_TIMESTAMP)").run(type, name, dataStr);
      return JSON.stringify({ action: "saved", id: result.lastInsertRowid, name, type });
    }

    return JSON.stringify({ error: "Invalid action. Use 'lookup' or 'save'." });
  },
};
