import type { TextUIPart } from 'ai'
import { Streamdown } from 'streamdown'

export function Text({ part }: { part: TextUIPart }) {
  return (
    <div className="studio-message-text">
      <Streamdown>{part.text}</Streamdown>
    </div>
  )
}
