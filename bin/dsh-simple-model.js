#!/usr/bin/env node
/** Small installer CLI for dsh-simple-model; delegates to the official DSH CLI. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const PACKAGE_NAME = 'dsh-simple-model'
const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

const USAGE = [
  `dsh-simple-model ${VERSION}`,
  '',
  '用法：',
  '  npx --yes dsh-simple-model@latest install --profile <profile>',
  '  npx --yes dsh-simple-model@latest install --profile desktop',
  '  npx --yes dsh-simple-model@latest uninstall --profile <profile>',
  '  npx --yes dsh-simple-model@latest status --profile <profile>',
  '',
  '选项：',
  '  --profile <name>   目标 profile（例如 web、desktop）',
  '  --dsh-cli <path>   指定 DSH CLI 可执行文件路径',
  '  --dry-run          只打印将执行的命令，不实际调用 DSH CLI',
  '  --version, -v      打印包版本',
  '  --help, -h         显示本帮助',
].join('\n')

function fail(message) {
  process.stderr.write(`dsh-simple-model: ${message}\n`)
  process.exit(1)
}

function parseArgs(argv) {
  const args = argv.slice()
  let command = 'help'
  if (args[0] && !args[0].startsWith('-')) command = args.shift()
  const options = { profile: '', dshCli: '', dryRun: false }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--help' || arg === '-h') { command = 'help'; continue }
    if (arg === '--version' || arg === '-v') { command = 'version'; continue }
    if (arg === '--dry-run') { options.dryRun = true; continue }
    if (arg === '--profile') { options.profile = String(args[++i] ?? '').trim(); continue }
    if (arg.startsWith('--profile=')) { options.profile = arg.slice('--profile='.length).trim(); continue }
    if (arg === '--dsh-cli') { options.dshCli = String(args[++i] ?? '').trim(); continue }
    if (arg.startsWith('--dsh-cli=')) { options.dshCli = arg.slice('--dsh-cli='.length).trim(); continue }
    fail(`未知参数：${arg}`)
  }
  return { command, options }
}

function profileDir(profile) {
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim() ? process.env.DSH_HOME.trim() : path.join(os.homedir(), '.dsh')
  return path.join(home, 'profiles', profile)
}

function resolveDshCli(profile, explicit) {
  const candidates = []
  if (explicit) candidates.push(explicit)
  if (process.env.DSH_CLI) candidates.push(process.env.DSH_CLI)
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA
    if (profile === 'desktop' && local) candidates.push(path.join(local, 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd'))
    candidates.push('dsh.cmd', 'dsh')
  } else if (process.platform === 'darwin') {
    if (profile === 'desktop') candidates.push('/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh')
    candidates.push('dsh')
  } else {
    candidates.push('dsh')
  }
  for (const candidate of candidates) {
    if (!candidate) continue
    if (candidate.includes('/') || candidate.includes('\\')) {
      if (fs.existsSync(candidate)) return candidate
      continue
    }
    const pathValue = process.env.PATH ?? process.env.Path ?? ''
    const exts = process.platform === 'win32' ? ['', '.cmd', '.exe', '.bat'] : ['']
    for (const dir of pathValue.split(path.delimiter)) {
      if (!dir) continue
      for (const ext of exts) {
        const file = path.join(dir, candidate + ext)
        try { if (fs.statSync(file).isFile()) return file } catch { /* try next */ }
      }
    }
  }
  return null
}

function quoteWin(value) {
  return `"${String(value).replace(/"/g, '\\"')}"`
}

function runDsh(cliPath, args) {
  const isWindowsScript = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cliPath)
  if (isWindowsScript) {
    const line = [quoteWin(cliPath), ...args.map(quoteWin)].join(' ')
    const result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', line], { stdio: 'inherit', windowsHide: false })
    if (result.error) fail(`无法启动 DSH CLI：${result.error.message}`)
    return result.status ?? 1
  }
  const result = spawnSync(cliPath, args, { stdio: 'inherit' })
  if (result.error) fail(`无法启动 DSH CLI：${result.error.message}`)
  return result.status ?? 1
}

function readInstalled(profile) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(profileDir(profile), 'package.json'), 'utf8'))
    const deps = manifest.dependencies && typeof manifest.dependencies === 'object' ? manifest.dependencies : {}
    return deps[PACKAGE_NAME] ?? null
  } catch { return null }
}

const { command, options } = parseArgs(process.argv.slice(2))
if (command === 'help') { process.stdout.write(USAGE + '\n'); process.exit(0) }
if (command === 'version') { process.stdout.write(VERSION + '\n'); process.exit(0) }
if (!['install', 'uninstall', 'status'].includes(command)) fail(`未知命令：${command}（使用 --help 查看用法）`)
if (!options.profile) fail('缺少 --profile <name> 参数')
if (!/^[A-Za-z0-9._-]+$/.test(options.profile)) fail('profile 名称包含不支持字符')

if (command === 'status') {
  const installed = readInstalled(options.profile)
  if (installed) process.stdout.write(`${PACKAGE_NAME}: 已安装（${installed}），profile=${options.profile}\n`)
  else process.stdout.write(`${PACKAGE_NAME}: 未安装，profile=${options.profile}\n`)
  process.exit(installed ? 0 : 3)
}

const cliPath = resolveDshCli(options.profile, options.dshCli)
if (!cliPath) fail('未找到 DSH CLI。请把 dsh 加入 PATH，或使用 --dsh-cli 指定路径（Windows 桌面端默认位置：%LOCALAPPDATA%\\Programs\\DeepSeek Harness\\resources\\runtime\\cli\\bin\\dsh.cmd）。')
const action = command === 'install' ? 'add' : 'remove'
const spec = command === 'install' ? `${PACKAGE_NAME}@latest` : PACKAGE_NAME
const args = ['plugin', '--profile', options.profile, action, spec]
if (options.dryRun) {
  process.stdout.write(`DSH CLI: ${cliPath}\n`)
  process.stdout.write(`将执行: ${cliPath} ${args.join(' ')}\n`)
  process.exit(0)
}
const status = runDsh(cliPath, args)
if (status !== 0) fail(`DSH CLI 退出码 ${status}`)
process.stdout.write(command === 'install' ? `${PACKAGE_NAME} 已请求安装到 profile=${options.profile}，请按应用提示重新加载或重启。\n` : `${PACKAGE_NAME} 已请求从 profile=${options.profile} 卸载。\n`)
process.exit(0)
