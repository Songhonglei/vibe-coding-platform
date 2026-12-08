'use client'

import { useChat } from '@ai-sdk/react'
import { ArrowUp, ArrowUpRight, CalendarDays, ListChecks, BookOpen, Loader2, Square } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation'
import { Message } from '@/components/chat/message'
import { ModelSelector } from '@/components/settings/model-selector'
import { Settings } from '@/components/settings/settings'
import { useSettings } from '@/components/settings/use-settings'
import { chatErrorMessage, useSharedChatContext } from '@/lib/chat-context'
import { useSandboxStore } from './state'

const examples = [
  { label: '活动报名页', icon: CalendarDays, prompt: '做一个周末咖啡工作坊的活动报名页。包括时间、地点、活动安排和前端报名表单。' },
  { label: '读书清单', icon: BookOpen, prompt: '做一个可以添加、筛选和标记已读的读书清单，在本地保存记录。' },
  { label: '习惯打卡', icon: ListChecks, prompt: '做一个可添加习惯的七天打卡工具，显示进度，在本地保存记录。' },
]

export function Chat({ projectId, saving, hasSource, restoring, onStart }: {
  projectId: string
  saving: boolean
  hasSource: boolean
  restoring: boolean
  onStart: (prompt: string) => void
}) {
  const draftKey = `vibe-prompt-${projectId}`
  const [input, setInput] = useState(() => {
    try { return sessionStorage.getItem(draftKey) ?? '' } catch { return '' }
  })
  const field = useRef<HTMLTextAreaElement>(null)
  const { chat } = useSharedChatContext()
  const { modelId, reasoningEffort } = useSettings()
  const { messages, sendMessage, status, stop, error, clearError } = useChat({ chat })
  const busy = restoring || saving || status === 'submitted' || status === 'streaming'

  useEffect(() => {
    useSandboxStore.getState().setChatStatus(status)
  }, [status])

  function updateDraft(value: string) {
    setInput(value)
    try {
      if (value) sessionStorage.setItem(draftKey, value)
      else sessionStorage.removeItem(draftKey)
    } catch {}
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = input.trim()
    if (busy || !text) return
    clearError()
    onStart(text)
    updateDraft('')
    await sendMessage({ text }, { body: { modelId, reasoningEffort } })
  }

  return (
    <section className="studio-chat" aria-labelledby="studio-chat-label">
      <header className="studio-panel-heading">
        <h2 id="studio-chat-label">创作对话</h2>
        <span className="studio-processing" role="status">
          {busy && <><Loader2 size={14} className="animate-spin" />{saving ? '正在保存' : restoring ? '正在恢复' : '正在生成'}</>}
        </span>
      </header>
      {!messages.length ? (
        <div className="studio-chat-empty">
          <h1>{hasSource ? '继续修改应用' : '你想做什么应用？'}</h1>
          <p>{hasSource ? '用对话修改已有的界面和功能。' : '描述用途、页面和交互，从一条需求开始。'}</p>
          {!hasSource && <div className="studio-examples">
            {examples.map(({ label, prompt, icon: Icon }) => (
              <button key={label} type="button" onClick={() => { updateDraft(prompt); field.current?.focus() }}>
                <Icon size={16} aria-hidden="true" />{label}<ArrowUpRight size={14} aria-hidden="true" />
              </button>
            ))}
          </div>}
        </div>
      ) : (
        <Conversation className="relative min-h-0 flex-1">
          <ConversationContent className="studio-thread">{messages.map((message) => <Message key={message.id} message={message} />)}</ConversationContent>
          <ConversationScrollButton />
        </Conversation>
      )}
      <form className="studio-composer" onSubmit={submit}>
        {error && <p className="studio-error" role="alert">{chatErrorMessage(error)}</p>}
        <label htmlFor="studio-prompt" className="sr-only">描述你的需求</label>
        <textarea ref={field} id="studio-prompt" value={input} onChange={(event) => updateDraft(event.target.value)}
          placeholder={hasSource ? '描述要改的地方…' : '例如，做一个支持报名的社区活动页…'}
          maxLength={12000}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || (!event.metaKey && !event.ctrlKey)) return
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }} />
        <div className="studio-composer-actions">
          <ModelSelector className="studio-model-selector" /><Settings />
          <kbd className="studio-shortcut" title="Ctrl 或 Command 加 Enter 发送">⌘/Ctrl ↵</kbd>
          {busy && !saving && !restoring ? <button type="button" className="studio-button studio-stop" onClick={() => void stop()}><Square size={14} />停止</button>
            : <button type="submit" className="studio-button studio-primary studio-send" aria-keyshortcuts="Meta+Enter Control+Enter" disabled={busy || !input.trim()}><ArrowUp size={16} />发送</button>}
        </div>
      </form>
    </section>
  )
}
