'use client'

import { useChat } from '@ai-sdk/react'
import { ArrowUp, CornerDownLeft, Loader2, Sparkles, Square } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation'
import { Message } from '@/components/chat/message'
import { ModelSelector } from '@/components/settings/model-selector'
import { Settings } from '@/components/settings/settings'
import { useSettings } from '@/components/settings/use-settings'
import { useSharedChatContext } from '@/lib/chat-context'
import { useSandboxStore } from './state'

const examples = [
  { label: '活动报名页', prompt: '做一个周末咖啡工作坊的活动报名页。包括时间、地点、活动安排和前端报名表单。' },
  { label: '读书清单', prompt: '做一个可以添加、筛选和标记已读的读书清单，在本地保存记录。' },
  { label: '习惯打卡', prompt: '做一个可添加习惯的七天打卡工具，显示进度，在本地保存记录。' },
]

export function Chat({ saving, hasSource, onStart }: {
  saving: boolean
  hasSource: boolean
  onStart: (prompt: string) => void
}) {
  const [input, setInput] = useState('')
  const { chat } = useSharedChatContext()
  const { modelId, reasoningEffort } = useSettings()
  const { messages, sendMessage, status, stop, error, clearError } = useChat({ chat })
  const busy = saving || status === 'submitted' || status === 'streaming'

  useEffect(() => {
    useSandboxStore.getState().setChatStatus(status)
  }, [status])

  function send(text: string) {
    if (busy || !text.trim()) return
    clearError()
    onStart(text.trim())
    setInput('')
    void sendMessage({ text: text.trim() }, { body: { modelId, reasoningEffort } })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    send(input)
  }

  return (
    <section className="studio-chat" aria-label="生成对话">
      <div className="studio-panel-heading">
        <Sparkles size={16} />
        <strong>生成对话</strong>
        {busy && <span className="studio-processing"><Loader2 size={13} className="animate-spin" />{saving ? '正在保存' : '正在生成'}</span>}
      </div>
      {!messages.length ? (
        <div className="studio-chat-empty">
          <h2>{hasSource ? '接着完善这个项目' : '你想做个什么？'}</h2>
          <p>{hasSource ? '描述要改的功能或界面。生成时会从已保存的源码继续。' : '写下用途、需要的功能和使用场景。生成后可以打开预览，继续用对话修改。'}</p>
          {!hasSource && <div className="studio-examples">
            {examples.map(({ label, prompt }) => <button key={label} type="button" onClick={() => setInput(prompt)}>{label} <CornerDownLeft size={13} /></button>)}
          </div>}
        </div>
      ) : (
        <Conversation className="relative min-h-0 flex-1">
          <ConversationContent className="space-y-4 p-4">{messages.map((message) => <Message key={message.id} message={message} />)}</ConversationContent>
          <ConversationScrollButton />
        </Conversation>
      )}
      <form className="studio-composer" onSubmit={submit}>
        {error && <p className="studio-error" role="alert">生成失败。重新发送即可重试。</p>}
        <label htmlFor="studio-prompt" className="sr-only">描述你的需求</label>
        <textarea id="studio-prompt" value={input} onChange={(event) => setInput(event.target.value)}
          placeholder={hasSource ? '描述要改的地方…' : '例如，做一个支持报名的社区活动页…'}
          maxLength={12000}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              send(input)
            }
          }} />
        <div className="studio-composer-actions">
          <Settings /><ModelSelector className="studio-model-selector" />
          {busy && !saving ? <button type="button" className="studio-button ml-auto" onClick={() => void stop()}><Square size={14} /> 停止</button>
            : <button type="submit" className="studio-button studio-primary ml-auto" disabled={busy || !input.trim()}><ArrowUp size={16} /> 发送</button>}
        </div>
      </form>
    </section>
  )
}
