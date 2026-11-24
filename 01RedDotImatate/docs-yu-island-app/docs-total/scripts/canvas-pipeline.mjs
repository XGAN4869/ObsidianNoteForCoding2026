#!/usr/bin/env node
/* eslint-disable no-console -- 脚本的产出就是给人看的日志 */
/* global process -- Node 运行时全局；本文件不在 eslint 的 scripts/ Node 环境块里 */
/**
 * 三段式 skill 流水线：职责分析 → JSON Canvas → 规范校验 → SVG。
 *
 *   stage analysis  vue-components-communication  产出 <name>.md
 *   stage canvas    frontend-canvas-analyzer      产出 <name>.canvas
 *   stage json      json-canvas                   校验/修正同一个 .canvas
 *   stage render    本地渲染（无 LLM）             产出 <name>.svg
 *
 * 为什么 prompt 先落盘再让 CLI 去读：三份 SKILL.md 加起来约 55KB，超过 Windows argv 上限，
 * 也扛不住 cmd.exe 的引号规则与中文编码。每次只把「prompt 文件路径」这个 ASCII 短句传给 agent，
 * 长文本和中文都留在 UTF-8 文件里；agent 自己用文件工具读。
 *
 * 为什么 SVG 在本地渲染：json-canvas skill 只负责产出 .canvas，SVG 需要确定性实现，
 * 交给模型每次画都不一样。渲染器见 scripts/lib/canvas-svg.mjs。
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { clearTimeout, setTimeout } from 'node:timers'
import { fileURLToPath } from 'node:url'
import { loadCanvas, renderCanvasSvg, validateCanvas } from './lib/canvas-svg.mjs'

/** 从脚本所在目录向上找带 package.json 的目录：脚本放 docs/scripts 还是 scripts 都能定位仓库根。 */
function findProjectRoot(start) {
  let current = start
  for (let depth = 0; depth < 6; depth += 1) {
    if (fs.existsSync(path.join(current, 'package.json'))) return current
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  return process.cwd()
}

const projectRoot = findProjectRoot(path.dirname(fileURLToPath(import.meta.url)))
const STAGE_ORDER = ['analysis', 'canvas', 'json', 'render']
const AGENT_ORDER = ['gemini', 'codex', 'claude']
/** 技能目录可能出现在这些工具目录下；按顺序探测，第一个凑齐三个 skill 的胜出。 */
const SKILLS_BASES = ['.gemini', '.codex', '.claude', '.cursor', '.agents']
const SKILL_ROLES = {
  analysis: { option: 'skill-analysis', defaultName: 'vue-components-communication', label: '职责与通信分析' },
  canvas: { option: 'skill-canvas', defaultName: 'frontend-canvas-analyzer', label: 'JSON Canvas 生成' },
  json: { option: 'skill-json', defaultName: 'json-canvas', label: 'Canvas 规范校验' }
}
const VALUED_OPTIONS = new Set([
  'skills-root',
  'target',
  'out',
  'name',
  'agent',
  'model',
  'stage',
  'canvas',
  'timeout',
  'cwd',
  'skill-analysis',
  'skill-canvas',
  'skill-json'
])

function printHelp() {
  console.log(`三段式 skill 流水线：分析 → JSON Canvas → 规范校验 → SVG

用法:
  node docs/scripts/canvas-pipeline.mjs [选项]

选项:
  --skills-root <dir>   skills 根目录（其下应有三个 skill 子目录）。
                        默认顺序：$CANVAS_SKILLS_ROOT → <repo>/.gemini/skills →
                        .codex/skills → .claude/skills → .cursor/skills → .agents/skills
  --target <path>       分析目标，默认 src/pages/index
  --out <dir>           产物目录，默认 <target>/docs（不存在时用 <target>）
  --name <basename>     产物基名，默认 组件职责与通信分析
  --agent <name>        gemini | codex | claude | none；默认按 skills 根目录推断
  --model <name>        透传给对应 CLI
  --stage <list>        ${STAGE_ORDER.join(',')} 的任意组合，默认全部
  --canvas <file>       仅 render 时的输入，默认 <out>/<name>.canvas
  --timeout <sec>       单阶段超时，默认 1200
  --cwd <dir>           工作目录，默认仓库根
  --dry-run             只写 prompt 文件并打印命令，不执行
  --render-only         等价于 --stage render
  --help

可覆盖单个 skill 目录名:
  --skill-analysis <name>  --skill-canvas <name>  --skill-json <name>

示例:
  # 默认：分析首页并出图（.gemini/skills）
  node docs/scripts/canvas-pipeline.mjs

  # 换一套 skills 目录、换 agent
  node docs/scripts/canvas-pipeline.mjs --skills-root .codex/skills --agent codex

  # 已有 canvas，只重新渲染 SVG
  node docs/scripts/canvas-pipeline.mjs --render-only --canvas src/pages/index/docs/x.canvas

  # 只看会执行什么命令
  node docs/scripts/canvas-pipeline.mjs --dry-run
`)
}

function parseArgs(argv) {
  const flags = new Set()
  const values = {}
  const positionals = []
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (!arg.startsWith('--')) {
      positionals.push(arg)
      continue
    }
    const [key, inline] = arg.slice(2).split('=')
    if (!VALUED_OPTIONS.has(key)) {
      flags.add(key)
      continue
    }
    const value = inline ?? argv[index + 1]
    if (value === undefined || value.startsWith('--')) throw new Error(`--${key} 需要一个值`)
    values[key] = value
    if (inline === undefined) index += 1
  }
  return { flags, values, positionals }
}

