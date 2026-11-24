#!/usr/bin/env bash
# 给某个目录生成组件通信图（md + canvas + svg）。
#
# 用法:
#   bash docs/scripts/canvas.sh src/pages/note
#   bash docs/scripts/canvas.sh src/pages/note 详情页通信图
#   bash docs/scripts/canvas.sh src/pages/note 详情页通信图 --stage canvas,json,render
#
# agent 默认 claude，可用 CANVAS_AGENT=codex bash ... 覆盖。
set -euo pipefail

target="${1:?用法: canvas.sh <目标目录> [产物名] [其余参数...]}"
shift

# 第二个参数只有不是选项时才算产物名，否则按目录名自动命名。
if [ $# -gt 0 ] && [ "${1#--}" = "$1" ]; then
  name="$1"
  shift
else
  name="$(basename "${target%/}")-通信图"
fi

exec node "$(dirname "$0")/canvas-pipeline.mjs" \
  --agent "${CANVAS_AGENT:-claude}" \
  --target "$target" \
  --name "$name" \
  "$@"
