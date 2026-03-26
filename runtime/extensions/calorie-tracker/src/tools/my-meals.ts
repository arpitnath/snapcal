import { Type } from "@sinclair/typebox";
import { jsonResult, readStringParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import { getDb } from "../db/connection.js";

const MyMealsSchema = Type.Object(
  {
    action: Type.String({
      description: "Action: 'lookup' to search memory, 'save' to store new pattern",
    }),
    query: Type.Optional(
      Type.String({
        description:
          "Search term for lookup (e.g., 'black plate', 'morning breakfast', 'usual dal')",
      }),
    ),
    type: Type.Optional(
      Type.String({
        description: "Memory type: 'vessel', 'meal', 'cooking_default', or 'all'",
      }),
    ),
    name: Type.Optional(
      Type.String({ description: "Name/label for the memory entry (for 'save' action)" }),
    ),
    data: Type.Optional(
      Type.String({ description: "JSON string of data to save (for 'save' action)" }),
    ),
  },
  { additionalProperties: false },
);

export function createMyMealsTool(api: OpenClawPluginApi) {
  return {
    name: "my_meals",
    label: "My Meals Memory",
    description:
      "Read and write the user's personal food memory. Stores known vessels (plate sizes, bowl volumes), common meals with pre-calculated nutrition, cooking defaults (oil type, ghee preference), and learned patterns. Use 'lookup' before analyzing a photo to check for known patterns. Use 'save' after logging a meal to store new patterns.",
    parameters: MyMealsSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const action = readStringParam(rawParams, "action", { required: true });
      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      if (action === "lookup") {
        const query = readStringParam(rawParams, "query") || "";
        const typeFilter = readStringParam(rawParams, "type") || "all";

        let sql = "SELECT * FROM my_memory";
        const params: unknown[] = [];

        if (typeFilter !== "all") {
          sql += " WHERE type = ?";
          params.push(typeFilter);
        }

        if (query) {
          sql += params.length > 0 ? " AND" : " WHERE";
          sql += " (LOWER(name) LIKE LOWER(?) OR LOWER(data) LIKE LOWER(?))";
          params.push(`%${query}%`, `%${query}%`);
        }

        sql += " ORDER BY frequency DESC, updated_at DESC LIMIT 20";

        const results = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

        return jsonResult({
          action: "lookup",
          matches: results.map((r) => ({
            id: r.id,
            type: r.type,
            name: r.name,
            data: typeof r.data === "string" ? JSON.parse(r.data as string) : r.data,
            frequency: r.frequency,
            last_used: r.last_used,
          })),
          count: results.length,
        });
      }

      if (action === "save") {
        const name = readStringParam(rawParams, "name", { required: true });
        const type = readStringParam(rawParams, "type", { required: true });
        const dataStr = readStringParam(rawParams, "data", { required: true });

        const existing = db
          .prepare(
            "SELECT id, frequency FROM my_memory WHERE type = ? AND LOWER(name) = LOWER(?)",
          )
          .get(type, name) as Record<string, unknown> | undefined;

        if (existing) {
          db.prepare(
            "UPDATE my_memory SET data = ?, frequency = frequency + 1, last_used = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          ).run(dataStr, existing.id);

          return jsonResult({
            action: "updated",
            id: existing.id,
            name,
            type,
            frequency: Number(existing.frequency) + 1,
          });
        }

        const result = db
          .prepare(
            "INSERT INTO my_memory (type, name, data, last_used) VALUES (?, ?, ?, CURRENT_TIMESTAMP)",
          )
          .run(type, name, dataStr);

        return jsonResult({
          action: "saved",
          id: result.lastInsertRowid,
          name,
          type,
        });
      }

      return jsonResult({ error: "Invalid action. Use 'lookup' or 'save'." });
    },
  };
}
