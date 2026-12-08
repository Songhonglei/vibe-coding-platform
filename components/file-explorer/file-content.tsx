import { SyntaxHighlighter } from './syntax-highlighter'
import { memo } from 'react'
import useSWR from 'swr'
import { sourceText, type SourceFile } from '@/lib/project-files'
import { sandboxHeaders } from '@/lib/sandbox-client'

export const FileContent = memo(function FileContent({ sandboxId, path, saved }: {
  sandboxId?: string
  path: string
  saved?: SourceFile
}) {
  const query = new URLSearchParams({ path })
  const content = useSWR(
    sandboxId ? `/api/sandboxes/${sandboxId}/files?${query}` : null,
    async (url) => {
      const response = await fetch(url, { headers: sandboxHeaders(sandboxId!) })
      if (!response.ok) throw new Error('读取失败。')
      return response.text()
    },
    { refreshInterval: 3000, shouldRetryOnError: false },
  )

  if (content.isLoading) return <p className="p-3">正在读取源码…</p>
  if (content.data === undefined && !saved) return <p className="p-3">无法读取此文件。</p>
  try {
    const text = content.data ?? sourceText(saved!.data)
    if (text.includes('\0')) return <p className="p-3">请下载源码查看此二进制文件。</p>
    return <SyntaxHighlighter path={path} code={text} />
  } catch {
    return <p className="p-3">请下载源码查看此二进制文件。</p>
  }
})
