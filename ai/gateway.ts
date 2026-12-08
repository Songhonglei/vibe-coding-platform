import { createGatewayProvider } from '@ai-sdk/gateway'
import { createMoonshotAI } from '@ai-sdk/moonshotai'
import { DEFAULT_MODEL, Models, SUPPORTED_MODELS } from './constants'
import type { JSONValue } from 'ai'
import { createOpenAI, type OpenAIResponsesProviderOptions } from '@ai-sdk/openai'
import type { LanguageModelV3 } from '@ai-sdk/provider'

const gateway = createGatewayProvider({
  baseURL: process.env.AI_GATEWAY_BASE_URL,
})

export function availableModelIds() {
  if (!process.env.MOONSHOT_API_KEY?.trim()) return SUPPORTED_MODELS
  const kimiModel = process.env.MOONSHOT_PRODUCT === 'code' ? Models.KimiCode : Models.KimiK26
  return [kimiModel, ...SUPPORTED_MODELS]
}

export function defaultModelId() {
  return availableModelIds()[0] ?? DEFAULT_MODEL
}

export interface ModelOptions {
  model: LanguageModelV3
  providerOptions?: Record<string, Record<string, JSONValue>>
  headers?: Record<string, string>
}

export function getModelOptions(
  modelId: string,
  options?: { reasoningEffort?: 'low' | 'medium' | 'high' }
): ModelOptions {
  if (modelId === Models.KimiCode) {
    const kimiCode = createOpenAI({
      apiKey: process.env.MOONSHOT_API_KEY?.trim(),
      baseURL: process.env.MOONSHOT_REGION === 'international'
        ? 'https://api.kimi.ai/coding/v1'
        : 'https://api.kimi.com/coding/v1',
      headers: { 'User-Agent': 'vibe-coding-platform' },
    })
    return {
      model: kimiCode.responses('kimi-for-coding'),
      providerOptions: {
        openai: {
          forceReasoning: true,
          reasoningEffort: options?.reasoningEffort === 'high' ? 'high' : 'low',
          store: false,
        } satisfies OpenAIResponsesProviderOptions,
      },
    }
  }

  if (modelId === Models.KimiK26) {
    const baseURL = process.env.MOONSHOT_REGION === 'international'
      ? 'https://api.moonshot.ai/v1'
      : 'https://api.moonshot.cn/v1'
    const moonshot = createMoonshotAI({ apiKey: process.env.MOONSHOT_API_KEY?.trim(), baseURL })
    return {
      model: moonshot('kimi-k2.6'),
      providerOptions: { moonshotai: { thinking: { type: 'disabled' } } },
    }
  }

  if (modelId === Models.OpenAIGPT53Codex) {
    return {
      model: gateway(modelId),
      providerOptions: {
        openai: {
          include: ['reasoning.encrypted_content'],
          reasoningEffort: options?.reasoningEffort ?? 'low',
          reasoningSummary: 'auto',
          serviceTier: 'priority',
        } satisfies OpenAIResponsesProviderOptions,
      },
    }
  }

  if (
    modelId === Models.AnthropicClaudeSonnet46 ||
    modelId === Models.AnthropicClaudeOpus46
  ) {
    return {
      model: gateway(modelId),
      headers: { 'anthropic-beta': 'fine-grained-tool-streaming-2025-05-14' },
      providerOptions: {
        anthropic: {
          cacheControl: { type: 'ephemeral' },
        },
      },
    }
  }

  return {
    model: gateway(modelId),
  }
}
