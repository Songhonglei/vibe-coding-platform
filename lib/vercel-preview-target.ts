import { z } from 'zod'

const readyProject = z.object({
  id: z.string().regex(/^prj_[A-Za-z0-9]+$/),
  targets: z.object({
    production: z.object({
      id: z.string().regex(/^dpl_[A-Za-z0-9]+$/),
      readyState: z.literal('READY'),
    }),
  }),
})

export function previewProjectId(project: unknown) {
  const parsed = readyProject.safeParse(project)
  return parsed.success ? parsed.data.id : undefined
}
