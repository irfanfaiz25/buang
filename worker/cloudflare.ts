/** Only the parts of Cloudflare's interface used here. */
export interface Statement {
  bind(...values: unknown[]): Statement
  run(): Promise<unknown>
}
export interface Database {
  prepare(sql: string): Statement
  /** All of them or none. */
  batch(statements: Statement[]): Promise<{ results: unknown[]; meta: { changes: number } }[]>
}
export interface Limit {
  limit(options: { key: string }): Promise<{ success: boolean }>
}
export interface Context {
  /** Lets work finish after the answer was sent. */
  waitUntil(work: Promise<unknown>): void
}

/** The address only limits how often somebody can send. It is not stored. */
export const mayAsk = async (request: Request, limit: Limit) =>
  (await limit.limit({ key: request.headers.get('cf-connecting-ip') ?? '' })).success

/** False for requests that another website makes. */
export const fromGame = (request: Request) => request.headers.get('origin') === new URL(request.url).origin