function commandExists(command) {
  const probe = process.platform === 'win32' ? `where ${command}` : `command -v ${command}`
  try {
    return spawnSync(probe, { shell: true, stdio: 'ignore' }).status === 0
  } catch {
    return false
  }
}

function readSkill(candidate, name) {
  const dir = path.join(candidate, name)
  const file = path.join(dir, 'SKILL.md')
  return fs.existsSync(file) ? { dir, file } : null
}

function skillsError(lines) {
  const error = new Error(lines.join('\n'))
  error.code = 'SKILLS_NOT_FOUND'
  return error
}

/**
 * 解析 skills 根目录。
 * 显式给了 --skills-root 或 CANVAS_SKILLS_ROOT 时只认那一个目录：静默回退到别的目录
 * 会让人以为自己在用 .codex 的 skill，实际跑的是 .gemini 的。
 */
function resolveSkillsRoot({ explicit, root, names }) {
  const explicitValue = explicit ?? process.env.CANVAS_SKILLS_ROOT
  const missingIn = candidate => Object.entries(names).filter(([, name]) => !readSkill(candidate, name))

  if (explicitValue) {
    const strict = path.resolve(root, explicitValue)
    if (!fs.existsSync(strict)) throw skillsError([`指定的 skills 目录不存在：${strict}`])
    const missing = missingIn(strict)
    if (missing.length) {
      throw skillsError([
        `指定的 skills 目录缺 skill：${strict}`,
        ...missing.map(([role, name]) => `  ${role}: 缺 ${name}`),
        '用 --skill-* 覆盖目录名，或换一个 --skills-root。'
      ])
    }
    return { dir: strict, missing: [] }
  }

  const bases = []
  for (const base of SKILLS_BASES) bases.push(path.join(root, base, 'skills'))
  for (const base of SKILLS_BASES) bases.push(path.join(root, base))
  bases.push(path.join(root, 'skills'))

  const partial = []
  for (const base of [...new Set(bases)]) {
    if (!fs.existsSync(base)) continue
    const missing = missingIn(base)
    if (!missing.length) return { dir: base, missing: [] }
    partial.push({ dir: base, missing: missing.map(([, name]) => name) })
  }

  throw skillsError([
    `没有找到同时包含 ${Object.values(names).join(' / ')} 的 skills 目录。`,
    `已探测：${[...new Set(bases)].join('\n         ')}`,
    ...(partial.length
      ? ['最接近的目录：', ...partial.map(item => `  ${item.dir} 缺 ${item.missing.join(', ')}`)]
      : []),
    '用 --skills-root 指定，或用 --skill-* 覆盖目录名。'
  ])
}

function inferAgent(skillsDir) {
  const segments = skillsDir.split(/[\\/]/)
  if (segments.includes('.codex')) return 'codex'
  if (segments.includes('.gemini')) return 'gemini'
  if (segments.includes('.claude')) return 'claude'
  return AGENT_ORDER.find(agent => commandExists(agent)) ?? 'none'
}

function resolveStages(input) {
  if (!input) return STAGE_ORDER
  const names = input
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
  const unknown = names.filter(name => !STAGE_ORDER.includes(name) && name !== 'all')
  if (unknown.length) throw new Error(`未知阶段：${unknown.join(', ')}（可选 ${STAGE_ORDER.join(', ')}）`)
  if (names.includes('all')) return STAGE_ORDER
  return STAGE_ORDER.filter(stage => names.includes(stage))
}

