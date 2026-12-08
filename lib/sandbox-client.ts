import { useSandboxStore } from '@/app/state'
import { sourceFilesSchema } from './project-files'

export function sandboxHeaders(sandboxId: string): HeadersInit {
  const state = useSandboxStore.getState()
  return state.sandboxId === sandboxId && state.accessKey
    ? { 'x-vibe-sandbox-key': state.accessKey }
    : {}
}

export async function readSourceSnapshot(sandboxId: string) {
  const response = await fetch(`/api/sandboxes/${sandboxId}/snapshot`, {
    headers: sandboxHeaders(sandboxId),
    cache: 'no-store',
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || '保存源码失败。')
  return sourceFilesSchema.parse(body.files)
}
