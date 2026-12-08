import { MODEL_NAMES } from '@/ai/constants'
import { availableModelIds } from '@/ai/gateway'
import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    {
      models: availableModelIds().map((id) => ({
        id,
        name: MODEL_NAMES[id] ?? id,
      })),
    },
    { headers: { 'Cache-Control': 'public, max-age=300' } }
  )
}
