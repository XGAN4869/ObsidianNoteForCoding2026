#!/usr/bin/env node
/**
 * Obsidian JSON Canvas（.canvas）→ SVG 渲染器。
 *
 * 为什么需要自己写：json-canvas skill 只产出 `.canvas`，真正的渲染器在 Obsidian 里。
 * 要让产物在没装 Obsidian 的环境（CI、聊天预览、同事电脑）也能看，就需要一份把
 * 节点坐标直接落到 SVG 的确定性实现。
 *
 * 排版上三条硬规则，都是为了让图在缩放后仍然可读：
 * 1. 节点底色先合成到背景上得到不透明色 —— 半透明会让边线从卡片里透出来，看着像文字重影。
 * 2. 文本放不下先整体缩字号（1 → 0.72），全都不行才截断加省略号。
 * 3. 边标签最后画，并在曲线上挑「离所有节点最远」的点；间距不够再沿垂直方向抬出去。
 */

import fs from 'node:fs'

const PRESET_COLORS = {
  1: '#fb464c',
  2: '#e9973f',
  3: '#e0de71',
  4: '#44cf6e',
  5: '#53dfdd',
  6: '#a882ff'
}

/** 深色配色对齐 Obsidian 默认主题，产物放进聊天/文档不需要再调。 */
const THEME = {
  background: '#1e1e1e',
  text: '#dcdcdc',
  muted: '#9d9d9d',
  nodeFill: '#262626',
  nodeStroke: '#3d3d3d',
  groupFill: '#232323',
  groupStroke: 'rgba(255,255,255,0.16)',
  edge: '#8f8f8f',
  edgeLabelText: '#cfcfcf'
}

const FONT_STACK = "'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', system-ui, sans-serif"
const MONO_STACK = "'Cascadia Mono', Consolas, Menlo, monospace"
const NODE_TYPES = new Set(['text', 'file', 'link', 'group'])
const SIDES = new Set(['top', 'right', 'bottom', 'left'])
const ENDS = new Set(['none', 'arrow'])
/** CJK 与全角字符按一个字号宽计，西文按约 0.53 字号宽计，用于折行。 */
const CJK_PATTERN = /[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]/
/** 放不下时的字号收缩梯度；0.72 接近可读下限，再小就该改 canvas 里的节点尺寸了。 */
const FONT_SCALES = [1, 0.92, 0.85, 0.78, 0.72]

function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function resolveColor(value) {
  if (value === undefined || value === null || value === '') return null
  const key = String(value)
  return PRESET_COLORS[key] ?? (key.startsWith('#') ? key : null)
}

function parseHex(hex) {
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(String(hex))
  if (short) return short.slice(1).map(part => parseInt(part + part, 16))
  const long = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(String(hex))
  return long ? long.slice(1).map(part => parseInt(part, 16)) : null
}

/** 按 alpha 合成到背景色上，得到不透明色；半透明填充会让边线从节点里透出来。 */
function blendOnBackground(hex, alpha) {
  const rgb = parseHex(hex)
  const base = parseHex(THEME.background)
  if (!rgb) return THEME.nodeFill
  const mixed = rgb.map((channel, index) => Math.round(channel * alpha + base[index] * (1 - alpha)))
  return '#' + mixed.map(channel => channel.toString(16).padStart(2, '0')).join('')
}

export function loadCanvas(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new Error(`canvas JSON 解析失败：${file}（${error.message}）`)
  }
}

/**
 * 校验 JSON Canvas 结构并返回问题清单。
 * 分成 errors / warnings 两级：errors 会让渲染与提交失败，warnings 只提示不阻塞。
 */
