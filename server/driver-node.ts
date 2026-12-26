import { DatabaseSync } from 'node:sqlite';
import type { Driver } from './db.ts';
export function nodeDriver(path: string): Driver {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  return {
    exec: (s) => db.exec(s),
    run: (s, p) => Number(db.prepare(s).run(...p).changes),
    all: (s, p) => db.prepare(s).all(...p),
  };
}
