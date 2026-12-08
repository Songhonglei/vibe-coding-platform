'use client'

import { useId, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Code2, MessagesSquare, PanelsTopLeft, Terminal } from 'lucide-react'

export type WorkspaceTab = 'chat' | 'preview' | 'source' | 'logs'

const entries = [
  { id: 'chat', label: '对话', icon: MessagesSquare },
  { id: 'preview', label: '预览', icon: PanelsTopLeft },
  { id: 'source', label: '源码', icon: Code2 },
  { id: 'logs', label: '日志', icon: Terminal },
] as const
const compactQuery = '(max-width: 760px)'

function subscribe(listener: () => void) {
  const query = window.matchMedia(compactQuery)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

export function useWorkspaceLayout(tab: WorkspaceTab) {
  const compact = useSyncExternalStore(subscribe, () => window.matchMedia(compactQuery).matches, () => false)
  const id = useId()
  return {
    compact, selected: !compact && tab === 'chat' ? 'preview' as const : tab,
    tabId: (value: WorkspaceTab) => `${id}-${value}`,
  }
}

export function WorkspaceTabs({ selected, compact, tabId, onSelect }: {
  selected: WorkspaceTab
  compact: boolean
  tabId: (tab: WorkspaceTab) => string
  onSelect: (tab: WorkspaceTab) => void
}) {
  const visible = compact ? entries : entries.slice(1)

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % visible.length; break
      case 'ArrowLeft': next = (index - 1 + visible.length) % visible.length; break
      case 'Home': next = 0; break
      case 'End': next = visible.length - 1; break
      default: return
    }
    event.preventDefault()
    const id = visible[next].id
    onSelect(id)
    document.getElementById(tabId(id))?.focus()
  }

  return (
    <div className="studio-tabs" role="tablist" aria-label="工作区面板">
      {visible.map(({ id, label, icon: Icon }, index) => (
        <button key={id} type="button" role="tab" id={tabId(id)}
          aria-selected={selected === id} tabIndex={selected === id ? 0 : -1}
          onClick={() => onSelect(id)} onKeyDown={(event) => move(event, index)}>
          <Icon size={16} aria-hidden="true" />{label}
        </button>
      ))}
    </div>
  )
}
