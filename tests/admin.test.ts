import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminAction, AdminView } from '../admin/messages'
import { HOST, at, createServer } from './fake-server'

let server: ReturnType<typeof createServer>
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-05T12:00:00') })
  server = createServer()
  server.env.ADMIN_WITHOUT_SIGN_IN = 'yes'
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const view = async (day = '') => (await server.ask(`/admin/api${day && `?day=${day}`}`)).body as AdminView
const act = (action: AdminAction | object, origin = HOST) => server.ask('/admin/api', { method: 'POST', headers: { origin }, body: JSON.stringify(action) })
const add = async (name: string, score: number) => {
  const token = await server.player()
  await server.send(token, { name, score })
  return { token, id: token.split('.')[1] }
}

describe('the panel', () => {
  it('shows a day', async () => {
    await add('Ani', 500)
    expect(await view()).toMatchObject({
      day: '2027-01-05', days: ['2027-01-05', '2027-01-04', 'w2027-01-04', 'w2026-12-28'], listOpen: true, words: [], checkedAt: null,
      waiting: 1, received: 1, limit: 6000, players: 1, shown: [{ name: 'Ani', score: 500, checked: 0, hidden: 0 }], removed: [],
    })
    expect(await view('2027-01-04')).toMatchObject({ players: 0, received: 0, shown: [] })
    expect((await server.ask('/admin/api?day=2026-12-01')).status).toBe(400)
  })

  it('hides a player for the whole day, and brings them back', async () => {
    const { token, id } = await add('Ani', 500)
    await add('Budi', 400)
    expect((await act({ do: 'hide', id })).body).toMatchObject({ players: 1, shown: [{ name: 'Budi' }], removed: [{ name: 'Ani' }] })
    expect((await server.send(token, { name: 'Ani Lagi', score: 900 })).body).toMatchObject({ players: 1, top: [{ name: 'Budi' }], steps: [[4, 1]] })
    await act({ do: 'show', id })
    expect(await server.board()).toMatchObject({ players: 2, top: [{ name: 'Ani Lagi', score: 900 }, { name: 'Budi' }], steps: [[9, 1], [4, 1]] })
  })

  it('has the last word about a score that was found wrong', async () => {
    const { id } = await add('Ani', 500)
    server.sqlite.exec('UPDATE scores SET checked = 2')
    expect(await view()).toMatchObject({ players: 0, removed: [{ checked: 2 }] })
    expect((await act({ do: 'show', id })).body).toMatchObject({ players: 1, waiting: 0, shown: [{ checked: 1 }] })
  })

  it('blocks a word for new names and for those on the list', async () => {
    await add('Si Kampret', 500)
    const { token } = await add('Budi', 400)
    expect((await act({ do: 'words', words: ['Kampret', 'kampret'] })).body).toMatchObject({ words: ['kampret'], shown: [{ name: 'Budi' }], removed: [{ name: 'Si Kampret' }] })
    expect((await server.send(token, { name: 'K4mpret' })).body).toEqual({ error: 'name' })
    expect((await act({ do: 'words', words: ['dua kata'] })).body).toEqual({ error: 'word' })
    expect((await act({ do: 'words', words: [] })).body).toMatchObject({ words: [] })
  })

  it('closes the list without stopping the game', async () => {
    const { token } = await add('Ani', 500)
    expect((await act({ do: 'list', open: false })).body).toMatchObject({ listOpen: false, shown: [{ name: 'Ani' }] })
    expect((await server.ask('/api/daily/board')).body).toEqual({ error: 'off' })
    expect((await server.send(token, { score: 900 })).body).toEqual({ error: 'off' })
    expect((await server.ask('/api/daily')).status).toBe(200)
    await act({ do: 'list', open: true })
    expect((await server.board()).top).toMatchObject([{ score: 500 }])
  })

  it('refuses other websites and anything unknown', async () => {
    expect((await act({ do: 'list', open: false }, 'https://elsewhere.test')).body).toEqual({ error: 'origin' })
    for (const action of [{}, { do: 'drop' }, { do: 'hide' }, { do: 'list', open: 'no' }, { do: 'words', words: 'x' }]) expect((await act(action)).status, JSON.stringify(action)).toBe(400)
    expect((await server.ask('/admin/api', { method: 'DELETE' })).status).toBe(405)
  })
})

describe('signing in', () => {
  const TEAM = 'team.cloudflareaccess.com'
  const ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }
  const encode = (value: string | Uint8Array<ArrayBuffer>) => Buffer.from(value).toString('base64url')
  const open = (token?: string) => server.ask('/admin/api', token ? { headers: { 'cf-access-jwt-assertion': token } } : {})

  async function setUp() {
    Object.assign(server.env, { ACCESS_TEAM: TEAM, ACCESS_AUD: 'this-app' })
    // Later than the keys another test left behind.
    vi.setSystemTime(Date.now() + Math.ceil(performance.now()) * 100_000_000)
    const pair = await crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify'])
    const fetchKeys = vi.fn(async (_: string) => Response.json({ keys: [{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' }] }))
    vi.stubGlobal('fetch', fetchKeys)
    const seconds = Date.now() / 1000
    const token = async (claims: object = {}, head: object = {}) => {
      const text = `${encode(JSON.stringify({ alg: 'RS256', kid: 'k1', ...head }))}.${encode(JSON.stringify({ iss: `https://${TEAM}`, aud: ['this-app'], exp: seconds + 600, nbf: seconds - 5, ...claims }))}`
      return `${text}.${encode(new Uint8Array(await crypto.subtle.sign(ALGORITHM.name, pair.privateKey, new TextEncoder().encode(text))))}`
    }
    return { token, fetchKeys, seconds }
  }

  it('lets in who Cloudflare Access let in', async () => {
    const { token, fetchKeys } = await setUp()
    expect((await open(await token())).status).toBe(200)
    expect((await open(await token({ aud: 'this-app' }))).status).toBe(200)
    expect(fetchKeys.mock.calls).toEqual([[`https://${TEAM}/cdn-cgi/access/certs`]])
  })

  it('nobody else, also not with the setting for developers', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { token, fetchKeys, seconds } = await setUp()
    const good = await token()
    const [head, , signature] = good.split('.')
    const wrong = [
      undefined, 'x', 'a.b.c', `${head}.${encode(JSON.stringify({ iss: `https://${TEAM}`, aud: ['this-app'], exp: seconds + 9999 }))}.${signature}`,
      await token({ aud: ['another-app'] }), await token({ iss: 'https://other.cloudflareaccess.com' }), await token({ exp: seconds - 1 }),
      await token({ exp: undefined }), await token({ nbf: seconds + 300 }), await token({}, { alg: 'none' }), await token({}, { kid: 'k2' }), await token({}, { kid: 'k3' }),
    ]
    for (const each of wrong) expect((await open(each)).body, each).toEqual({ error: 'signin' })
    expect(fetchKeys).toHaveBeenCalledTimes(1)
    server.env.ACCESS_AUD = ''
    expect((await open(good)).status).toBe(401)
    Object.assign(server.env, { ACCESS_TEAM: '', ADMIN_WITHOUT_SIGN_IN: undefined })
    expect((await open(good)).status).toBe(401)
  })
})
