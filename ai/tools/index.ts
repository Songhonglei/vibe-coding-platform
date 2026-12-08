import type { InferUITools, UIMessage, UIMessageStreamWriter } from 'ai'
import { Sandbox } from '@vercel/sandbox'
import type { SourceFile } from '@/lib/project-files'
import type { DataPart } from '../messages/data-parts'
import { createSandbox } from './create-sandbox'
import { generateFiles } from './generate-files'
import { getSandboxURL } from './get-sandbox-url'
import { runCommand } from './run-command'

interface Params {
  modelId: string
  writer: UIMessageStreamWriter<UIMessage<never, DataPart>>
  sandboxId?: string
  restoreFiles: SourceFile[]
}

export function tools({ modelId, writer, sandboxId, restoreFiles }: Params) {
  let activeId = sandboxId
  let creation: Promise<Sandbox> | undefined
  const getSandbox = async (requestedId: string) => {
    if (requestedId !== activeId) throw new Error('Use the sandbox assigned to this project.')
    return Sandbox.get({ sandboxId: requestedId })
  }
  const createWithOptions = (timeout: number, ports?: number[]) => {
    if (creation) throw new Error('This request already created a sandbox. Reuse it.')
    if (activeId) throw new Error('This project already has a sandbox. Reuse it.')
    creation = (async () => {
      const sandbox = await Sandbox.create({ timeout, ports: ports?.length ? ports : [3000, 5173] })
      try {
        if (restoreFiles.length) {
          await sandbox.writeFiles(restoreFiles.map(({ path, data }) => ({
            path,
            content: Buffer.from(data, 'base64'),
          })))
        }
        activeId = sandbox.sandboxId
        return sandbox
      } catch (error) {
        await sandbox.stop().catch(() => null)
        throw error
      }
    })()
    return creation.catch((error) => {
      creation = undefined
      throw error
    })
  }
  return {
    createSandbox: createSandbox({ writer, restoreFiles, createWithOptions }),
    generateFiles: generateFiles({ writer, modelId, getSandbox }),
    getSandboxURL: getSandboxURL({ writer, getSandbox }),
    runCommand: runCommand({ writer, getSandbox }),
  }
}

export type ToolSet = InferUITools<ReturnType<typeof tools>>
