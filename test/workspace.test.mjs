import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { canAccessSandbox, isSameOrigin, issueSandboxKey } from '../lib/sandbox-access.ts'
import {
  EXCLUDED_SOURCE_NAMES, MAX_SOURCE_BYTES, MAX_SOURCE_FILES,
  SAFE_ENV_NAMES, sourceFilesSchema,
} from '../lib/project-files.ts'
import { collectSource } from '../lib/sandbox-snapshot.ts'
import { previewProjectId } from '../lib/vercel-preview-target.ts'

test('sandbox access keys are scoped to one sandbox and expire', () => {
  process.env.SANDBOX_SIGNING_SECRET = 'temporary-test-key-with-at-least-32-characters'
  const key = issueSandboxKey('project-a', 600000)
  assert.equal(canAccessSandbox('project-a', key), true)
  assert.equal(canAccessSandbox('project-b', key), false)
  assert.equal(canAccessSandbox('project-a', key.slice(0, -1)), false)
  assert.equal(canAccessSandbox('project-a', issueSandboxKey('project-a', -301000)), false)
})

test('same-origin requests work behind a local proxy and cross-site requests are rejected', () => {
  const endpoint = 'http://localhost:3000/api/publish'
  assert.equal(isSameOrigin(new Request(endpoint, {
    headers: { host: 'studio.example', origin: 'https://studio.example' },
  })), true)
  assert.equal(isSameOrigin(new Request(endpoint, {
    headers: { host: 'studio.example', origin: 'https://other.example', 'sec-fetch-site': 'cross-site' },
  })), false)
})

test('source archives reject traversal, conflicting paths and oversized contents', () => {
  const file = (path, data = 'AQ==') => ({ path, data })
  assert.equal(sourceFilesSchema.safeParse([file('app/index.html'), file('.env.example', '')]).success, true)
  for (const path of ['../index.html', 'app/../../index.html', '/etc/passwd', 'a\\b', 'app/.env', 'node_modules/a']) {
    assert.equal(sourceFilesSchema.safeParse([file(path)]).success, false, path)
  }
  assert.equal(sourceFilesSchema.safeParse([file('app'), file('app/index.html')]).success, false)
  assert.equal(sourceFilesSchema.safeParse([file('INDEX.html'), file('index.html')]).success, false)
  assert.equal(sourceFilesSchema.safeParse([file('x', 'AQ=A')]).success, false)
  assert.equal(sourceFilesSchema.safeParse([file('x', Buffer.alloc(MAX_SOURCE_BYTES).toString('base64'))]).success, true)
  assert.equal(sourceFilesSchema.safeParse([file('x', Buffer.alloc(MAX_SOURCE_BYTES + 1).toString('base64'))]).success, false)
})

test('sandbox snapshot captures binary source and deletions while excluding generated and secret files', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'vibe-snapshot-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(join(cwd, 'node_modules'))
  writeFileSync(join(cwd, 'node_modules/ignored.js'), '')
  writeFileSync(join(cwd, '.env'), 'EXAMPLE_SECRET=sample')
  writeFileSync(join(cwd, '.env.example'), 'EXAMPLE_SECRET=')
  writeFileSync(join(cwd, 'index.html'), '<h1>Workspace</h1>')
  writeFileSync(join(cwd, 'image.bin'), Buffer.from([0, 43, 255]))
  symlinkSync('image.bin', join(cwd, 'linked.bin'))
  const snapshot = (id) => {
    const name = `.vibe-snapshot-${id}.json`
    const result = spawnSync(process.execPath, ['-e', collectSource, name,
      JSON.stringify(EXCLUDED_SOURCE_NAMES), JSON.stringify(SAFE_ENV_NAMES),
      String(MAX_SOURCE_BYTES), String(MAX_SOURCE_FILES)], { cwd })
    return { status: result.status, name }
  }
  const first = snapshot('one')
  assert.equal(first.status, 0)
  const files = sourceFilesSchema.parse(JSON.parse(readFileSync(join(cwd, first.name))))
  assert.deepEqual(files.map(({ path }) => path).sort(), ['.env.example', 'image.bin', 'index.html'])
  assert.deepEqual(Buffer.from(files.find(({ path }) => path === 'image.bin').data, 'base64'), Buffer.from([0, 43, 255]))
  rmSync(join(cwd, 'index.html'))
  const second = snapshot('two')
  assert.equal(second.status, 0)
  assert.equal(JSON.parse(readFileSync(join(cwd, second.name))).some(({ path }) => path === 'index.html'), false)
  writeFileSync(join(cwd, 'oversize.bin'), Buffer.alloc(MAX_SOURCE_BYTES + 1))
  assert.equal(snapshot('too-large').status, 42)
})


test('preview deployments require a ready production baseline on the requested Vercel project', () => {
  const id = 'prj_example'
  const deployment = { id: 'dpl_example', readyState: 'READY' }
  assert.equal(previewProjectId({ id, targets: {} }), undefined)
  assert.equal(previewProjectId({ id, targets: { preview: deployment } }), undefined)
  assert.equal(previewProjectId({ id, targets: { production: { ...deployment, readyState: 'ERROR' } } }), undefined)
  assert.equal(previewProjectId({ id, targets: { production: deployment } }), id)
})
