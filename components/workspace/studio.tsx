'use client'

import {
  Check, ChevronDown, CloudOff, Download, FolderOpen, Loader2, Pencil, Plus, Search, Workflow,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useChat } from '@ai-sdk/react'
import { toast } from 'sonner'
import { Chat } from '@/app/chat'
import { Logs } from '@/app/logs'
import { useSandboxStore } from '@/app/state'
import type { ChatUIMessage } from '@/components/chat/types'
import { CommandLogsStream } from '@/components/commands-logs/commands-logs-stream'
import { ErrorMonitor } from '@/components/error-monitor/error-monitor'
import { useMonitorState } from '@/components/error-monitor/state'
import { FileExplorer } from '@/components/file-explorer/file-explorer'
import { SandboxState } from '@/components/modals/sandbox-state'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useSettings } from '@/components/settings/use-settings'
import { ChatProvider, useSharedChatContext } from '@/lib/chat-context'
import { sourceBytes, sourceText, type SourceFile } from '@/lib/project-files'
import { readSourceSnapshot } from '@/lib/sandbox-client'
import { newProject, readProjects, saveProject, type Project, type ProjectChanges, type WorkspaceMessage } from '@/lib/workspace-data'
import { Publish } from './publish'

import { PreviewPane } from './preview-pane'
import { WorkspaceTabs, useWorkspaceLayout, type WorkspaceTab } from './workspace-tabs'

const ACTIVE_PROJECT = 'vibe-active-project'

export function Studio() {
  const [projects, setProjects] = useState<Project[]>([])
  const [activeId, setActiveId] = useState<string>()
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const running = useRef(true)

  const record = useCallback((project: Project) => {
    setProjects((list) => [project, ...list.filter(({ id }) => id !== project.id)])
  }, [])

  const openProject = useCallback((project: Project) => {
    useSandboxStore.getState().reset(project.files.map(({ path }) => path))
    useMonitorState.setState({ cursor: 0, scheduled: false })
    try { localStorage.setItem(ACTIVE_PROJECT, project.id) } catch {}
    setActiveId(project.id)
  }, [])

  useEffect(() => {
    running.current = true
    let canceled = false
    async function load() {
      try {
        const list = await readProjects()
        let remembered: string | null = null
        try { remembered = localStorage.getItem(ACTIVE_PROJECT) } catch {}
        if (canceled) return
        const project = list.find(({ id }) => id === remembered) ?? list[0] ?? await saveProject(newProject())
        if (canceled) return
        setProjects(list.length ? list : [project])
        openProject(project)
      } catch {
        if (!canceled) setLoadError('无法打开浏览器的项目存储。请允许本站存储数据后重试。')
      } finally {
        if (!canceled) setLoading(false)
      }
    }
    void load()
    return () => { canceled = true; running.current = false }
  }, [openProject])

  async function create(example = false) {
    if (loading || loadError) return
    setLoading(true)
    try {
      const project = await saveProject(newProject(example))
      if (!running.current) return
      record(project)
      openProject(project)
    } catch {
      toast.error('创建项目失败，请检查浏览器存储。')
    } finally {
      if (running.current) setLoading(false)
    }
  }

  const project = projects.find(({ id }) => id === activeId)
  return project ? (
    <ProjectSession key={project.id} project={project} projects={projects} record={record}
      openProject={openProject} onCreate={create} loading={loading} />
  ) : (
    <main className="studio">
      <header className="studio-topbar"><Brand /></header>
      <div className="studio-start-state" role={loadError ? 'alert' : 'status'}>
        {loadError ? <><CloudOff size={23} /><p>{loadError}</p><button className="studio-button" type="button" onClick={() => window.location.reload()}>重试</button></>
          : <><Loader2 size={20} className="animate-spin" /><p>正在打开工作台</p></>}
      </div>
    </main>
  )
}

function Brand() {
  return <div className="studio-brand"><span><Workflow size={20} strokeWidth={2.25} aria-hidden="true" /></span><b>Vibe</b><small>工作台</small></div>
}

type SessionProps = {
  project: Project
  projects: Project[]
  record: (project: Project) => void
  openProject: (project: Project) => void
  onCreate: (example?: boolean) => void
  loading: boolean
}

