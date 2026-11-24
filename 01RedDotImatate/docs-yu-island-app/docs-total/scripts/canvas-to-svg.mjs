#!/usr/bin/env node
/* eslint-disable no-console -- 脚本的产出就是给人看的日志 */
/* global process -- Node 运行时全局；本文件不在 eslint 的 scripts/ Node 环境块里 */
/**
 * 把 Obsidian `.canvas` 转成 SVG（单个文件，不依赖 Obsidian）。
 *
 * 用法：
 *   node docs/scripts/canvas-to-svg.mjs <input.canvas> [output.svg]
 *
 * 校验不通过时退出码为 1，不写出半成品 —— 画错的图比没有图更容易误导人。
 */
import fs from 'node:fs'
import path from 'node:path'
import { loadCanvas, renderCanvasSvg, validateCanvas } from './lib/canvas-svg.mjs'

const [input, output] = process.argv.slice(2).filter(arg => !arg.startsWith('-'))

if (!input) {
  console.error('用法: node docs/scripts/canvas-to-svg.mjs <input.canvas> [output.svg]')
  process.exit(1)
}

const canvas = loadCanvas(input)
const { errors, warnings } = validateCanvas(canvas)
for (const warning of warnings) console.warn('警告: ' + warning)
if (errors.length) {
  for (const error of errors) console.error('错误: ' + error)
  console.error(`\n校验未通过，共 ${errors.length} 个错误：${input}`)
  process.exit(1)
}

const target = path.resolve(output ?? input.replace(/\.canvas$/i, '.svg'))
const svg = renderCanvasSvg(canvas)
fs.writeFileSync(target, svg, 'utf8')
console.log(
  `已生成 ${target}\n${canvas.nodes.length} 个节点 / ${canvas.edges.length} 条连线 / ${(svg.length / 1024).toFixed(1)} KB`
)
