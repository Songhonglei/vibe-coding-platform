'use client'

import { Braces, ExternalLink, Monitor, Play, RotateCw, Smartphone } from 'lucide-react'
import { useState } from 'react'

export function PreviewPane({ live, saved, hasFiles, busy, onRestore, onExample }: {
  live?: string
  saved?: string
  hasFiles: boolean
  busy: boolean
  onRestore: () => void
  onExample: () => void
}) {
  const [device, setDevice] = useState<'wide' | 'phone'>('wide')
  const [revision, setRevision] = useState(0)
  const hasFrame = Boolean(live || saved)
  let location = saved ? 'index.html' : '等待生成'
  if (live) {
    try { location = new URL(live).hostname } catch {}
  }

  return (
    <div className="studio-preview">
      <div className="studio-preview-toolbar">
        <span className="studio-preview-address" title={location}><Braces size={15} aria-hidden="true" />{location}</span>
        {hasFrame && (
          <div className="studio-device" role="group" aria-label="应用预览宽度">
            <button type="button" aria-label="桌面预览" title="桌面预览" aria-pressed={device === 'wide'} onClick={() => setDevice('wide')}><Monitor size={16} /></button>
            <button type="button" aria-label="手机预览" title="手机预览" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}><Smartphone size={15} /></button>
          </div>
        )}
        <div className="studio-preview-actions">
          {live && <>
            <button type="button" className="studio-icon-button" aria-label="刷新预览" title="刷新预览" onClick={() => setRevision((value) => value + 1)}><RotateCw size={16} /></button>
            <a className="studio-icon-button" href={live} target="_blank" rel="noreferrer" aria-label="在新窗口打开预览" title="在新窗口打开预览"><ExternalLink size={16} /></a>
          </>}
          {!live && saved && <button type="button" className="studio-button studio-quiet" disabled={busy} onClick={onRestore}><Play size={15} />运行</button>}
        </div>
      </div>
      <div className="studio-preview-canvas" data-device={device}>
        {live ? <iframe key={revision} src={live} title="应用预览" sandbox="allow-scripts allow-forms allow-same-origin allow-popups" referrerPolicy="no-referrer" />
          : saved ? <iframe srcDoc={saved} title="已保存的静态预览" sandbox="" referrerPolicy="no-referrer" />
            : <div className="studio-preview-empty">
              <div className="studio-wireframe" aria-hidden="true">
                <div><i /><i /><i /></div><span /><span /><span /><b />
              </div>
              <h2>{hasFiles ? '恢复应用预览' : '预览会显示在这里'}</h2>
              <p>{hasFiles ? '用保存的源码启动一个新的临时沙箱。' : '发送需求后，生成的应用会在此打开。'}</p>
              <button type="button" className="studio-button" disabled={busy} onClick={hasFiles ? onRestore : onExample}>
                <Play size={15} />{hasFiles ? '恢复预览' : '打开示例'}
              </button>
            </div>}
      </div>
    </div>
  )
}
