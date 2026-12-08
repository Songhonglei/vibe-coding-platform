import { randomUUID } from 'node:crypto'
import { Sandbox } from '@vercel/sandbox'
import {
  EXCLUDED_SOURCE_NAMES, MAX_SOURCE_BYTES, MAX_SOURCE_FILES, SAFE_ENV_NAMES, sourceFilesSchema,
} from '@/lib/project-files'
import { hasSandboxAccess } from '@/lib/sandbox-access'

import { collectSource } from '@/lib/sandbox-snapshot'

export async function GET(request: Request, { params }: { params: Promise<{ sandboxId: string }> }) {
  const { sandboxId } = await params
  if (!hasSandboxAccess(request, sandboxId)) return Response.json({ error: '工作环境访问已失效。' }, { status: 403 })

  const output = `.vibe-snapshot-${randomUUID()}.json`
  let sandbox: Sandbox | undefined
  try {
    sandbox = await Sandbox.get({ sandboxId })
    if (sandbox.status !== 'running') {
      return Response.json({ error: '工作环境已结束。可继续使用上次保存的源码。' }, { status: 410 })
    }
    const result = await sandbox.runCommand('node', [
      '-e', collectSource, output, JSON.stringify(EXCLUDED_SOURCE_NAMES),
      JSON.stringify(SAFE_ENV_NAMES), String(MAX_SOURCE_BYTES), String(MAX_SOURCE_FILES),
    ])
    if (result.exitCode === 42) {
      return Response.json({ error: '源码超出 300 个文件或 2 MiB 的保存上限。' }, { status: 413 })
    }
    if (result.exitCode !== 0) throw new Error('Source collection failed.')
    const file = await sandbox.readFile({ path: output })
    if (!file) throw new Error('Missing source snapshot.')
    const chunks: Buffer[] = []
    let length = 0
    for await (const chunk of file) {
      const buffer = Buffer.from(chunk)
      length += buffer.length
      if (length > 3 * 1024 * 1024) throw new Error('Source snapshot exceeds limit.')
      chunks.push(buffer)
    }
    const files = sourceFilesSchema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
    return Response.json({ files }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: '未能保存这次源码。可重试，或继续使用上次保存的版本。' }, { status: 502 })
  } finally {
    await sandbox?.runCommand('rm', ['-f', output]).catch(() => null)
  }
}
