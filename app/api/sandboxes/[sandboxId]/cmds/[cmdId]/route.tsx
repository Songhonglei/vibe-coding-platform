import { hasSandboxAccess } from '@/lib/sandbox-access'
import { NextResponse, type NextRequest } from 'next/server'
import { Sandbox } from '@vercel/sandbox'

interface Params {
  sandboxId: string
  cmdId: string
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<Params> }
) {
  const cmdParams = await params
  if (!hasSandboxAccess(request, cmdParams.sandboxId)) {
    return NextResponse.json({ error: 'Sandbox access expired.' }, { status: 403 })
  }
  const sandbox = await Sandbox.get(cmdParams)
  const command = await sandbox.getCommand(cmdParams.cmdId)

  /**
   * The wait can get to fail when the Sandbox is stopped but the command
   * was still running. In such case we return empty for finish data.
   */
  const done = await command.wait().catch(() => null)
  return NextResponse.json({
    sandboxId: sandbox.sandboxId,
    cmdId: command.cmdId,
    startedAt: command.startedAt,
    exitCode: done?.exitCode,
  })
}
