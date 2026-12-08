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
  const logParams = await params
  if (!hasSandboxAccess(request, logParams.sandboxId)) {
    return NextResponse.json({ error: 'Sandbox access expired.' }, { status: 403 })
  }
  const encoder = new TextEncoder()
  const sandbox = await Sandbox.get(logParams)
  const command = await sandbox.getCommand(logParams.cmdId)

  return new NextResponse(
    new ReadableStream({
      async pull(controller) {
        for await (const logline of command.logs()) {
          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                data: logline.data,
                stream: logline.stream,
                timestamp: Date.now(),
              }) + '\n'
            )
          )
        }
        controller.close()
      },
    }),
    { headers: { 'Content-Type': 'application/x-ndjson' } }
  )
}
