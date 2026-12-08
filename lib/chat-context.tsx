'use client'

import { type ChatUIMessage } from '@/components/chat/types'
import { Chat } from '@ai-sdk/react'
import { DefaultChatTransport, type DataUIPart } from 'ai'
import { createContext, useContext, useLayoutEffect, useState, useRef, type ReactNode } from 'react'
import type { DataPart } from '@/ai/messages/data-parts'
import { useDataStateMapper, useSandboxStore } from '@/app/state'
import type { Project } from './workspace-data'
import { toast } from 'sonner'

const ChatContext = createContext<Chat<ChatUIMessage> | undefined>(undefined)

export function chatErrorMessage(error: Error) {
  let message = error.message
  try { message = JSON.parse(message).error ?? message } catch {}
  return typeof message === 'string' && message.length < 240 ? message : '生成请求失败，请重试。'
}

export function ChatProvider({ children, project, onFinish }: {
  children: ReactNode
  project: Project
  onFinish: (messages: ChatUIMessage[]) => void
}) {
  const mapDataToState = useDataStateMapper()
  const current = useRef({ project, onFinish, mapDataToState })
  useLayoutEffect(() => {
    current.current = { project, onFinish, mapDataToState }
  }, [project, onFinish, mapDataToState])
  // Chat only stores callbacks here. It invokes them when a request is sent or consumed.
  // eslint-disable-next-line react-hooks/refs
  const [chat] = useState(() => new Chat<ChatUIMessage>({
    id: project.id,
    messages: project.messages.map(({ id, role, text }) => ({
      id, role, parts: [{ type: 'text', text }],
    })),
    transport: new DefaultChatTransport<ChatUIMessage>({
      prepareSendMessagesRequest: ({ body, messages }) => {
        const { sandboxId, accessKey, status } = useSandboxStore.getState()
        const sandbox = sandboxId && accessKey && status === 'running'
          ? { id: sandboxId, key: accessKey }
          : undefined
        // Saved tool results describe a previous sandbox. Keep the conversation
        // text and provide current runtime/source information separately.
        const history = sandbox ? messages : messages.map((message) => ({
          ...message,
          parts: message.parts.filter((part) => part.type === 'text' || part.type === 'data-report-errors'),
        })).filter(({ parts }) => parts.length > 0)
        return {
          body: {
            ...body,
            messages: history.slice(-100),
            sandbox,
            restoreFiles: sandbox ? undefined : current.current.project.files,
          },
        }
      },
    }),
    onData: (data: DataUIPart<DataPart>) => current.current.mapDataToState(data),
    onFinish: ({ messages }) => current.current.onFinish(messages),
    onError: (error) => {
      const message = chatErrorMessage(error)
      toast.error(message)
      if (message.includes('工作环境访问已失效')) useSandboxStore.getState().setStatus('stopped')
    },
  }))

  return <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>
}

export function useSharedChatContext() {
  const chat = useContext(ChatContext)
  if (!chat) throw new Error('ChatProvider is required.')
  return { chat }
}
