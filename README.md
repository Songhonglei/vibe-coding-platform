# Vibe 工作台

在浏览器里描述想做的应用，查看生成结果，再用对话修改。工作台源自 Vercel 的 [Vibe Coding Platform 示例](https://vercel.com/templates/next.js/vibe-coding-platform)。

## 使用流程

1. 打开工作台直接发送需求，或在预览区打开内置静态示例。
2. 在预览、源码和日志之间切换，也可在预览工具栏检查桌面和手机宽度。每轮生成结束后，工作台自动保存对话和源码。
3. 刷新页面后可从「我的项目」重新打开。通过「恢复预览」可以启动新的临时沙箱。单文件 HTML 应用可以直接启动，其余项目由模型根据源码确定启动方式。
4. 下载 ZIP，把源码带到支持相应框架的主机。也可以在「发布」中用自己的 Vercel 访问令牌创建部署。Vercel 集成支持静态 HTML、Next.js 和 Vite。预览部署是默认选项，需要选择已有就绪生产部署的 Vercel 项目。

项目保存在当前浏览器的 IndexedDB 中。清除站点数据、切换浏览器或换设备时，需要提前下载 ZIP。源码快照最多包含 300 个文件、2 MiB 原始内容。它会保留二进制资源并跳过符号链接、依赖目录、构建产物、私钥文件以及常见的环境变量文件。数据库数据、运行中进程和沙箱之外的文件需要单独保存。Vercel 令牌只在发布窗口中使用，关闭窗口时清除。

## 本地运行

使用 Node.js 22.13+（22.x）与项目指定的 pnpm 版本。

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

打开本地服务给出的地址。示例、源码浏览和 ZIP 下载无需云凭据。要启用真实生成，将 `.env.example` 复制为 `.env.local`，并配置以下项目。

- `AI_GATEWAY_API_KEY`。Vercel AI Gateway 的访问凭据。也可以配置 `MOONSHOT_API_KEY` 直连 Kimi。开放平台密钥默认使用 Kimi K2.6，Kimi Code 编程会员密钥需要设置 `MOONSHOT_PRODUCT=code`。直连默认使用中国站，国际站密钥还需要设置 `MOONSHOT_REGION=international`。工作台在检测到密钥后默认选用配置的 Kimi 模型。
- `SANDBOX_SIGNING_SECRET`。仅供服务端使用，至少 32 字符。可用 `openssl rand -hex 32` 生成，给同一部署的各实例配置相同的值。
- Vercel Sandbox 的认证。将本地工作台链接到你自己的 Vercel 项目，并运行 `vercel env pull`。使用 [Vercel Sandbox 认证文档](https://vercel.com/docs/sandbox/concepts/authentication) 中的方式配置 `VERCEL_OIDC_TOKEN`。拉取后请在 `.env.local` 补齐上述应用配置。

```sh
pnpm lint
pnpm type-check
pnpm test
pnpm build
```

## 部署工作台

从本仓库在 Vercel 创建项目，配置 AI Gateway、Sandbox 和服务端签名密钥，再部署。工作台的配置与用户生成的应用各自独立。生成的应用需要环境变量时，在目标部署项目设置中配置。

当前项目库仅支持当前浏览器。向陌生用户开放生成额度前，应在托管层设置调用限额。
