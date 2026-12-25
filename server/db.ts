export type Param = string | number | null;
/** The smallest surface both SQLite drivers share: node:sqlite on the server, sql.js in the browser demo. */
export interface Driver {
  exec(sql: string): void;
  run(sql: string, params: Param[]): number;
  all(sql: string, params: Param[]): unknown[];
}
export class Db {
  private depth = 0;
  constructor(private d: Driver) {}
  exec(sql: string) { this.d.exec(sql); }
  /** Returns the number of rows changed. */
  run(sql: string, ...p: Param[]) { return this.d.run(sql, p); }
  all<T>(sql: string, ...p: Param[]) { return this.d.all(sql, p) as T[]; }
  get<T>(sql: string, ...p: Param[]) { return this.d.all(sql, p)[0] as T | undefined; }
  insert(table: string, row: Record<string, Param>) {
    const k = Object.keys(row);
    this.run(`INSERT INTO ${table} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`, ...Object.values(row));
  }
  /** All-or-nothing. A nested call joins the outer transaction. */
  tx<T>(fn: () => T): T {
    if (this.depth > 0) return fn();
    this.d.exec('BEGIN IMMEDIATE');
    this.depth++;
    try {
      const out = fn();
      this.d.exec('COMMIT');
      return out;
    } catch (e) {
      this.d.exec('ROLLBACK');
      throw e;
    } finally { this.depth--; }
  }
}
