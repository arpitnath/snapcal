// DbAdapter interface — injected by NestJS server when using PostgreSQL
// Falls back to SQLite (getDb) when running standalone

export interface DbAdapter {
  nutritionQuery: (source: string, foodName: string) => Promise<Record<string, unknown> | null>;
  insertMeal: (meal: Record<string, unknown>) => Promise<Record<string, unknown>>;
  getMealsByDate: (date: string) => Promise<Record<string, unknown>[]>;
  getUserProfile: () => Promise<Record<string, unknown> | null>;
  memoryLookup: (type: string | null, query: string | null) => Promise<Record<string, unknown>[]>;
  memorySave: (type: string, name: string, data: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

let _adapter: DbAdapter | null = null;

export function setDbAdapter(adapter: DbAdapter) {
  _adapter = adapter;
}

export function getDbAdapter(): DbAdapter | null {
  return _adapter;
}
