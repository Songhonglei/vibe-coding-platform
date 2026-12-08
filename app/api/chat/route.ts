import { type ChatUIMessage } from '@/components/chat/types'
import {
  convertToModelMessages,
  RetryError,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
} from 'ai'
import { isKimiModel, MODEL_NAMES, Models } from '@/ai/constants'
import { NextResponse } from 'next/server'
import { availableModelIds, defaultModelId, getModelOptions } from '@/ai/gateway'
import { checkBotId } from 'botid/server'
import { tools } from '@/ai/tools'
import prompt from './prompt.md'
import { z } from 'zod'
import { GatewayError } from '@ai-sdk/gateway'
import { APICallError } from '@ai-sdk/provider'
import { canAccessSandbox, isSandboxAccessConfigured } from '@/lib/sandbox-access'
import { sourceFilesSchema } from '@/lib/project-files'

export const maxDuration = 180

const workspaceSchema = z.object({
  sandbox: z.object({ id: z.string().max(120), key: z.string().max(96) }).optional(),
  restoreFiles: sourceFilesSchema.optional(),
})

interface BodyData {
  messages: ChatUIMessage[]
  modelId?: string
  reasoningEffort?: 'low' | 'medium'
}

function connectionFailure(error: unknown) {
  if (!(error instanceof Error)) return undefined
  if (/fetch failed|network error/i.test(error.message)) return 'network'
  if (/ByteString|invalid header|invalid character/i.test(error.message)) return 'header'
  return undefined
}

function publicChatError(error: unknown, modelId: string) {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  const message = cause instanceof Error ? cause.message : ''
  const status = GatewayError.isInstance(cause) || APICallError.isInstance(cause)
    ? cause.statusCode : undefined
  if (isKimiModel(modelId) && (status === 401 || status === 403)) {
    return modelId === Models.KimiCode
      ? 'Kimi Code API 授权失败。请检查会员权益、密钥和账户区域。'
      : 'Kimi API 授权失败。请检查开放平台密钥和账户区域。'
  }
  if (isKimiModel(modelId) && connectionFailure(cause) === 'header') {
    return 'Kimi 密钥格式无效。请在 Vercel 中检查密钥是否包含多余字符。'
  }
  if (isKimiModel(modelId) && connectionFailure(cause) === 'network') {
    return '服务器暂时无法连接 Kimi 接口，请稍后重试。'
  }
  if (isKimiModel(modelId) && status === 402) {
    return 'Kimi API 额度不足，请检查账户权益或余额。'
  }
  if (status === 402 || /customer_verification_required|add a credit card|insufficient (funds|credits)/i.test(message)) {
    return 'AI Gateway 需要完成账户验证或补充额度。请联系工作台管理员。'
  }
  if (status === 401 || status === 403) return 'AI Gateway 授权失败。请联系工作台管理员。'
  if (status === 429) return '模型当前请求过多，请稍后重试。'
  if (status === 404) return '当前模型不可用，请切换模型后重试。'
  return '生成失败，请稍后重试。'
}

export async function POST(req: Request) {
  if (!isSandboxAccessConfigured()) {
    return NextResponse.json({ error: '工作台尚未配置沙箱签名密钥。' }, { status: 503 })
  }
  const [checkResult, raw] = await Promise.all([checkBotId(), req.json().catch(() => null)])
  const parsed = workspaceSchema.safeParse(raw)
  if (!parsed.success || !Array.isArray(raw?.messages) || raw.messages.length > 150) {
    return NextResponse.json({ error: '项目请求格式无效。' }, { status: 400 })
  }
  const { messages, modelId = defaultModelId(), reasoningEffort } = raw as BodyData
  const { sandbox, restoreFiles = [] } = parsed.data
  if (sandbox && !canAccessSandbox(sandbox.id, sandbox.key)) {
    return NextResponse.json({ error: '工作环境访问已失效，请恢复项目后重试。' }, { status: 403 })
  }
  const sandboxInstruction = sandbox
    ? `Current project sandbox: ${sandbox.id}. Always use this sandbox ID for this request.`
    : restoreFiles.length
      ? 'No active sandbox. Call createSandbox first. It will restore the saved source; inspect those files, then address the latest request or start the existing app. Ignore any old sandbox IDs in history.'
      : 'No active sandbox. Create one when ready to implement. Ignore any old sandbox IDs in history.'

  if (checkResult.isBot) {
    return NextResponse.json({ error: `Bot detected` }, { status: 403 })
  }

  if (!availableModelIds().includes(modelId)) {
    return NextResponse.json(
      { error: `Model ${modelId} not found.` },
      { status: 400 }
    )
  }

  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      originalMessages: messages,
      execute: async ({ writer }) => {
        const result = streamText({
          ...getModelOptions(modelId, { reasoningEffort }),
          system: `${prompt}\n\n${sandboxInstruction}`,
          messages: await convertToModelMessages(
            messages.map((message) => {
              message.parts = message.parts.map((part) => {
                if (part.type === 'data-report-errors') {
                  return {
                    type: 'text',
                    text:
                      `There are errors in the generated code. This is the summary of the errors we have:\n` +
                      `\`\`\`${part.data.summary}\`\`\`\n` +
                      (part.data.paths?.length
                        ? `The following files may contain errors:\n` +
                          `\`\`\`${part.data.paths?.join('\n')}\`\`\`\n`
                        : '') +
                      `Fix the errors reported.`,
                  }
                }
                return part
              })
              return message
            })
          ),
          abortSignal: req.signal,
          stopWhen: stepCountIs(20),
          tools: tools({ modelId, writer, sandboxId: sandbox?.id, restoreFiles: sandbox ? [] : restoreFiles }),
          onError: ({ error }) => {
            const cause = RetryError.isInstance(error) ? error.lastError : error
            const root = cause instanceof Error ? cause.cause : undefined
            const code = root instanceof Error && 'code' in root && typeof root.code === 'string'
              && /^[A-Z0-9_]{2,60}$/.test(root.code) ? root.code : undefined
            console.error('Model request failed', {
              modelId,
              kind: cause instanceof Error ? cause.name : undefined,
              status: GatewayError.isInstance(cause) || APICallError.isInstance(cause) ? cause.statusCode : undefined,
              connection: connectionFailure(cause),
              code,
              frames: cause instanceof TypeError ? cause.stack?.split('\n').slice(1, 5) : undefined,
            })
          },
        })
        result.consumeStream()
        writer.merge(
          result.toUIMessageStream({
            onError: (error) => publicChatError(error, modelId),
            sendReasoning: true,
            sendStart: false,
            messageMetadata: () => ({
              model: MODEL_NAMES[modelId] ?? modelId,
            }),
          })
        )
      },
    }),
  });
}
