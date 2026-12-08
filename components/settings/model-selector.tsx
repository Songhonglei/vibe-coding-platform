'use client'

import { Loader2Icon } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectGroup,
  SelectLabel,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useMemo } from 'react'
import { useAvailableModels } from './use-available-models'
import { useModelId } from './use-settings'

export function ModelSelector({ className }: { className?: string }) {
  const [modelId, setModelId] = useModelId()
  const { models: available, isLoading, error } = useAvailableModels()
  const models = useMemo(
    () => available ? [...available].sort((a, b) => a.label.localeCompare(b.label)) : [],
    [available]
  )

  return (
    <Select
      value={modelId}
      onValueChange={setModelId}
      disabled={isLoading || !!error || !models?.length}
    >
      <SelectTrigger aria-label="生成模型" className={cn('bg-background', className)}>
        {isLoading ? (
          <div className="flex items-center gap-2">
            <Loader2Icon className="h-4 w-4 animate-spin" />
          </div>
        ) : error ? (
          <span className="text-red-500">加载失败</span>
        ) : !models?.length ? (
          <span>暂无模型</span>
        ) : (
          <SelectValue placeholder="选择模型" />
        )}
      </SelectTrigger>

      <SelectContent>
        <SelectGroup>
          <SelectLabel>生成模型</SelectLabel>
          {models.map((model) => (
            <SelectItem key={model.id} value={model.id}>
              {model.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
