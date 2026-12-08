import { createGatewayProvider } from '@ai-sdk/gateway'
import { createMoonshotAI } from '@ai-sdk/moonshotai'
import { DEFAULT_MODEL, Models, SUPPORTED_MODELS } from './constants'
import type { JSONValue } from 'ai'
import type { OpenAIResponsesProviderOptions } from '@ai-sdk/openai'
import type { LanguageModelV3 } from '@ai-sdk/provider'

const gateway = createGatewayProvider({
  baseURL: process.env.AI_GATEWAY_BASE_URL,
})

export function availableModelIds() {
  return process.env.MOONSHOT_API_KEY?.trim()
    ? [Models.KimiK26, ...SUPPORTED_MODELS]
    : SUPPORTED_MODELS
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
