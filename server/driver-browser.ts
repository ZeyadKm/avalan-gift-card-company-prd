import type { Database } from 'sql.js';
import type { Driver } from './db.ts';
export function browserDriver(db: Database): Driver {
  db.run('PRAGMA foreign_keys=ON');
  return {
    exec: (s) => { db.exec(s); },
    run: (s, p) => { db.run(s, p); return db.getRowsModified(); },
    all: (s, p) => {
      const st = db.prepare(s);
      try {
        st.bind(p);
        const out: unknown[] = [];
        while (st.step()) out.push(st.getAsObject());
        return out;
      } finally { st.free(); }
    },
  };
}
