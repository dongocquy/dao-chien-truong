import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { D1Database, D1PreparedStatement, D1Result } from './types';

function toSqlInput(val: unknown): SQLInputValue {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'bigint') return val;
  if (val instanceof Uint8Array) return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  return String(val);
}

class LocalD1Statement implements D1PreparedStatement {
  private readonly db: DatabaseSync;
  private readonly sql: string;
  private params: SQLInputValue[] = [];

  constructor(db: DatabaseSync, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    this.params = values.map(toSqlInput);
    return this;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return (row[colName] as T) ?? null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const start = performance.now();
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as T[];
    return {
      results: rows,
      success: true,
      meta: {
        duration: performance.now() - start,
      },
    };
  }

  async run(): Promise<D1Result<never>> {
    const start = performance.now();
    const stmt = this.db.prepare(this.sql);
    const res = stmt.run(...this.params);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(res.changes ?? 0),
        last_row_id: Number(res.lastInsertRowid ?? 0),
        duration: performance.now() - start,
      },
    };
  }
}

export function createLocalSqliteD1(dbFilePath: string): D1Database {
  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const sqlite = new DatabaseSync(dbFilePath);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  return {
    prepare(query: string): D1PreparedStatement {
      return new LocalD1Statement(sqlite, query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      sqlite.exec('BEGIN');
      try {
        for (const statement of statements) {
          results.push((await statement.run()) as D1Result<T>);
        }
        sqlite.exec('COMMIT');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
    async exec(query: string): Promise<{ count: number; duration: number }> {
      const start = performance.now();
      sqlite.exec(query);
      return { count: 1, duration: performance.now() - start };
    },
  };
}
