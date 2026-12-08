import { AutoFixErrors } from './auto-fix-errors'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { ReasoningEffort } from './reasoning-effort'
import { SlidersVerticalIcon } from 'lucide-react'

export function Settings() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button aria-label="生成设置" className="cursor-pointer" variant="outline" size="sm">
          <SlidersVerticalIcon className="w-4 h-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[min(24rem,calc(100vw-24px))]">
        <div className="p-4 space-y-6">
          <AutoFixErrors />
          <ReasoningEffort />
        </div>
      </PopoverContent>
    </Popover>
  )
}