function ProjectSession(props: SessionProps) {
  const { project, record } = props
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const savingRef = useRef(false)

  const save = useCallback(async (changes: ProjectChanges) => {
    try {
      record(await saveProject(project, changes))
      return true
    } catch {
      setSaveError('浏览器无法写入项目。请下载已有源码后检查可用空间。')
      return false
    }
  }, [project, record])

  async function saveSource(messages?: WorkspaceMessage[]) {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setSaveError('')
    const { sandboxId, status } = useSandboxStore.getState()
    try {
      if (sandboxId && status === 'running') {
        if (messages) await save({ messages, sourceDirty: true })
        const files = await readSourceSnapshot(sandboxId)
        const saved = await save({ files, snapshotAt: Date.now(), sourceDirty: false })
        if (saved) useSandboxStore.setState({ paths: files.map(({ path }) => path) })
      } else if (messages) {
        await save({ messages })
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '未能保存最新源码。')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function onFinish(messages: ChatUIMessage[]) {
    const text = messages.flatMap(({ id, role, parts }) => {
      if (role !== 'user' && role !== 'assistant') return []
      const content = parts.flatMap((part) => part.type === 'text' ? [part.text] : []).join('\n').trim()
      return content ? [{ id, role, text: content }] : []
    })
    void saveSource(text)
  }

  return (
    <ChatProvider project={project} onFinish={onFinish}>
      <ErrorMonitor paused={saving}>
        <ProjectView {...props} saving={saving} saveError={saveError} save={save} retrySave={() => void saveSource()} />
      </ErrorMonitor>
      <CommandLogsStream />
      <SandboxState />
    </ChatProvider>
  )
}

function ProjectView({
  project, projects, openProject, onCreate, loading, saving, saveError, save, retrySave,
}: SessionProps & {
  saving: boolean
  saveError: string
  save: (changes: ProjectChanges) => Promise<boolean>
  retrySave: () => void
}) {
  const [tab, setTab] = useState<WorkspaceTab>(project.files.length ? 'preview' : 'chat')
  const { compact, selected, tabId } = useWorkspaceLayout(tab)
  const [query, setQuery] = useState('')
  const [restoring, setRestoring] = useState(false)
  const [projectList, setProjectList] = useState(false)
  const [rename, setRename] = useState(false)
  const [title, setTitle] = useState(project.name)
  const { chat } = useSharedChatContext()
  const { status: chatStatus, sendMessage, clearError } = useChat({ chat })
  const { status: sandboxStatus, sandboxId, url, paths } = useSandboxStore()
  const { modelId, reasoningEffort } = useSettings()
  const busy = restoring || saving || loading || chatStatus === 'submitted' || chatStatus === 'streaming'
  const livePreview = sandboxStatus === 'running' ? url : undefined
  const matching = projects.filter((item) => item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const saveLabel = saving ? '正在保存' : project.sourceDirty ? '源码待保存' : '本机已保存'
  const savedPreview = !livePreview ? getStaticPreview(project.files) : undefined

  function onStart(prompt: string) {
    const changes: ProjectChanges = {}
    if (project.name === '未命名项目') changes.name = Array.from(prompt).slice(0, 30).join('')
    if (sandboxStatus === 'running') changes.sourceDirty = true
    if (Object.keys(changes).length) void save(changes)
  }

  async function restartPreview() {
    if (busy) return
    clearError()
    setTab('preview')
    if (project.files.length !== 1 || project.files[0].path !== 'index.html') {
      await sendMessage({ text: '恢复此项目的运行预览。使用已保存的源码，只安装运行所需的依赖并启动应用，不修改源码。' }, { body: { modelId, reasoningEffort } })
      return
    }
    setRestoring(true)
    try {
      const response = await fetch('/api/sandboxes/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: project.files }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      const workspace = useSandboxStore.getState()
      workspace.setSandboxId(result.id, result.key)
      workspace.setUrl(result.url, crypto.randomUUID())
      retrySave()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '无法恢复预览。')
    } finally {
      setRestoring(false)
    }
  }

  async function download() {
    try {
      const { zipSync } = await import('fflate')
      const data = zipSync(Object.fromEntries(project.files.map(({ path, data }) => [path, sourceBytes(data)])))
      const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/zip' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `${project.name.replace(/[\\/:*?"<>|]/g, '-').slice(0, 60) || 'vibe-project'}.zip`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch {
      toast.error('无法打包当前源码。')
    }
  }

  async function renameProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (title.trim() && await save({ name: title.trim() })) setRename(false)
  }

  return (
    <main className="studio">
      <header className="studio-topbar">
        <Brand />
        <div className="studio-projectbar">
          <Dialog open={projectList} onOpenChange={(open) => { setProjectList(open); if (open) setQuery('') }}>
            <DialogTrigger asChild>
              <button className="studio-button studio-project-label" type="button" disabled={busy}><FolderOpen size={16} /><span>{project.name}</span><ChevronDown size={14} /></button>
            </DialogTrigger>
            <DialogContent className="studio-dialog">
              <DialogHeader><DialogTitle>我的项目</DialogTitle><DialogDescription>打开保存在当前浏览器的项目。</DialogDescription></DialogHeader>
              <label className="studio-search"><Search size={16} /><input type="search" aria-label="搜索项目" placeholder="搜索项目" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
              <div className="studio-project-list">
                {!matching.length && <p>没有符合条件的项目。</p>}
                {matching.map((item) => <button type="button" key={item.id} aria-current={item.id === project.id} onClick={() => {
                  setProjectList(false)
                  if (item.id !== project.id) openProject(item)
                }}><FolderOpen size={17} /><span>{item.name}</span><small>{item.files.length} 个文件</small></button>)}
              </div>
              <button type="button" className="studio-button studio-primary" onClick={() => { setProjectList(false); onCreate() }}><Plus size={15} /> 新建项目</button>
            </DialogContent>
          </Dialog>
          <Dialog open={rename} onOpenChange={(open) => { if (open) setTitle(project.name); setRename(open) }}>
            <DialogTrigger asChild><button type="button" className="studio-icon-button" aria-label="重命名项目" disabled={busy}><Pencil size={15} /></button></DialogTrigger>
            <DialogContent className="studio-dialog">
              <DialogHeader><DialogTitle>重命名项目</DialogTitle><DialogDescription>名称会显示在项目列表和源码文件名中。</DialogDescription></DialogHeader>
              <form className="studio-publish-form" onSubmit={renameProject}>
                <label>项目名称<input required maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
                <button type="submit" className="studio-button studio-primary">保存名称</button>
              </form>
            </DialogContent>
          </Dialog>
          <button className="studio-icon-button studio-new-project" type="button" aria-label="新建项目" title="新建项目" disabled={busy} onClick={() => onCreate()}><Plus size={18} /></button>
        </div>
        <div className="studio-toolbar">
          <span className="studio-save-status" title={saveLabel} role="status">{saving ? <Loader2 size={15} className="animate-spin" /> : project.sourceDirty ? <CloudOff size={15} /> : <Check size={15} />}<span>{saveLabel}</span></span>
          <button className="studio-button studio-download" type="button" onClick={download} disabled={!project.files.length || busy} aria-label={project.sourceDirty ? '下载已保存版本' : '下载源码'}><Download size={16} /><span>下载 ZIP</span></button>
          <Publish project={project} disabled={!project.files.length || busy} onDownload={download} onDeployment={(deployment) => void save({ deployment })} />
        </div>
      </header>
      {(saveError || (sandboxStatus === 'stopped' && project.files.length > 0)) && <div className="studio-notice" role="status">
        <span>{saveError || '临时沙箱已结束，已保存的源码仍可打开。'}</span>
        {sandboxStatus === 'running' && saveError && <button type="button" onClick={retrySave} disabled={busy}>重试保存</button>}
        {sandboxStatus === 'stopped' && <button type="button" onClick={restartPreview} disabled={busy}>恢复预览</button>}
      </div>}
      <div className="studio-body">
        <div className="studio-chat-column" hidden={compact && selected !== 'chat'}
          role={compact ? 'tabpanel' : undefined} aria-labelledby={compact ? tabId('chat') : undefined}>
          <Chat projectId={project.id} saving={saving} restoring={restoring} hasSource={!!project.files.length} onStart={onStart} />
        </div>
        <div className="studio-stage-bar">
          <WorkspaceTabs selected={selected} compact={compact} tabId={tabId} onSelect={setTab} />
        </div>
        <section className="studio-stage" aria-label="项目输出" hidden={selected === 'chat'}>
          <div className="studio-stage-content" role="tabpanel" aria-labelledby={tabId('preview')} hidden={selected !== 'preview'}>
            {selected === 'preview' && <PreviewPane live={livePreview} saved={savedPreview} hasFiles={!!project.files.length}
              busy={busy} onRestore={restartPreview} onExample={() => onCreate(true)} />}
          </div>
          <div className="studio-stage-content" role="tabpanel" aria-labelledby={tabId('source')} hidden={selected !== 'source'}>
            {selected === 'source' && <FileExplorer className="min-h-0 flex-1" paths={sandboxStatus === 'running' ? paths : project.files.map(({ path }) => path)} sandboxId={sandboxStatus === 'running' ? sandboxId : undefined} savedFiles={project.files} />}
          </div>
          <div className="studio-stage-content" role="tabpanel" aria-labelledby={tabId('logs')} hidden={selected !== 'logs'} tabIndex={selected === 'logs' ? 0 : undefined}>
            {selected === 'logs' && <Logs className="min-h-0 flex-1" />}
          </div>
        </section>
      </div>
    </main>
  )
}

function getStaticPreview(files: SourceFile[]) {
  if (files.length !== 1 || files[0].path !== 'index.html') return undefined
  try { return sourceText(files[0].data) } catch { return undefined }
}
