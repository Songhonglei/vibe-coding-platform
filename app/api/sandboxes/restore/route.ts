import { Sandbox } from '@vercel/sandbox'
import { checkBotId } from 'botid/server'
import { sourceFilesSchema } from '@/lib/project-files'
import { isSameOrigin, isSandboxAccessConfigured, issueSandboxKey } from '@/lib/sandbox-access'

const PORT = 3000
const TIMEOUT = 600_000

const servePage = `
  const html = require('node:fs').readFileSync('index.html');
  require('node:http').createServer((request, response) => {
    if (request.url !== '/' && request.url !== '/index.html') {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
    response.end(html);
  }).listen(3000, '0.0.0.0');
`
const waitForPage = `
  (async () => {
    for (let attempt = 0; attempt < 15; attempt++) {
      const result = await fetch('http://127.0.0.1:3000/', {signal:AbortSignal.timeout(500)}).catch(() => null);
      if (result?.ok) return;
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    process.exitCode = 1;
  })();
`

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: '请求来源无效。' }, { status: 403 })
  if (!isSandboxAccessConfigured()) return Response.json({ error: '工作台尚未配置沙箱签名密钥。' }, { status: 503 })

  const [bot, body] = await Promise.all([checkBotId(), request.json().catch(() => null)])
  if (bot.isBot) return Response.json({ error: '访问验证失败，请刷新后重试。' }, { status: 403 })
  const source = sourceFilesSchema.safeParse(body?.files)
  if (!source.success || source.data.length !== 1 || source.data[0].path !== 'index.html') {
    return Response.json({ error: '此恢复方式适用于单文件 HTML 项目。' }, { status: 400 })
  }

  let sandbox: Sandbox | undefined
  try {
    sandbox = await Sandbox.create({ ports: [PORT], runtime: 'node22', timeout: TIMEOUT })
    await sandbox.writeFiles([{ path: 'index.html', content: Buffer.from(source.data[0].data, 'base64') }])
    await sandbox.runCommand({ cmd: 'node', args: ['-e', servePage], detached: true })
    const check = await sandbox.runCommand('node', ['-e', waitForPage])
    if (check.exitCode !== 0) throw new Error('Static preview did not start.')
    return Response.json({
      id: sandbox.sandboxId,
      key: issueSandboxKey(sandbox.sandboxId, TIMEOUT),
      url: sandbox.domain(PORT),
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    await sandbox?.stop().catch(() => undefined)
    const status = typeof error === 'object' && error && 'response' in error && error.response instanceof Response
      ? error.response.status : undefined
    console.error('Static preview restore failed', { status, kind: error instanceof Error ? error.name : undefined })
    return Response.json({ error: '无法启动云沙箱。已保存的源码仍可下载或发布。' }, { status: 502 })
  }
}
