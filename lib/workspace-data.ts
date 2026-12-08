import type { SourceFile } from './project-files'

export type WorkspaceMessage = { id: string; role: 'user' | 'assistant'; text: string }

export type Deployment = {
  id: string
  state: string
  url?: string
  dashboard?: string
  target: 'preview' | 'production'
  error?: string
}

export type Project = {
  id: string
  name: string
  updatedAt: number
  messages: WorkspaceMessage[]
  files: SourceFile[]
  snapshotAt?: number
  sourceDirty?: boolean
  deployment?: Deployment
}

export type ProjectChanges = Partial<Omit<Project, 'id' | 'updatedAt'>>

function openProjects(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('vibe-coding-workspace', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects', { keyPath: 'id' })
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

export async function readProjects(): Promise<Project[]> {
  const db = await openProjects()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('projects').objectStore('projects').getAll()
      request.onsuccess = () => resolve((request.result as Project[]).sort((a, b) => b.updatedAt - a.updatedAt))
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export async function saveProject(project: Project, changes: ProjectChanges = {}): Promise<Project> {
  const db = await openProjects()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('projects', 'readwrite')
      const store = transaction.objectStore('projects')
      const request = store.get(project.id)
      let saved: Project
      request.onsuccess = () => {
        saved = { ...(request.result ?? project), ...changes, updatedAt: Date.now() }
        store.put(saved)
      }
      transaction.oncomplete = () => resolve(saved)
      transaction.onabort = () => reject(transaction.error)
      transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export const STARTER_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>周末书交换</title><style>
*{box-sizing:border-box}body{margin:0;background:#faf4e8;color:#352718;font-family:system-ui,sans-serif}
main{max-width:42rem;margin:auto;padding:clamp(24px,9vw,100px) 24px}p{line-height:1.7}
h1{font:700 clamp(42px,10vw,96px)/1 Georgia,serif;margin:15px 0}a{color:#352718}
dl{margin:36px 0 29px;border-top:1px solid #d6c8b0}dl div{border-bottom:1px solid #d6c8b0;display:grid;grid-template-columns:5rem 1fr;padding:12px 0}dd{margin:0}
</style></head><body><main>
<p>旧书新朋友</p><h1>周末书交换</h1>
<p>带一本读过的书，交换一段还没读过的故事。欢迎为你带来的书留张便签。</p>
<dl><div><dt>时间</dt><dd>周六 14:00–17:00</dd></div><div><dt>地点</dt><dd>社区图书角</dd></div><div><dt>带上</dt><dd>一本想分享的书</dd></div></dl>
<a href="mailto:books@example.com">联系活动组织者</a>
</main></body></html>`

export function newProject(example = false): Project {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    name: example ? '周末书交换' : '未命名项目',
    updatedAt: now,
    messages: [],
    files: example
      ? [{ path: 'index.html', data: btoa(Array.from(new TextEncoder().encode(STARTER_HTML), (byte) => String.fromCharCode(byte)).join('')) }]
      : [],
    snapshotAt: example ? now : undefined,
  }
}