export function validateCanvas(canvas) {
  const errors = []
  const warnings = []
  if (!canvas || typeof canvas !== 'object') return { errors: ['根节点不是对象'], warnings }
  if (!Array.isArray(canvas.nodes)) errors.push('缺少 nodes 数组')
  if (!Array.isArray(canvas.edges)) errors.push('缺少 edges 数组')
  if (errors.length) return { errors, warnings }

  const nodeIds = new Set()
  const allIds = new Set()
  for (const [index, node] of canvas.nodes.entries()) {
    const label = `nodes[${index}]`
    if (!node || typeof node !== 'object') {
      errors.push(`${label} 不是对象`)
      continue
    }
    if (typeof node.id !== 'string' || !node.id) errors.push(`${label} 缺少 id`)
    else if (allIds.has(node.id)) errors.push(`${label} id 重复：${node.id}`)
    else {
      allIds.add(node.id)
      nodeIds.add(node.id)
    }
    if (!NODE_TYPES.has(node.type)) errors.push(`${label} type 非法：${String(node.type)}`)
    for (const key of ['x', 'y', 'width', 'height']) {
      if (typeof node[key] !== 'number' || !Number.isFinite(node[key])) errors.push(`${label} ${key} 必须是数字`)
    }
    if (node.type === 'text' && typeof node.text !== 'string') errors.push(`${label} text 节点缺少 text`)
    if (node.type === 'file' && typeof node.file !== 'string') errors.push(`${label} file 节点缺少 file`)
    if (node.type === 'link' && typeof node.url !== 'string') errors.push(`${label} link 节点缺少 url`)
    if (node.type === 'group' && typeof node.label !== 'string') warnings.push(`${label} group 没有 label`)
    if (node.color !== undefined && !resolveColor(node.color)) errors.push(`${label} color 非法：${String(node.color)}`)
    if (node.type !== 'group' && node.width <= 0) warnings.push(`${label} width <= 0，可能看不见`)
  }

  const edgeIds = new Set()
  for (const [index, edge] of canvas.edges.entries()) {
    const label = `edges[${index}]`
    if (!edge || typeof edge !== 'object') {
      errors.push(`${label} 不是对象`)
      continue
    }
    if (typeof edge.id !== 'string' || !edge.id) errors.push(`${label} 缺少 id`)
    else if (edgeIds.has(edge.id)) errors.push(`${label} id 重复：${edge.id}`)
    else edgeIds.add(edge.id)
    if (!nodeIds.has(edge.fromNode)) errors.push(`${label} fromNode 不存在：${String(edge.fromNode)}`)
    if (!nodeIds.has(edge.toNode)) errors.push(`${label} toNode 不存在：${String(edge.toNode)}`)
    if (edge.fromSide !== undefined && !SIDES.has(edge.fromSide))
      errors.push(`${label} fromSide 非法：${edge.fromSide}`)
    if (edge.toSide !== undefined && !SIDES.has(edge.toSide)) errors.push(`${label} toSide 非法：${edge.toSide}`)
    if (edge.fromEnd !== undefined && !ENDS.has(edge.fromEnd)) errors.push(`${label} fromEnd 非法：${edge.fromEnd}`)
    if (edge.toEnd !== undefined && !ENDS.has(edge.toEnd)) errors.push(`${label} toEnd 非法：${edge.toEnd}`)
    if (!edge.label) warnings.push(`${label} 没有 label，读图时看不出这条边的语义`)
  }

  for (const id of edgeIds) if (nodeIds.has(id)) errors.push(`边与节点共用 id：${id}`)
  return { errors, warnings }
}

function textWidth(text, size, mono = false) {
  let width = 0
  for (const char of text) width += CJK_PATTERN.test(char) ? size : size * (mono ? 0.6 : 0.53)
  return width
}

/**
 * 按 token 折行：CJK 单字可断，西文整词优先，超长 token 再按字符硬切。
 * 直接按字符切会把英文标识符拆得读不出来，所以保留整词边界。
 */
