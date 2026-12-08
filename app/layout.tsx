import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { Toaster } from '@/components/ui/sonner'
import { Suspense, type ReactNode } from 'react'
import type { Metadata } from 'next'
import './globals.css'
import './studio.css'

export const metadata: Metadata = {
  title: 'Vibe 工作台',
  description: '用对话生成应用，预览、保存和发布。',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="dark antialiased">
        <Suspense fallback={null}><NuqsAdapter>{children}</NuqsAdapter></Suspense>
        <Toaster />
      </body>
    </html>
  )
}
