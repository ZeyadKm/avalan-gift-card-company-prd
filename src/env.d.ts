declare module 'sql.js/dist/sql-asm.js' { import type { SqlJsStatic } from 'sql.js'; const init: () => Promise<SqlJsStatic>; export default init; }
declare module 'sql.js/dist/sql-wasm-browser.js' { import type { SqlJsStatic } from 'sql.js'; const init: (o: { locateFile: () => string }) => Promise<SqlJsStatic>; export default init; }
