import { expect, test, type Page } from '@playwright/test'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { labServer } from '../../scripts/serve-lab.mjs'

type Message = { type: string; [key: string]: unknown }

let lab: Server
let parent: Server
let labUrl = ''
let parentUrl = ''
const parentHits: string[] = []

const listen = (server: Server) =>
  new Promise<number>((done) =>
    server.listen(0, '127.0.0.1', () =>
      done((server.address() as AddressInfo).port),
    ),
  )

test.beforeAll(async () => {
  // frame-ancestors is opened so that host.js's own origin check is tested.
  lab = labServer({ frameAncestors: '*' })
  labUrl = `http://127.0.0.1:${await listen(lab)}`
  parent = createServer((request, response) => {
    parentHits.push(request.url ?? '')
    response.writeHead(200, {
      'Content-Type': 'text/html',
      'Access-Control-Allow-Origin': '*',
    })
    response.end('<!doctype html><title>lesson</title>')
  })
  parentUrl = `http://127.0.0.1:${await listen(parent)}`
})

test.afterAll(() => {
  lab.close()
  parent.close()
})

/** Embed the runner the way a lesson page does and record what it answers. */
async function embed(page: Page, url = parentUrl) {
  await page.goto(url)
  await page.evaluate(async (src) => {
    const w = window as unknown as { log: unknown[] }
    w.log = []
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin')
    addEventListener('message', (e) => {
      if (e.source === frame.contentWindow) w.log.push(e.data)
    })
    frame.src = src + '/index.html'
    const loaded = new Promise((done) => (frame.onload = done))
    document.body.append(frame)
    await loaded
  }, labUrl)
}

const post = (page: Page, message: object) =>
  page.evaluate(
    ([data, target]) =>
      document
        .querySelector('iframe')!
        .contentWindow!.postMessage(data, target as string),
    [{ v: 1, ...message }, labUrl] as const,
  )

const log = (page: Page) =>
  page.evaluate(() => (window as unknown as { log: Message[] }).log)

const forRun = async (page: Page, id: string) =>
  (await log(page)).filter((m) => m.id === id)

async function end(page: Page, id: string) {
  await expect
    .poll(
      async () =>
        (await forRun(page, id)).some((m) =>
          ['done', 'stopped'].includes(m.type),
        ),
      { timeout: 60_000 },
    )
    .toBe(true)
  const messages = await forRun(page, id)
  const text = (stream: string) =>
    messages
      .filter((m) => m.type === 'out' && m.stream === stream)
      .map((m) => m.text)
      .join('')
  return {
    last: messages.at(-1)!,
    stdout: text('stdout'),
    stderr: text('stderr'),
  }
}

async function run(page: Page, id: string, code: string, timeoutMs = 10000) {
  await post(page, { type: 'run', id, code, timeoutMs })
  return end(page, id)
}

const running = (page: Page, id: string) =>
  expect
    .poll(
      async () => (await forRun(page, id)).some((m) => m.stage === 'running'),
      { timeout: 60_000 },
    )
    .toBe(true)

test('answers ping and runs code as __main__', async ({ page }) => {
  await embed(page)
  await post(page, { type: 'ping' })
  await expect
    .poll(async () => (await log(page)).map((m) => m.type))
    .toContain('ready')
  const result = await run(
    page,
    'a',
    'if __name__ == "__main__":\n    print(1 + 1)\n    print("x", end="")',
  )
  expect(result.stdout).toBe('2\nx')
  expect(result.last).toMatchObject({
    type: 'done',
    ok: true,
    truncated: false,
  })
})

test('reports a syntax error and starts each run clean', async ({ page }) => {
  await embed(page)
  const bad = await run(page, 'a', 'def (:')
  expect(bad.stderr).toContain('SyntaxError')
  expect(bad.last).toMatchObject({ type: 'done', ok: false })
  await run(page, 'b', 'secret = 1')
  const next = await run(page, 'c', 'print(secret)')
  expect(next.stderr).toContain('NameError')
})

test('stops an endless loop at the time limit and recovers', async ({
  page,
}) => {
  await embed(page)
  const stuck = await run(page, 'a', 'while True:\n    pass', 2000)
  expect(stuck.last).toMatchObject({ type: 'stopped', reason: 'timeout' })
  const next = await run(page, 'b', 'print("ok")')
  expect(next.stdout).toBe('ok\n')
})

test('stops on request', async ({ page }) => {
  await embed(page)
  await post(page, {
    type: 'run',
    id: 'a',
    code: 'while True:\n    pass',
    timeoutMs: 30000,
  })
  await running(page, 'a')
  await post(page, { type: 'stop' })
  expect((await end(page, 'a')).last).toMatchObject({
    type: 'stopped',
    reason: 'user',
  })
})

test('truncates output, also from a printing loop', async ({ page }) => {
  await embed(page)
  const big = await run(page, 'a', 'print("x" * 100000)')
  expect(big.stdout).toHaveLength(65536)
  expect(big.last).toMatchObject({ truncated: true })
  const flood = await run(page, 'b', 'while True:\n    print("y")', 2000)
  expect(flood.last).toMatchObject({ type: 'stopped', reason: 'timeout' })
  expect(flood.stdout.length).toBeLessThanOrEqual(65536)
})

test('cannot reach another origin from Python', async ({ page }) => {
  await embed(page)
  const result = await run(
    page,
    'a',
    `import js\nawait js.fetch("${parentUrl}/stolen")\nprint("reached")`,
  )
  expect(result.last).toMatchObject({ ok: false })
  expect(result.stdout).toBe('')
  expect(parentHits).not.toContain('/stolen')
})

test('ignores a page on an origin that is not allowed', async ({ page }) => {
  await page.route('http://other.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>x</title>' }),
  )
  await embed(page, 'http://other.test/')
  await post(page, { type: 'ping' })
  await post(page, { type: 'run', id: 'a', code: 'print(1)' })
  await page.waitForTimeout(1500)
  expect(await log(page)).toEqual([])
})
