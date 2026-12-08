import { z } from 'zod'
import { isSameOrigin } from '@/lib/sandbox-access'
import { sourceFilesSchema } from '@/lib/project-files'
import type { Deployment } from '@/lib/workspace-data'
import { previewProjectId } from '@/lib/vercel-preview-target'

const nameSchema = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/)
const teamSchema = z.string().regex(/^team_[A-Za-z0-9]+$/).optional()
const idSchema = z.string().regex(/^dpl_[A-Za-z0-9]+$/)
const targetSchema = z.enum(['preview', 'production'])
const publishSchema = z.object({
  files: sourceFilesSchema,
  name: nameSchema,
  teamId: teamSchema,
  target: targetSchema,
  framework: z.enum(['nextjs', 'vite', 'static']),
})
const statusSchema = z.object({ id: idSchema, teamId: teamSchema, target: targetSchema })
const providerSchema = z.object({
  id: idSchema.optional(),
  uid: idSchema.optional(),
  url: z.string().optional(),
  inspectorUrl: z.string().optional(),
  readyState: z.string().optional(),
  errorMessage: z.string().optional(),
  target: z.string().nullable().optional(),
})

function secureUrl(value: string | undefined, domain: string) {
  if (!value) return undefined
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`)
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      (url.hostname === domain || url.hostname.endsWith(`.${domain}`))) return url.href
  } catch {}
}

const previewUnavailable = '请选择一个已有就绪生产部署的 Vercel 项目。Vercel 可能会把空项目的首次部署发布到生产环境。'

function vercelFetch(path: string, authorization: string, teamId?: string, body?: object) {
  const url = new URL(path, 'https://api.vercel.com')
  if (teamId) url.searchParams.set('teamId', teamId)
  return fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
}

async function vercelRequest(
  request: Request,
  path: string,
  target: Deployment['target'],
  teamId?: string,
  body?: { name: string; [key: string]: unknown },
) {
  const authorization = request.headers.get('authorization')
  if (!isSameOrigin(request) || !authorization || !/^Bearer [A-Za-z0-9._-]{10,512}$/.test(authorization)) {
    return Response.json({ error: '请输入有效的 Vercel 访问令牌。' }, { status: 401 })
  }
  try {
    let deploymentBody = body
    if (body && target === 'preview') {
      const project = await vercelFetch(`/v9/projects/${encodeURIComponent(body.name)}`, authorization, teamId)
      if (project.status === 404) return Response.json({ error: previewUnavailable }, { status: 409 })
      if (!project.ok) {
        return Response.json({ error: '无法确认预览目标。请检查 Vercel 令牌、团队和项目名称。' }, {
          status: project.status === 401 || project.status === 403 ? project.status : 502,
        })
      }
      const id = previewProjectId(await project.json())
      if (!id) return Response.json({ error: previewUnavailable }, { status: 409 })
      deploymentBody = { ...body, project: id }
    }
    const response = await vercelFetch(path, authorization, teamId, deploymentBody)
    const result = await response.json().catch(() => null)
    if (!response.ok) {
      const upstream = typeof result?.error?.message === 'string'
        ? result.error.message.split(authorization.slice(7)).join('[已隐藏]').slice(0, 400)
        : undefined
      return Response.json({ error: upstream || `Vercel 请求失败（HTTP ${response.status}）。` }, {
        status: response.status >= 400 && response.status < 500 ? response.status : 502,
      })
    }
    const data = providerSchema.parse(result)
    if (data.target !== undefined && (data.target ?? 'preview') !== target) {
      return Response.json({ error: 'Vercel 返回的部署环境与所选环境不一致，请在 Vercel 控制台核对。' }, { status: 409 })
    }
    const id = data.id ?? data.uid
    if (!id) throw new Error('Missing deployment ID.')
    const deployment: Deployment = {
      id,
      state: data.readyState || 'QUEUED',
      url: secureUrl(data.url, 'vercel.app'),
      dashboard: secureUrl(data.inspectorUrl, 'vercel.com'),
      target,
      error: data.errorMessage?.split(authorization.slice(7)).join('[已隐藏]').slice(0, 400),
    }
    return Response.json(deployment, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: '暂时无法联系 Vercel。请先在 Vercel 控制台确认是否已创建部署。' }, { status: 502 })
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: '请求来源无效。' }, { status: 403 })
  const data = publishSchema.safeParse(await request.json().catch(() => null))
  if (!data.success || data.data.files.length === 0) {
    return Response.json({ error: '项目名称、部署选项或源码不符合要求。' }, { status: 400 })
  }
  const { files, name, teamId, target, framework } = data.data
  const deploymentFiles = files.map(({ path, data }) => ({ file: path, data, encoding: 'base64' }))
  const hasVercelConfig = files.some(({ path }) => ['vercel.json', 'vercel.ts', 'now.json'].includes(path))
  if (framework === 'static' && !hasVercelConfig) {
    // A null framework in the API request can inherit the target project's preset.
    deploymentFiles.push({
      file: 'vercel.json',
      data: Buffer.from('{"framework":null}').toString('base64'),
      encoding: 'base64',
    })
  }
  return vercelRequest(request, '/v13/deployments', target, teamId, {
    name,
    files: deploymentFiles,
    projectSettings: { framework: framework === 'static' ? null : framework },
    ...(target === 'production' ? { target } : {}),
  })
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const parsed = statusSchema.safeParse({
    id: url.searchParams.get('id'),
    teamId: url.searchParams.get('teamId') || undefined,
    target: url.searchParams.get('target'),
  })
  if (!parsed.success) return Response.json({ error: '部署编号无效。' }, { status: 400 })
  const { id, teamId, target } = parsed.data
  return vercelRequest(request, `/v13/deployments/${id}`, target, teamId)
}