function posix(target) {
  return String(target).replace(/\\/g, '/')
}

/** cmd.exe 与 sh 对空格、括号、& 的处理不同，统一用双引号包住；参数里不允许出现双引号。 */
function quoteArg(value) {
  const text = String(value)
  if (text === '') return '""'
  if (!/[\s"'&|<>^()]/.test(text)) return text
  if (text.includes('"')) throw new Error(`参数中不能包含双引号：${text}`)
  return `"${text}"`
}

/**
 * prompt 写两处：
 * - `<out>/.prompts` 留给人看、留作记录；
 * - `<repo>/.canvas-prompts/<stamp>` 交给 CLI 读。
 * 不直接把 docs/ 下那份交给 CLI：agent 的文件工具会跳过 gitignored 路径，
 * 而 docs/ 正好被 .gitignore 忽略（实测 gemini 会报 "ignored by configured ignore patterns"）。
 */
function writePrompt({ out, promptsDir, stagingDir, stage, content }) {
  fs.mkdirSync(promptsDir, { recursive: true })
  fs.mkdirSync(stagingDir, { recursive: true })
  const visible = path.join(promptsDir, `${stage}.md`)
  fs.writeFileSync(visible, content, 'utf8')
  const staged = path.join(stagingDir, `${stage}.md`)
  fs.writeFileSync(staged, content, 'utf8')
  console.log(`   prompt → ${path.relative(out, visible)}`)
  return staged
}

/** CLI 参数保持 ASCII 最稳：仓库路径含中文时换到系统临时目录再读。 */
function agentReadablePath(staged) {
  const file = posix(staged)
  if (/^[\x20-\x7e]+$/.test(file)) return file
  const fallbackDir = path.join(os.tmpdir(), 'canvas-pipeline-prompts')
  fs.mkdirSync(fallbackDir, { recursive: true })
  const target = path.join(fallbackDir, path.basename(file))
  fs.copyFileSync(staged, target)
  console.log(`   提示：仓库路径含中文，prompt 已复制到 ${posix(target)} 供 CLI 读取`)
  return posix(target)
}

function agentCommand(agent, instruction, ctx) {
  switch (agent) {
    case 'gemini': {
      const args = ['-p', instruction, '--approval-mode', 'yolo', '--skip-trust']
      if (ctx.model) args.push('-m', ctx.model)
      return { command: 'gemini', args }
    }
    case 'codex': {
      const args = ['exec', '-C', ctx.root, '-s', 'workspace-write', '--skip-git-repo-check', instruction]
      if (ctx.model) args.push('-m', ctx.model)
      return { command: 'codex', args }
    }
    case 'claude': {
      const args = ['-p', instruction, '--permission-mode', 'acceptEdits']
      if (ctx.model) args.push('--model', ctx.model)
      return { command: 'claude', args }
    }
    default:
      throw new Error(`未知 agent：${agent}`)
  }
}

function runAgent(command, args, ctx, label) {
  const line = [command, ...args].map(quoteArg).join(' ')
  console.log(`\n$ ${line}\n`)
  return new Promise((resolve, reject) => {
    const child = spawn(line, {
      cwd: ctx.root,
      // stdin 必须断开：codex exec 会读 stdin 直到 EOF，继承终端时前台运行会一直挂着。
      stdio: ['ignore', 'inherit', 'inherit'],
      shell: true
    })
    const timer = setTimeout(() => {
      // 只杀 shell 不一定能杀掉它派生的进程；超时属于异常路径，宁可留残进程也要让流水线停下。
      child.kill('SIGKILL')
      reject(new Error(`${label} 超过 ${Math.round(ctx.timeoutMs / 1000)}s 未完成，已终止`))
    }, ctx.timeoutMs)
    child.on('error', error => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('exit', code => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(`${label} 退出码 ${code}`))
    })
  })
}

function expectArtifact(file, minBytes, label) {
  if (!fs.existsSync(file)) throw new Error(`${label} 没有生成 ${file}`)
  const size = fs.statSync(file).size
  if (size < minBytes) throw new Error(`${label} 生成的文件过小（${size} 字节）：${file}`)
  return size
}

function buildAnalysisPrompt(ctx) {
  const targetRel = posix(path.relative(ctx.root, ctx.target))
  return `# 任务：组件职责与通信分析

你是本仓库的执行代理，工作目录：${posix(ctx.root)}

本次只做分析，不改 \`src/\` 下任何代码。

## 1. 先读 skill
必须完整读取并遵守：
${posix(ctx.skills.analysis.file)}

同目录下的 references/、agents/ 按 skill 的说明按需读取。

## 2. 分析对象
目标：${posix(ctx.target)}

当前工作区对该目录有未提交改动。先执行 \`git status --short\` 与 \`git diff HEAD -- ${targetRel}\`，
把「这次改动前后，职责边界 / 状态归属 / 通信方式发生了什么变化」作为分析主线，而不是只描述文件现状。

## 3. 输出
按 skill 的「推荐输出格式」写一份中文 Markdown，保存到：
${posix(ctx.mdPath)}

写完自检：每条结论都能对应到具体文件与代码位置；证据不足的关系标注「待确认」，不要编造。

## 约束
- 只创建或覆盖上面这一个 .md 文件。
- 不要重构代码、不要改 package.json、不要新增依赖。
- 不要编造文件、函数、行号。
- 文件用 UTF-8。
`
}

function buildCanvasPrompt(ctx) {
  return `# 任务：把分析结论画成 Obsidian JSON Canvas

工作目录：${posix(ctx.root)}

## 1. 先读 skill
${posix(ctx.skills.canvas.file)}
（同目录 agents/、references/ 一并参考）

## 2. 输入（唯一事实来源）
${posix(ctx.mdPath)}

需要核对细节时可以读 ${posix(ctx.target)} 的源码，但不要把 md 里没有的结论加进图里；
有疑问的内容写成「待确认」节点。

## 3. 输出
生成 JSON Canvas 1.0 文件：
${posix(ctx.canvasPath)}

## 4. 硬性要求
- 顶层结构 \`{"nodes":[],"edges":[]}\`；id 用 16 位小写十六进制且全局唯一；每条边的 fromNode/toNode 必须存在。
- 文本节点里的换行用 \\n，不要写成字面 \\\\n。
- 布局：主链路左→右；相连节点水平间距 ≥ 220，行间距 ≥ 160；group 内边距 ≥ 80；坐标取 20 的倍数。
- 边标签必须写清语义：\`props:\`、\`emit:\`、\`shared state:\`、\`calls:\`、\`writes key:\` 之类，禁止 data / 交互 这种泛指。
- 颜色语义：用户流 2、页面/组件 5、API 3、store 与缓存 6、重难点与待确认 1。
- 至少覆盖：组件分层、关键链路、跨页共享状态与 Storage、重难点。总节点数控制在 30 个以内。
- 只写这一个 .canvas 文件：不写 md、不写 svg、不改源码。
`
}

function buildJsonPrompt(ctx) {
  return `# 任务：按 json-canvas 规范校验并修正 canvas

工作目录：${posix(ctx.root)}

## 1. 先读 skill
${posix(ctx.skills.json.file)}
（含 references/EXAMPLES.md）

## 2. 处理对象
${posix(ctx.canvasPath)}

## 3. 要做的事
1. 按 skill 的 Validation Checklist 逐项检查并就地修正：id 唯一；边引用都存在；各类节点必需字段齐全
   （text / file / url）；type、fromSide、toSide、fromEnd、toEnd、color 合法；JSON 可解析；文本里用 \\n 而不是字面 \\\\n。
2. 排版体检：节点跑到 group 外面、group 互相重叠、边标签压住节点时，只调整坐标，不改文案。
3. 语义体检：不删节点、不合并分组、不把具体边标签改成泛化词。
4. 修完用 node 验证一次，确认节点数、连线数以及每条边的两端都能对应到节点。

## 约束
- 只改这一个 .canvas 文件。
- 无法判断的地方保持现状，并在最终回复里列出「需要人工确认」的条目。
`
}

async function runAgentStage(ctx, stage) {
  const builders = { analysis: buildAnalysisPrompt, canvas: buildCanvasPrompt, json: buildJsonPrompt }
  const label = SKILL_ROLES[stage].label
  const staged = writePrompt({
    out: ctx.out,
    promptsDir: ctx.promptsDir,
    stagingDir: ctx.stagingDir,
    stage,
    content: builders[stage](ctx)
  })
  const instruction =
    `Read the file ${agentReadablePath(staged)} and carry out every instruction in it. ` +
    'Write the output files it specifies. Do not ask questions.'
  if (ctx.agent === 'none') {
    const visible = path.relative(ctx.out, path.join(ctx.promptsDir, `${stage}.md`))
    console.log(`\n[agent=none] ${label}：prompt 已写好 ${visible}，可用任意 AI CLI 执行`)
    return
  }
  const { command, args } = agentCommand(ctx.agent, instruction, ctx)
  if (ctx.dryRun) {
    console.log(`\n[dry-run] ${label}：${[command, ...args].map(quoteArg).join(' ')}`)
    return
  }
  console.log(`\n=== ${label}（${ctx.agent}）===`)
  await runAgent(command, args, ctx, label)
}

function renderStage(ctx) {
  if (!fs.existsSync(ctx.canvasPath)) {
    throw new Error(`找不到 canvas：${ctx.canvasPath}。先跑 canvas 阶段，或用 --canvas 指定已有文件。`)
  }
  const canvas = loadCanvas(ctx.canvasPath)
  const { errors, warnings } = validateCanvas(canvas)
  for (const warning of warnings) console.warn('  警告: ' + warning)
  if (errors.length) {
    for (const error of errors) console.error('  错误: ' + error)
    throw new Error(`canvas 校验失败（${errors.length} 个错误），未生成 SVG：${ctx.canvasPath}`)
  }
  const svg = renderCanvasSvg(canvas)
  fs.writeFileSync(ctx.svgPath, svg, 'utf8')
  console.log(
    `\n=== 本地渲染 SVG ===\n${canvas.nodes.length} 节点 / ${canvas.edges.length} 连线 / ${(svg.length / 1024).toFixed(1)} KB`
  )
}

function summarize(ctx, stages) {
  console.log('\n产物:')
  for (const [kind, file] of [
    ['分析 Markdown', ctx.mdPath],
    ['JSON Canvas', ctx.canvasPath],
    ['SVG', ctx.svgPath]
  ]) {
    if (!fs.existsSync(file)) {
      console.log(`  ${kind.padEnd(14)} — 未生成`)
      continue
    }
    const size = (fs.statSync(file).size / 1024).toFixed(1)
    console.log(`  ${kind.padEnd(14)} ${size} KB  ${file}`)
  }
  console.log(`\n执行阶段: ${stages.join(' → ')}`)
  if (stages.includes('render')) console.log('SVG 可直接在浏览器/对话里预览；canvas 仍可用 Obsidian 打开。')
}

async function main() {
  const argv = process.argv.slice(2)
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
    printHelp()
    return
  }
  const { flags, values } = parseArgs(argv)
  const root = path.resolve(values.cwd ? path.resolve(values.cwd) : projectRoot)

  const names = {}
  for (const [role, config] of Object.entries(SKILL_ROLES)) names[role] = values[config.option] ?? config.defaultName

  const skillsDir = resolveSkillsRoot({ explicit: values['skills-root'], root, names })
  const skills = {
    analysis: readSkill(skillsDir.dir, names.analysis),
    canvas: readSkill(skillsDir.dir, names.canvas),
    json: readSkill(skillsDir.dir, names.json)
  }

  const target = path.resolve(root, values.target ?? 'src/pages/index')
  if (!fs.existsSync(target)) throw new Error(`分析目标不存在：${target}`)

  const targetDocs = path.join(target, 'docs')
  const out = path.resolve(root, values.out ?? (fs.existsSync(targetDocs) ? targetDocs : target))
  fs.mkdirSync(out, { recursive: true })

  const name =
    values.name ?? (values.canvas ? path.basename(values.canvas).replace(/\.canvas$/i, '') : '组件职责与通信分析')
  // 每次运行前清掉上次的 prompt 暂存，避免 .canvas-prompts 越积越多。
  fs.rmSync(path.join(root, '.canvas-prompts'), { recursive: true, force: true })
  const agent = values.agent ?? inferAgent(skillsDir.dir)
  if (!['gemini', 'codex', 'claude', 'none'].includes(agent)) {
    throw new Error(`--agent 只支持 gemini / codex / claude / none，收到：${agent}`)
  }
  if (agent !== 'none' && !commandExists(agent)) {
    throw new Error(`没有找到 ${agent} 命令。安装它，或用 --agent 指定已安装的 CLI / none。`)
  }

  const stages = flags.has('render-only') ? ['render'] : resolveStages(values.stage)
  const timeoutMs = Math.max(10, Number(values.timeout ?? 1200)) * 1000
  const dryRun = flags.has('dry-run')

  const ctx = {
    root,
    target,
    out,
    name,
    agent,
    model: values.model,
    timeoutMs,
    dryRun,
    skills,
    skillsDir: skillsDir.dir,
    promptsDir: path.join(out, '.prompts'),
    // 非 dry-run 时放在仓库内的临时目录：agent 的工具会跳过 gitignored 路径，
    // 放在 docs/ 下会被 gemini 判成 ignored；跑完即删，不污染 git status。
    // dry-run 不调 agent，放系统临时目录，连未跟踪目录都不留。
    stagingDir: dryRun
      ? path.join(os.tmpdir(), 'canvas-pipeline-prompts', `${Date.now().toString(36)}-${process.pid}`)
      : path.join(root, '.canvas-prompts', `${Date.now().toString(36)}-${process.pid}`),
    mdPath: path.join(out, `${name}.md`),
    canvasPath: values.canvas ? path.resolve(root, values.canvas) : path.join(out, `${name}.canvas`),
    svgPath: path.join(out, `${name}.svg`)
  }

  console.log('配置:')
  console.log(`  skills    ${ctx.skillsDir}`)
  for (const role of Object.keys(SKILL_ROLES)) console.log(`    ${role.padEnd(8)} ${skills[role].file}`)
  console.log(`  target    ${ctx.target}`)
  console.log(`  out       ${ctx.out}`)
  console.log(`  agent     ${ctx.agent}${ctx.model ? ` (${ctx.model})` : ''}`)
  console.log(`  stages    ${stages.join(', ')}`)
  if (dryRun) console.log('  dry-run   只写 prompt，不调用 CLI')

  if (
    !dryRun &&
    stages.includes('render') &&
    stages.every(stage => stage === 'render') &&
    !fs.existsSync(ctx.canvasPath)
  ) {
    throw new Error(`--stage render 需要已存在的 canvas：${ctx.canvasPath}（用 --canvas 指定）`)
  }

  try {
    if (ctx.agent === 'none') console.log('\nagent=none：只写 prompt，不调用 CLI。')
    // 每个阶段跑完立刻验收：CLI 失败时常常仍然 exit 0（只在回复里说读不到文件），
    // 不在这一步拦住，就会带着空产物继续跑下一阶段，最后才报一个看不懂的错。
    const verifyStage = {
      analysis: () => {
        const size = expectArtifact(ctx.mdPath, 800, SKILL_ROLES.analysis.label)
        console.log(`\n✓ 分析文档 ${(size / 1024).toFixed(1)} KB`)
      },
      canvas: () => {
        expectArtifact(ctx.canvasPath, 200, SKILL_ROLES.canvas.label)
        try {
          const probe = loadCanvas(ctx.canvasPath)
          console.log(`✓ canvas 可解析：${probe.nodes?.length ?? 0} 节点 / ${probe.edges?.length ?? 0} 连线`)
        } catch (error) {
          // 交给下一个阶段修：json-canvas 的提示词里就有「JSON 必须可解析」。
          console.warn(`! canvas 当前无法解析，继续进入校验阶段：${error.message}`)
        }
      },
      json: () => {
        expectArtifact(ctx.canvasPath, 200, SKILL_ROLES.json.label)
      }
    }

    for (const stage of stages) {
      if (stage === 'render') continue
      await runAgentStage(ctx, stage)
      if (ctx.agent !== 'none' && !dryRun) verifyStage[stage]()
    }

    if (stages.includes('render') && !dryRun) {
      // 没有 canvas 就跳过渲染：这一步的产物完全依赖上一步，报错不如说明白为什么没有图。
      if (fs.existsSync(ctx.canvasPath)) renderStage(ctx)
      else console.log(`\n跳过 SVG：没有找到 ${ctx.canvasPath}`)
    }

    summarize(ctx, stages)
  } finally {
    // dry-run / agent=none 也保留 prompt：用户要照着它手动跑；下次运行开始时会清空。
    if (dryRun || ctx.agent === 'none') {
      console.log(`\n提示：prompt 保留在 ${ctx.stagingDir}，下次运行会清理。`)
    } else {
      fs.rmSync(ctx.stagingDir, { recursive: true, force: true })
      try {
        fs.rmdirSync(path.dirname(ctx.stagingDir))
      } catch {
        // 非空说明还有别的运行在用这个目录，留着即可。
      }
    }
  }
}

main().catch(error => {
  console.error(`\n流水线中断：${error.message}`)
  if (error.code === 'SKILLS_NOT_FOUND') console.error('\n提示：把 --skills-root 指向包含三个 skill 子目录的目录。')
  process.exitCode = 1
})
