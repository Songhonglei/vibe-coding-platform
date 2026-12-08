import { hasSandboxAccess } from '@/lib/sandbox-access'
import { NextRequest, NextResponse } from 'next/server'
import { Sandbox } from '@vercel/sandbox'
import { APIError } from '@vercel/sandbox/dist/api-client/api-error'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ sandboxId: string }> }
) {
  const { sandboxId } = await params
  if (!hasSandboxAccess(request, sandboxId)) {
    return NextResponse.json({ error: 'Sandbox access expired.' }, { status: 403 })
  }
  try {
    const sandbox = await Sandbox.get({ sandboxId })
    return NextResponse.json({ status: sandbox.status })
  } catch (error) {
    if (error instanceof APIError && [404, 410].includes(error.response.status)) {
      return NextResponse.json({ status: 'stopped' })
    }
    return NextResponse.json({ error: 'Sandbox status unavailable.' }, { status: 502 })
  }
}
