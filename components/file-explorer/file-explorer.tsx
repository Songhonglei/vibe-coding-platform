'use client'

import {
  ChevronRightIcon,
  ChevronDownIcon,
  FolderIcon,
  FileIcon,
} from 'lucide-react'
import { FileContent } from '@/components/file-explorer/file-content'
import { Panel, PanelHeader } from '@/components/panels/panels'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import { buildFileTree, type FileNode } from './build-file-tree'
import { useState, useMemo, useEffect, useCallback, memo } from 'react'
import { cn } from '@/lib/utils'
import type { SourceFile } from '@/lib/project-files'

interface Props {
  className: string
  disabled?: boolean
  paths: string[]
  sandboxId?: string
  savedFiles?: SourceFile[]
}

export const FileExplorer = memo(function FileExplorer({
  className,
  disabled,
  paths,
  sandboxId,
  savedFiles = [],
}: Props) {
  const fileTree = useMemo(() => buildFileTree(paths), [paths])
  const [selected, setSelected] = useState<FileNode | null>(null)
  const [fs, setFs] = useState<FileNode[]>(fileTree)

  useEffect(() => {
    setFs(fileTree)
  }, [fileTree])

  const toggleFolder = useCallback((path: string) => {
    setFs((prev) => {
      const updateNode = (nodes: FileNode[]): FileNode[] =>
        nodes.map((node) => {
          if (node.path === path && node.type === 'folder') {
            return { ...node, expanded: !node.expanded }
          } else if (node.children) {
            return { ...node, children: updateNode(node.children) }
          } else {
            return node
          }
        })
      return updateNode(prev)
    })
  }, [])

  const selectFile = useCallback((node: FileNode) => {
    if (node.type === 'file') {
      setSelected(node)
    }
  }, [])

  const renderFileTree = useCallback(
    (nodes: FileNode[], depth = 0) => {
      return nodes.map((node) => (
        <FileTreeNode
          key={node.path}
          node={node}
          depth={depth}
          selected={selected}
          onToggleFolder={toggleFolder}
          onSelectFile={selectFile}
          renderFileTree={renderFileTree}
        />
      ))
    },
    [selected, toggleFolder, selectFile]
  )

  const savedFile = savedFiles.find(({ path }) => path === selected?.path.slice(1))
  const showFile = selected && !disabled && (sandboxId || savedFile)

  return (
    <Panel className={className}>
      <PanelHeader>
        <FileIcon className="w-4 mr-2" />
        <span className="font-semibold">
          项目文件
        </span>
        {selected && !disabled && (
          <span className="ml-auto min-w-0 truncate pl-3 text-muted-foreground">{selected.path}</span>
        )}
      </PanelHeader>

      <div className="flex min-h-0 flex-1 text-sm">
        <ScrollArea className="w-[35%] min-w-[96px] max-w-[235px] border-r border-primary/18 flex-shrink-0">
          <div>{renderFileTree(fs)}</div>
          {!paths.length && <p className="p-3 text-sm text-muted-foreground">暂无源码</p>}
        </ScrollArea>
        {showFile && selected ? (
          <ScrollArea className="min-w-0 flex-1">
            <FileContent
              sandboxId={sandboxId}
              saved={savedFile}
              path={selected.path.substring(1)}
            />
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        ) : <p className="p-4 text-muted-foreground">{paths.length ? '选择一份文件查看源码。' : '生成应用后可在这里查看文件。'}</p>}
      </div>
    </Panel>
  )
})

// Memoized file tree node component
const FileTreeNode = memo(function FileTreeNode({
  node,
  depth,
  selected,
  onToggleFolder,
  onSelectFile,
  renderFileTree,
}: {
  node: FileNode
  depth: number
  selected: FileNode | null
  onToggleFolder: (path: string) => void
  onSelectFile: (node: FileNode) => void
  renderFileTree: (nodes: FileNode[], depth: number) => React.ReactNode
}) {
  const handleClick = useCallback(() => {
    if (node.type === 'folder') {
      onToggleFolder(node.path)
    } else {
      onSelectFile(node)
    }
  }, [node, onToggleFolder, onSelectFile])

  return (
    <div>
      <button type="button"
        aria-expanded={node.type === 'folder' ? node.expanded : undefined}
        aria-pressed={node.type === 'file' ? selected?.path === node.path : undefined}
        className={cn(
          'flex min-h-8 w-full items-center px-1 hover:bg-accent cursor-pointer',
          { 'bg-accent text-primary': selected?.path === node.path }
        )}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={handleClick}
      >
        {node.type === 'folder' ? (
          <>
            {node.expanded ? (
              <ChevronDownIcon className="w-4 mr-1" />
            ) : (
              <ChevronRightIcon className="w-4 mr-1" />
            )}
            <FolderIcon className="w-4 mr-2" />
          </>
        ) : (
          <>
            <div className="w-4 mr-1" />
            <FileIcon className="w-4 mr-2 " />
          </>
        )}
        <span className="truncate">{node.name}</span>
      </button>

      {node.type === 'folder' && node.expanded && node.children && (
        <div>{renderFileTree(node.children, depth + 1)}</div>
      )}
    </div>
  )
})
