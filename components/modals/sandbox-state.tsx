'use client'

import { useSandboxStore } from '@/app/state'
import { sandboxHeaders } from '@/lib/sandbox-client'
import { useEffect } from 'react'
import useSWR from 'swr'

export function SandboxState() {
  const { sandboxId, status, setStatus } = useSandboxStore()
  const { data } = useSWR(
    sandboxId && status === 'running' ? `/api/sandboxes/${sandboxId}` : null,
    async (url) => {
      const response = await fetch(url, { headers: sandboxHeaders(sandboxId!) })
      if (response.status === 403 || response.status === 404) return 'stopped'
      if (!response.ok) return undefined
      const { status } = await response.json()
      return status === 'stopped' || status === 'stopping' || status === 'failed'
        ? 'stopped'
        : undefined
    },
    { refreshInterval: 15000 },
  )

  useEffect(() => {
    if (data === 'stopped') setStatus('stopped')
  }, [data, setStatus])

  return null
}
