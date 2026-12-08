import { parseAsBoolean, parseAsStringLiteral, useQueryState } from 'nuqs'
import { DEFAULT_MODEL, DIRECT_KIMI_MODELS, SUPPORTED_MODELS } from '@/ai/constants'
import { useAvailableModels } from './use-available-models'

export function useSettings() {
  const [modelId] = useModelId()
  const [fixErrors] = useFixErrors()
  const [reasoningEffort] = useReasoningEffort()
  return { modelId, fixErrors, reasoningEffort }
}

export function useModelId() {
  const [selection, setModelId] = useQueryState('modelId', parseAsStringLiteral([...SUPPORTED_MODELS, ...DIRECT_KIMI_MODELS]))
  const { models } = useAvailableModels()
  const available = selection && (!models.length || models.some(({ id }) => id === selection))
  return [available ? selection : models[0]?.id ?? DEFAULT_MODEL, setModelId] as const
}

export function useReasoningEffort() {
  return useQueryState(
    'effort',
    parseAsStringLiteral(['medium', 'low']).withDefault('low')
  )
}

export function useFixErrors() {
  return useQueryState('fix-errors', parseAsBoolean.withDefault(true))
}
