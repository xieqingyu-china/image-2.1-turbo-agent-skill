import { access, readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const requiredFiles = [
  'README.md',
  'SKILL.md',
  'LICENSE',
  'NOTICE.md',
  'assets/xieqingyu-program-studio-latest.svg',
  'assets/qwen-image-2-1-xieqingyu-studio-collaboration-ai.png',
  'assets/qwen-image-logo.png',
  'assets/official-example-04.png',
  'assets/official-example-15.png',
  'assets/official-example-18.png',
  'assets/official-example-43.png',
  'references/operations.md',
  'references/official-capabilities.md',
  'references/benchmarks.md',
  'scripts/benchmark-qwen-image.mjs',
  'scripts/generate-benchmark-charts.mjs',
  'scripts/generate-collaboration-banner.mjs',
  'benchmark-results/matrix.json',
  'benchmark-results/benchmark.csv',
  'benchmark-results/summary.md',
  'benchmark-results/environment.json',
  'benchmark-results/charts/generation-time-heatmap.svg',
  'benchmark-results/charts/peak-vram-heatmap.svg',
  'benchmark-results/charts/time-by-resolution.svg',
  'benchmark-results/charts/vram-timeline.svg',
]

// 检查必需文件，避免发布缺少技能说明、数据或图表的半成品。
for (const file of requiredFiles) await access(path.join(root, file))

const matrix = JSON.parse(await readFile(path.join(root, 'benchmark-results/matrix.json'), 'utf8'))
if (matrix.results.length !== 60) {
  throw new Error(`应有 60 行实测数据，实际找到 ${matrix.results.length} 行。`)
}
if (matrix.results.filter((row) => row.success).length !== 57) {
  throw new Error('应有 57 行成功实测数据。')
}
if (matrix.results.filter((row) => !row.supported).length !== 3) {
  throw new Error('应有 3 行不支持组合。')
}

// 递归收集文档，并确认相对链接和本地图片都能打开。
const markdownFiles = []
async function collect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) await collect(fullPath)
    else if (entry.name.endsWith('.md')) markdownFiles.push(fullPath)
  }
}
await collect(root)

const brokenLinks = []
for (const file of markdownFiles) {
  const text = await readFile(file, 'utf8')
  const references = []
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) references.push(match[1])
  for (const match of text.matchAll(/<img[^>]+src="([^"]+)"/g)) references.push(match[1])
  for (let reference of references) {
    if (/^(?:https?:|#|mailto:)/.test(reference)) continue
    reference = reference.split('#')[0]
    const target = path.resolve(path.dirname(file), reference)
    try {
      await access(target)
    } catch {
      brokenLinks.push(`${path.relative(root, file)} -> ${reference}`)
    }
  }
}
if (brokenLinks.length) {
  throw new Error(`发现失效的本地链接：\n${brokenLinks.join('\n')}`)
}

console.log(
  `校验通过：${requiredFiles.length} 个必需文件、${matrix.results.length} 行实测数据、` +
    `${markdownFiles.length} 个 Markdown 文档。`,
)

