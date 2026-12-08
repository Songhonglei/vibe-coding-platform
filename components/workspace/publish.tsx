'use client'

import { Download, ExternalLink, Loader2, Upload } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { sourceText } from '@/lib/project-files'
import type { Deployment, Project } from '@/lib/workspace-data'

const statusLabels: Record<string, string> = {
  QUEUED: '等待构建',
  INITIALIZING: '正在初始化',
  BUILDING: '正在构建',
  READY: '部署已就绪',
  ERROR: '部署失败',
  CANCELED: '部署已取消',
}

function initialFramework(project: Project) {
  const config = project.files.find(({ path }) => path === 'package.json')
  try {
    const pkg = config ? JSON.parse(sourceText(config.data)) : {}
    if (pkg.dependencies?.next || pkg.devDependencies?.next) return 'nextjs'
    if (pkg.dependencies?.vite || pkg.devDependencies?.vite) return 'vite'
  } catch {}
  return 'static'
}

export function Publish({ project, disabled, onDownload, onDeployment }: {
  project: Project
  disabled: boolean
  onDownload: () => void
  onDeployment: (deployment: Deployment) => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [framework, setFramework] = useState(initialFramework(project))
  const [target, setTarget] = useState<Deployment['target']>('preview')
  const [token, setToken] = useState('')
  const [teamId, setTeamId] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [deployment, setDeployment] = useState(project.deployment)
  const onDeploymentRef = useRef(onDeployment)
  useLayoutEffect(() => { onDeploymentRef.current = onDeployment }, [onDeployment])

  const onOpenChange = (next: boolean) => {
    if (submitting) return
    setOpen(next)
    if (next) {
      setName((value) => value || project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55) || `app-${project.id.slice(0, 8)}`)
      setFramework(initialFramework(project))
    } else {
      setToken('')
      setError('')
    }
  }

  useEffect(() => {
    if (!open || !deployment || !token || ['READY', 'ERROR', 'CANCELED'].includes(deployment.state)) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const query = new URLSearchParams({ id: deployment.id, target: deployment.target })
        if (teamId.trim()) query.set('teamId', teamId.trim())
        const response = await fetch(`/api/publish?${query}`, {
          headers: { Authorization: `Bearer ${token.trim()}` },
          signal: controller.signal,
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        const latest = { ...deployment, ...result }
        setDeployment(latest)
        setError('')
        if (latest.state !== deployment.state || latest.url !== deployment.url) onDeploymentRef.current(latest)
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : '查询部署状态失败。')
      }
    }, 3000)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, deployment, token, teamId])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || disabled || project.sourceDirty) return
    setError('')
    setSubmitting(true)
    try {
      const response = await fetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.trim()}` },
        body: JSON.stringify({
          name, framework, target, teamId: teamId.trim() || undefined, files: project.files,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      setDeployment(result)
      onDeployment(result)
    } catch (error) {
      setError(error instanceof Error ? error.message : '无法创建部署。')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <button type="button" className="studio-button studio-primary" disabled={disabled}>
          <Upload size={15} /> 发布
        </button>
      </DialogTrigger>
      <DialogContent className="studio-dialog max-h-[min(90dvh,760px)] overflow-auto">
        <DialogHeader>
          <DialogTitle>发布项目</DialogTitle>
          <DialogDescription>下载可部署的源码，或把已保存的版本部署到你的 Vercel 项目。</DialogDescription>
        </DialogHeader>
        <div className="studio-publish-choice">
          <div><strong>下载源码</strong><p>用 ZIP 在支持该框架的主机上部署。</p></div>
          <button type="button" onClick={onDownload} className="studio-button"><Download size={15} /> ZIP</button>
        </div>
        {deployment && (
          <div className="studio-publish-choice" aria-live="polite">
            <div><strong>{statusLabels[deployment.state] ?? deployment.state}</strong>
              <p>{deployment.error || (deployment.target === 'preview' ? 'Vercel 预览环境' : 'Vercel 生产环境')}</p>
              {deployment.url && deployment.state === 'READY' && <a href={deployment.url} target="_blank" rel="noreferrer">打开应用 <ExternalLink size={13} /></a>}
              {deployment.dashboard && <a href={deployment.dashboard} target="_blank" rel="noreferrer">查看构建 <ExternalLink size={13} /></a>}
            </div>
          </div>
        )}
        <form className="studio-publish-form" onSubmit={submit}>
          <label>Vercel 项目名称<input required value={name} onChange={(e) => setName(e.target.value)} maxLength={64} pattern="[a-z0-9](?:[a-z0-9\-]{0,62}[a-z0-9])?" /></label>
          <div className="studio-form-columns">
            <label>框架<select value={framework} onChange={(e) => setFramework(e.target.value)}><option value="nextjs">Next.js</option><option value="vite">Vite</option><option value="static">静态 HTML</option></select></label>
            <label>环境<select value={target} onChange={(e) => setTarget(e.target.value as Deployment['target'])}><option value="preview">预览</option><option value="production">生产</option></select></label>
          </div>
          <label>Vercel 访问令牌<input type="password" required value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} /></label>
          <p className="studio-helper">令牌仅在此发布窗口使用。<a href="https://vercel.com/account/tokens" target="_blank" rel="noreferrer">创建令牌</a></p>
          <button type="button" className="studio-text-button" onClick={() => setAdvanced(!advanced)} aria-expanded={advanced}>团队设置</button>
          {advanced && <label>Vercel 团队 ID（可选）<input value={teamId} onChange={(e) => setTeamId(e.target.value)} placeholder="team_…" /></label>}
          <p className="studio-helper">{target === 'production'
            ? '这会更新所选 Vercel 项目的生产环境。'
            : '预览需要一个已有生产部署的 Vercel 项目。新项目可先下载 ZIP。'}</p>
          {project.sourceDirty && <p className="studio-helper">请先保存最新源码，再发起部署。</p>}
          {error && <p className="studio-error" role="alert">{error}</p>}
          <button type="submit" className="studio-button studio-primary" disabled={submitting || !!project.sourceDirty}>
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
            {target === 'production' ? '部署到生产环境' : '创建预览部署'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
