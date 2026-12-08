import type { ChatUIMessage } from './types'
import { MessagePart } from './message-part'
import { BotIcon, UserIcon } from 'lucide-react'
import { memo, createContext, useContext, useState } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  message: ChatUIMessage
}

interface ReasoningContextType {
  expandedReasoningIndex: number | null
  setExpandedReasoningIndex: (index: number | null) => void
}

const ReasoningContext = createContext<ReasoningContextType | null>(null)

export const useReasoningContext = () => {
  const context = useContext(ReasoningContext)
  return context
}

export const Message = memo(function Message({ message }: Props) {
  const latest = message.parts.findLastIndex((part) => part.type === 'reasoning')
  const [selection, setSelection] = useState<{ latest: number; index: number | null }>()
  const expandedReasoningIndex = selection?.latest === latest ? selection.index : latest < 0 ? null : latest

  function setExpandedReasoningIndex(index: number | null) {
    setSelection({ latest, index })
  }

  return (
    <ReasoningContext.Provider
      value={{ expandedReasoningIndex, setExpandedReasoningIndex }}
    >
      <div
        className={cn({
          'studio-message-assistant': message.role === 'assistant',
          'studio-message-user': message.role === 'user',
        })}
      >
        {/* Message Header */}
        <div className="flex items-center gap-2 text-sm font-semibold text-primary mb-1.5">
          {message.role === 'user' ? (
            <>
              <UserIcon className="ml-auto w-4" />
              <span>你</span>
            </>
          ) : (
            <>
              <BotIcon className="w-4" />
              <span>助手{message.metadata?.model ? `（${message.metadata.model}）` : ''}</span>
            </>
          )}
        </div>

        {/* Message Content */}
        <div className="space-y-1.5">
          {message.parts.map((part, index) => (
            <MessagePart key={index} part={part} partIndex={index} />
          ))}
        </div>
      </div>
    </ReasoningContext.Provider>
  )
})
