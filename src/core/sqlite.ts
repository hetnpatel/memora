import initSqlJs, { type SqlJsStatic } from 'sql.js'

let p: Promise<SqlJsStatic> | undefined

/** Loads sql.js once. In the browser the wasm comes from Vite's asset url; in Node it resolves itself. */
export function getSql(): Promise<SqlJsStatic> {
  if (!p) {
    p = typeof process !== 'undefined' && !!process.versions?.node
      ? initSqlJs()
      : import('sql.js/dist/sql-wasm.wasm?url').then((m) => initSqlJs({ locateFile: () => m.default }))
  }
  return p
}
