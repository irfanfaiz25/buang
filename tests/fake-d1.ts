import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { Database, Statement } from '../worker/cloudflare'

/** Cloudflare's database interface on top of a real SQLite database in memory. */
export function fakeD1(schema: string) {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync(new URL(`../${schema}`, import.meta.url), 'utf8'))
  const prepare = (sql: string, values: SQLInputValue[] = []): Statement & { all(): unknown[] } => ({
    bind: (...more) => prepare(sql, more as SQLInputValue[]),
    all: () => sqlite.prepare(sql).all(...values),
    async run() {
      return this.all()
    },
  })
  const database: Database = {
    prepare,
    async batch(statements) {
      // Like the free plan, for one request.
      if (statements.length > 50) throw new Error('Too many statements')
      sqlite.exec('BEGIN')
      try {
        const results = statements.map((statement) => ({ results: (statement as ReturnType<typeof prepare>).all(), meta: { changes: 0 } }))
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
  return { database, sqlite }
}
