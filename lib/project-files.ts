import { z } from 'zod'

export const MAX_SOURCE_BYTES = 2 * 1024 * 1024
export const MAX_SOURCE_FILES = 300
export const EXCLUDED_SOURCE_NAMES = [
  '.git', '.next', '.nuxt', '.output', '.turbo', '.vercel', '.vite',
  '.pnpm-store', '.cache', '__pycache__', '.venv', 'coverage', 'dist',
  'node_modules', '.DS_Store',
]
export const SAFE_ENV_NAMES = ['.env.example', '.env.sample', '.env.template']

export function isSourcePath(path: string) {
  return isRelativeSourcePath(path) &&
    path.split('/').every((part) =>
      !EXCLUDED_SOURCE_NAMES.includes(part) && !part.startsWith('.vibe-snapshot-') &&
      (!part.startsWith('.env') || SAFE_ENV_NAMES.includes(part)) &&
      !/\.(pem|key|pfx|p12)$/i.test(part))
}

export function isRelativeSourcePath(path: string) {
  return path.length > 0 && path.length <= 500 &&
    !/[\\:\x00-\x1f\x7f]/.test(path) &&
    path.split('/').every((part) => part && part !== '.' && part !== '..')
}

export const sourceFilesSchema = z.array(z.object({
  path: z.string().refine(isSourcePath),
  data: z.string().max(Math.ceil(MAX_SOURCE_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/)
    .refine((data) => data.length % 4 === 0),
})).max(MAX_SOURCE_FILES).superRefine((files, ctx) => {
  const paths = new Set<string>()
  let bytes = 0
  for (const file of files) {
    const path = file.path.toLowerCase()
    if (paths.has(path)) {
      ctx.addIssue({ code: 'custom', message: 'Source contains conflicting paths.' })
      return
    }
    paths.add(path)
    bytes += file.data.length / 4 * 3 -
      (file.data.endsWith('==') ? 2 : file.data.endsWith('=') ? 1 : 0)
  }
  if (bytes > MAX_SOURCE_BYTES) {
    ctx.addIssue({ code: 'custom', message: 'Source exceeds 2 MiB.' })
  }
  for (const path of paths) {
    const segments = path.split('/')
    segments.pop()
    while (segments.length > 0) {
      if (paths.has(segments.join('/'))) {
        ctx.addIssue({ code: 'custom', message: 'Source contains a file/directory collision.' })
        return
      }
      segments.pop()
    }
  }
})

export type SourceFile = z.infer<typeof sourceFilesSchema>[number]

export function sourceBytes(data: string) {
  return Uint8Array.from(atob(data), (character) => character.charCodeAt(0))
}

export function sourceText(data: string) {
  return new TextDecoder('utf-8', { fatal: true }).decode(sourceBytes(data))
}