function wrapLine(text, maxWidth, size, mono) {
  if (!text) return ['']
  const tokens =
    text.match(/[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]|\s+|[^\s\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]+/g) ?? []
  const lines = []
  let current = ''
  for (const token of tokens) {
    if (/^\s+$/.test(token) && !current) continue
    const candidate = current + token
    if (!current || textWidth(candidate, size, mono) <= maxWidth) {
      current = candidate
      while (textWidth(current, size, mono) > maxWidth && current.length > 1) {
        let cut = current.length - 1
        while (cut > 1 && textWidth(current.slice(0, cut), size, mono) > maxWidth) cut--
        lines.push(current.slice(0, cut))
        current = current.slice(cut)
      }
      continue
    }
    lines.push(current.trimEnd())
    current = token.replace(/^\s+/, '')
  }
  if (current) lines.push(current.trimEnd())
  return lines.length ? lines : ['']
}

function stripInline(text) {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
}

const HEADING_SIZE = [0, 21, 18, 16, 15, 14, 13]

/** 把节点里的 Markdown 折成「可画的行」：保留层级、列表、代码块的信息，丢掉渲染细节。 */
function formatBlocks(raw) {
  const blocks = []
  let inCode = false
  for (const rawLine of String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')) {
    const line = rawLine.replace(/\s+$/, '')
    if (/^\s*```/.test(line)) {
      inCode = !inCode
      blocks.push({ spacer: 4 })
      continue
    }
    if (inCode) {
      blocks.push({ text: line || ' ', size: 12, mono: true, muted: true })
      continue
    }
    if (!line.trim()) {
      blocks.push({ spacer: 8 })
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push({ text: stripInline(heading[2]), size: HEADING_SIZE[heading[1].length], bold: true, gapBefore: 6 })
      continue
    }
    const bullet = /^(\s*)[-*+]\s+(.*)$/.exec(line)
    if (bullet) {
      blocks.push({ text: '• ' + stripInline(bullet[2]), size: 13, indent: 2 + bullet[1].length })
      continue
    }
    const quote = /^>\s?(.*)$/.exec(line)
    if (quote) {
      blocks.push({ text: '▏ ' + stripInline(quote[1]), size: 13, muted: true })
      continue
    }
    blocks.push({ text: stripInline(line), size: 13 })
  }
  return blocks
}

/** 按给定缩放比排版文本节点；truncated 表示还有内容没画下。 */
function layoutAtScale(node, scale) {
  const padding = 14
  const innerWidth = Math.max(24, node.width - padding * 2)
  const limit = node.y + node.height - padding
  const lines = []
  let cursor = node.y + padding
  let truncated = false
  for (const block of formatBlocks(node.text)) {
    if (block.spacer) {
      cursor += Math.round(block.spacer * scale)
      continue
    }
    cursor += Math.round((block.gapBefore ?? 0) * scale)
    const size = Math.max(9, Math.round(block.size * scale * 10) / 10)
    const lineHeight = Math.round(size * 1.5)
    for (const lineText of wrapLine(block.text, innerWidth - (block.indent ?? 0), size, block.mono)) {
      if (cursor + lineHeight > limit) {
        truncated = true
        break
      }
      lines.push({
        x: node.x + padding + (block.indent ?? 0),
        y: cursor + size,
        text: lineText,
        size,
        bold: block.bold,
        mono: block.mono,
        muted: block.muted
      })
      cursor += lineHeight
    }
    if (truncated) break
  }
  return { lines, truncated }
}

/** 先按原字号排，放不下再逐级缩字号；只有全都放不下才截断。 */
function layoutNodeText(node) {
  let result = { lines: [], truncated: true }
  for (const scale of FONT_SCALES) {
    result = layoutAtScale(node, scale)
    if (!result.truncated) return result
  }
  if (result.lines.length) result.lines[result.lines.length - 1].text += ' …'
  return result
}

function anchorPoint(node, side) {
  switch (side) {
    case 'top':
      return { x: node.x + node.width / 2, y: node.y }
    case 'bottom':
      return { x: node.x + node.width / 2, y: node.y + node.height }
    case 'left':
      return { x: node.x, y: node.y + node.height / 2 }
    default:
      return { x: node.x + node.width, y: node.y + node.height / 2 }
  }
}

/** 边没有指定 side 时，按两节点中心点的相对位置挑一个最像「顺读方向」的锚点。 */
function autoSides(from, to) {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2)
  const dy = to.y + to.height / 2 - (from.y + from.height / 2)
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['right', 'left'] : ['left', 'right']
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom']
}

function sideNormal(side) {
  switch (side) {
    case 'top':
      return { x: 0, y: -1 }
    case 'bottom':
      return { x: 0, y: 1 }
    case 'left':
      return { x: -1, y: 0 }
    default:
      return { x: 1, y: 0 }
  }
}

function bezierPoint(start, controlA, controlB, end, t) {
  const rest = 1 - t
  const a = rest * rest * rest
  const b = 3 * rest * rest * t
  const c = 3 * rest * t * t
  const d = t * t * t
  return {
    x: a * start.x + b * controlA.x + c * controlB.x + d * end.x,
    y: a * start.y + b * controlA.y + c * controlB.y + d * end.y
  }
}

function pointToRect(point, node) {
  const dx = Math.max(node.x - point.x, 0, point.x - (node.x + node.width))
  const dy = Math.max(node.y - point.y, 0, point.y - (node.y + node.height))
  return Math.hypot(dx, dy)
}

function buildEdgeGeometry(edge, from, to) {
  const [autoFrom, autoTo] = autoSides(from, to)
  const fromSide = edge.fromSide ?? autoFrom
  const toSide = edge.toSide ?? autoTo
  const start = anchorPoint(from, fromSide)
  const end = anchorPoint(to, toSide)
  const distance = Math.hypot(end.x - start.x, end.y - start.y)
  const reach = Math.max(60, Math.min(240, distance * 0.45))
  const normalA = sideNormal(fromSide)
  const normalB = sideNormal(toSide)
  const controlA = { x: start.x + normalA.x * reach, y: start.y + normalA.y * reach }
  const controlB = { x: end.x + normalB.x * reach, y: end.y + normalB.y * reach }
  const path = `M ${start.x} ${start.y} C ${controlA.x} ${controlA.y}, ${controlB.x} ${controlB.y}, ${end.x} ${end.y}`
  return { path, start, end, controlA, controlB }
}

/**
 * 标签位置：沿曲线采样，选「离所有节点最远」的点。
 * 间距仍不够时把标签沿垂直方向抬出曲线，避免被两端节点压掉半截。
 */
function pickLabelAnchor(geometry, rects, labelWidth, labelHeight) {
  const sample = t => bezierPoint(geometry.start, geometry.controlA, geometry.controlB, geometry.end, t)
  let best = { point: sample(0.5), clearance: -1, t: 0.5 }
  for (let t = 0.3; t <= 0.71; t += 0.05) {
    const point = sample(t)
    let clearance = Infinity
    for (const node of rects) clearance = Math.min(clearance, pointToRect(point, node))
    if (clearance > best.clearance) best = { point, clearance, t }
  }

  const required = Math.max(labelWidth / 2, labelHeight) + 10
  if (best.clearance >= required) return best.point

  const before = sample(Math.max(0, best.t - 0.03))
  const after = sample(Math.min(1, best.t + 0.03))
  const horizontal = Math.abs(after.x - before.x) >= Math.abs(after.y - before.y)
  const push = horizontal ? labelHeight / 2 + 12 : labelWidth / 2 + 12
  return horizontal ? { x: best.point.x, y: best.point.y - push } : { x: best.point.x + push, y: best.point.y }
}

function nodeBounds(nodes) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const node of nodes) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 800, maxY: 600 }
  return { minX, minY, maxX, maxY }
}

/** 路径按 `/` 断行，避免把文件名劈成两半；没有斜杠的 URL 再退回字符级折行。 */
function wrapPath(caption, maxWidth) {
  const chunks = caption.split('/').map((part, index, all) => (index < all.length - 1 ? `${part}/` : part))
  const lines = []
  let current = ''
  for (const chunk of chunks) {
    if (!chunk) continue
    if (textWidth(current + chunk, 12, true) <= maxWidth) {
      current += chunk
      continue
    }
    if (current) lines.push(current)
    const pieces = wrapLine(chunk, maxWidth, 12, true)
    for (const piece of pieces.slice(0, -1)) lines.push(piece)
    current = pieces[pieces.length - 1] ?? ''
  }
  if (current) lines.push(current)
  return lines
}

/** 文件/链接节点没有 Markdown 正文，标题就是路径或 URL，折成两行后截断。 */
function renderFileNode(node, offsetX, offsetY) {
  const padding = 14
  const caption = String((node.type === 'file' ? node.file : node.url) ?? '')
  const icon = node.type === 'file' ? '📄 ' : '🔗 '
  const lines = wrapPath(caption, node.width - padding * 2 - 18).slice(0, 2)
  const parts = []
  let cursor = node.y + offsetY + padding + 10
  lines.forEach((lineText, index) => {
    parts.push(
      `<text x="${node.x + offsetX + padding}" y="${cursor}" font-size="12" fill="${THEME.text}">` +
        `${escapeXml((index === 0 ? icon : '') + lineText)}</text>`
    )
    cursor += 17
  })
  if (node.subpath) {
    parts.push(
      `<text x="${node.x + offsetX + padding}" y="${cursor + 2}" font-size="12" fill="${THEME.muted}">` +
        `${escapeXml(node.subpath)}</text>`
    )
  }
  return parts
}

export function renderCanvasSvg(canvas, options = {}) {
  const padding = options.padding ?? 80
  const nodes = canvas.nodes ?? []
  const edges = canvas.edges ?? []
  const nodeMap = new Map(nodes.map(node => [node.id, node]))
  const groups = nodes.filter(node => node.type === 'group')
  const rects = nodes.filter(node => node.type !== 'group')

  const backgroundParts = []
  const edgeParts = []
  const nodeParts = []
  const labelParts = []
  const clipDefs = []

  let box = nodeBounds(nodes)
  const geometries = new Map()
  for (const edge of edges) {
    const from = nodeMap.get(edge.fromNode)
    const to = nodeMap.get(edge.toNode)
    if (!from || !to) continue
    const geometry = buildEdgeGeometry(edge, from, to)
    geometries.set(edge.id, geometry)
    for (const point of [geometry.start, geometry.end, geometry.controlA, geometry.controlB]) {
      box = {
        minX: Math.min(box.minX, point.x),
        minY: Math.min(box.minY, point.y),
        maxX: Math.max(box.maxX, point.x),
        maxY: Math.max(box.maxY, point.y)
      }
    }
  }

  const width = Math.max(1, Math.ceil(box.maxX - box.minX + padding * 2))
  const height = Math.max(1, Math.ceil(box.maxY - box.minY + padding * 2))
  const offsetX = padding - box.minX
  const offsetY = padding - box.minY

  // 先画大组再画小组，避免小组背景盖住大组里的其他内容。
  for (const group of [...groups].sort((a, b) => b.width * b.height - a.width * a.height)) {
    const color = resolveColor(group.color)
    backgroundParts.push(
      `<rect x="${group.x + offsetX}" y="${group.y + offsetY}" width="${group.width}" height="${group.height}" ` +
        `rx="10" fill="${color ? blendOnBackground(color, 0.07) : THEME.groupFill}" ` +
        `stroke="${color ?? THEME.groupStroke}" stroke-opacity="${color ? 0.5 : 1}" stroke-width="1.4"/>`
    )
    if (group.label) {
      backgroundParts.push(
        `<text x="${group.x + offsetX + 18}" y="${group.y + offsetY + 30}" font-size="14" font-weight="600" ` +
          `fill="${color ?? THEME.muted}">${escapeXml(group.label)}</text>`
      )
    }
  }

  for (const edge of edges) {
    const geometry = geometries.get(edge.id)
    if (!geometry) continue
    const color = resolveColor(edge.color) ?? THEME.edge
    const marker = (edge.toEnd ?? 'arrow') === 'arrow' ? ' marker-end="url(#canvas-arrow)"' : ''
    const markerStart = edge.fromEnd === 'arrow' ? ' marker-start="url(#canvas-arrow)"' : ''
    edgeParts.push(
      `<path d="${geometry.path}" fill="none" stroke="${color}" stroke-width="1.6" opacity="0.85"${marker}${markerStart}/>`
    )
    if (!edge.label) continue
    const labelWidth = Math.ceil(textWidth(edge.label, 12)) + 16
    const labelHeight = 22
    const anchor = pickLabelAnchor(geometry, rects, labelWidth, labelHeight)
    const x = Math.min(Math.max(anchor.x + offsetX, labelWidth / 2 + 8), width - labelWidth / 2 - 8)
    const y = Math.min(Math.max(anchor.y + offsetY, labelHeight / 2 + 8), height - labelHeight / 2 - 8)
    labelParts.push(
      `<rect x="${x - labelWidth / 2}" y="${y - labelHeight / 2}" width="${labelWidth}" height="${labelHeight}" ` +
        `rx="6" fill="${blendOnBackground(color, 0.24)}" stroke="${color}" stroke-opacity="0.55" stroke-width="1"/>` +
        `<text x="${x}" y="${y + 4}" font-size="12" text-anchor="middle" fill="${THEME.edgeLabelText}">` +
        `${escapeXml(edge.label)}</text>`
    )
  }

  for (const node of rects) {
    const color = resolveColor(node.color)
    const fill = color ? blendOnBackground(color, 0.14) : THEME.nodeFill
    const stroke = color ?? THEME.nodeStroke
    const x = node.x + offsetX
    const y = node.y + offsetY
    nodeParts.push(
      `<rect x="${x}" y="${y}" width="${node.width}" height="${node.height}" rx="9" fill="${fill}" ` +
        `stroke="${stroke}" stroke-width="1.6"/>`
    )

    if (node.type === 'file' || node.type === 'link') {
      nodeParts.push(`<g clip-path="url(#clip-${node.id})">${renderFileNode(node, offsetX, offsetY).join('')}</g>`)
    } else {
      const { lines } = layoutNodeText(node)
      const textParts = lines.map(line => {
        const attrs =
          `x="${line.x + offsetX}" y="${line.y + offsetY}" font-size="${line.size}" ` +
          `fill="${line.muted ? THEME.muted : THEME.text}"` +
          (line.bold ? ' font-weight="600"' : '') +
          (line.mono ? ` font-family="${MONO_STACK}"` : '')
        return `<text ${attrs}>${escapeXml(line.text)}</text>`
      })
      nodeParts.push(`<g clip-path="url(#clip-${node.id})">${textParts.join('')}</g>`)
    }

    // 裁剪区比卡片内缩 2px，字号估算偏差不会把字压到描边上。
    clipDefs.push(
      `<clipPath id="clip-${node.id}"><rect x="${x + 2}" y="${y + 2}" width="${Math.max(0, node.width - 4)}" ` +
        `height="${Math.max(0, node.height - 4)}" rx="7"/></clipPath>`
    )
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT_STACK}">
  <defs>
    <marker id="canvas-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="${THEME.edge}"/>
    </marker>
${clipDefs.map(def => '    ' + def).join('\n')}
  </defs>
  <rect width="${width}" height="${height}" fill="${THEME.background}"/>
${[...backgroundParts, ...edgeParts, ...nodeParts, ...labelParts].map(part => '  ' + part).join('\n')}
</svg>
`
}
