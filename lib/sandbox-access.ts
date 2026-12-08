import { createHmac, timingSafeEqual } from 'node:crypto'

export const SANDBOX_ACCESS_HEADER = 'x-vibe-sandbox-key'

export function isSandboxAccessConfigured() {
  return Boolean(process.env.SANDBOX_SIGNING_SECRET && process.env.SANDBOX_SIGNING_SECRET.length >= 32)
}

function signature(sandboxId: string, expiresAt: string) {
  return createHmac('sha256', process.env.SANDBOX_SIGNING_SECRET!)
    .update(JSON.stringify([sandboxId, expiresAt]))
    .digest('base64url')
}

export function issueSandboxKey(sandboxId: string, timeout: number) {
  const expiresAt = String(Date.now() + timeout + 5 * 60_000)
  return `${expiresAt}.${signature(sandboxId, expiresAt)}`
}

export function canAccessSandbox(sandboxId: string, key: string | null | undefined) {
  if (!isSandboxAccessConfigured() || !key || !/^\d{13}\.[\w-]{43}$/.test(key)) return false
  const [expiresAt, supplied] = key.split('.')
  if (Number(expiresAt) < Date.now()) return false
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(signature(sandboxId, expiresAt)))
}

export function hasSandboxAccess(request: Request, sandboxId: string) {
  return canAccessSandbox(sandboxId, request.headers.get(SANDBOX_ACCESS_HEADER))
}

export function isSameOrigin(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    const source = new URL(origin)
    const host = request.headers.get('host') ?? new URL(request.url).host
    return (source.protocol === 'https:' || source.protocol === 'http:') && source.host === host
  } catch {
    return false
  }
}
