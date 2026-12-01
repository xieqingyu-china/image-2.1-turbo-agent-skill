import { execFileSync, spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const serviceUrl = 'http://127.0.0.1:8316'
const outputDir = path.resolve('benchmark-results')
const rawDir = path.join(outputDir, 'raw')
const matrixPath = path.join(outputDir, 'matrix.json')
const csvPath = path.join(outputDir, 'benchmark.csv')
const summaryPath = path.join(outputDir, 'summary.md')
const prompt =
  'Editorial photograph of a quiet lakeside cabin at blue hour: weathered timber walls, warm interior light, still water, distant pine forest, natural textures, realistic lens rendering, no text.'

const ratioDefinitions = [
  { ratio: 1, label: '1:1', name: '方形' },
  { ratio: 1.333333, label: '4:3', name: '横版' },
  { ratio: 0.75, label: '3:4', name: '竖版' },
  { ratio: 1.5, label: '3:2', name: '摄影横版' },
  { ratio: 0.666667, label: '2:3', name: '摄影竖版' },
  { ratio: 1.777778, label: '16:9', name: '宽屏' },
  { ratio: 0.5625, label: '9:16', name: '竖屏' },
  { ratio: 2.333333, label: '21:9', name: '超宽屏' },
  { ratio: 2, label: '2:1', name: '双倍宽' },
  { ratio: 0.5, label: '1:2', name: '双倍高' },
  { ratio: 1.25, label: '5:4', name: '近方形' },
  { ratio: 0.8, label: '4:5', name: '社交竖版' },
]

const resolutionDefinitions = [
  { key: '768', label: '768', shortEdge: 768 },
  { key: '720p', label: '720P', shortEdge: 720 },
  { key: '1080p', label: '1080P', shortEdge: 1080 },
  { key: '2k', label: '2K', shortEdge: 1440 },
  { key: '4k', label: '4K', shortEdge: 2160 },
]

const maxNativePixels = 2_500_000
const maxOutputPixels = 8_400_000

// 根据短边和画面比例计算目标画布尺寸。
function dimensionsFor(shortEdge, ratio) {
  if (Math.abs(ratio - 1) < 0.0001) return [shortEdge, shortEdge]
  if (ratio > 1) return [Math.round(shortEdge * ratio), shortEdge]
  return [shortEdge, Math.round(shortEdge / ratio)]
}

function isSupported(width, height) {
  return (
    width >= 384 &&
    height >= 384 &&
    width <= 4096 &&
    height <= 4096 &&
    width * height <= maxOutputPixels
  )
}

// 与工作台一致，把超过安全像素的大图换算到原生生成尺寸。
function nativeGenerationSize(width, height) {
  const scale = Math.min(
    1,
    2048 / Math.max(width, height),
    Math.sqrt(maxNativePixels / (width * height)),
  )
  return {
    width: Math.max(384, Math.min(2048, Math.round((width * scale) / 32) * 32)),
    height: Math.max(384, Math.min(2048, Math.round((height * scale) / 32) * 32)),
  }
}

async function getJson(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} 返回 HTTP ${response.status}`)
  return response.json()
}

async function waitForIdle(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const health = await getJson(`${serviceUrl}/health`)
    if (!health.busy) return health
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('本地图片服务持续忙碌超过 60 秒。')
}

function startGpuSampler(testId) {
  const samples = []
  const child = spawn(
    'nvidia-smi',
    [
      '--query-gpu=memory.used,memory.total,utilization.gpu,temperature.gpu',
      '--format=csv,noheader,nounits',
      '--loop-ms=250',
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let pending = ''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    pending += chunk
    const lines = pending.split(/\r?\n/)
    pending = lines.pop() ?? ''
    for (const line of lines) {
      const fields = line.split(',').map((value) => Number(value.trim()))
      if (fields.length < 4 || fields.some((value) => !Number.isFinite(value))) continue
      samples.push({
        atMs: Date.now(),
        usedMB: fields[0],
        totalMB: fields[1],
        utilizationPct: fields[2],
        temperatureC: fields[3],
      })
    }
  })
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[${testId} 显卡] ${chunk}`)
  })
  return {
    samples,
    async stop() {
      child.kill()
      await new Promise((resolve) => {
        child.once('close', resolve)
        setTimeout(resolve, 1500)
      })
      return samples
    },
  }
}

function summarizeSamples(samples) {
  if (!samples.length) {
    return {
      sampleCount: 0,
      usedMinMB: null,
      usedMeanMB: null,
      usedMaxMB: null,
      utilizationMeanPct: null,
      utilizationMaxPct: null,
      temperatureMaxC: null,
    }
  }
  const used = samples.map((sample) => sample.usedMB)
  const util = samples.map((sample) => sample.utilizationPct)
  const temp = samples.map((sample) => sample.temperatureC)
  return {
    sampleCount: samples.length,
    usedMinMB: Math.min(...used),
    usedMeanMB: used.reduce((sum, value) => sum + value, 0) / used.length,
    usedMaxMB: Math.max(...used),
    utilizationMeanPct: util.reduce((sum, value) => sum + value, 0) / util.length,
    utilizationMaxPct: Math.max(...util),
    temperatureMaxC: Math.max(...temp),
  }
}

function csvEscape(value) {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function markdownTable(rows) {
  const lines = [
    '| 分辨率 | 比例 | 输出尺寸 | 原生生成尺寸 | 耗时（秒） | 显存峰值（MB） | 显存均值（MB） | GPU 最高占用（%） |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | ---: |',
  ]
  for (const row of rows) {
    lines.push(
      `| ${row.resolution} | ${row.ratio} | ${row.supported ? `${row.width} x ${row.height}` : '不支持'} | ${row.supported ? `${row.nativeWidth} x ${row.nativeHeight}${row.upscaled ? ' + 后处理缩放' : ''}` : '-'} | ${row.supported ? (row.elapsedMs / 1000).toFixed(1) : '-'} | ${row.supported ? Math.round(row.gpu.usedMaxMB) : '-'} | ${row.supported ? Math.round(row.gpu.usedMeanMB) : '-'} | ${row.supported ? Math.round(row.gpu.utilizationMaxPct) : '-'} |`,
    )
  }
  return lines.join('\n')
}

async function runGeneration(test, index, total) {
  const startedWall = Date.now()
  const sampler = startGpuSampler(test.id)
  let response
  let body
  let errorText = ''
  try {
    response = await fetch(`${serviceUrl}/v1/images/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'qwen-image-2.1-turbo',
        prompt,
        negative_prompt: '',
        n: 1,
        size: test.size,
        response_format: 'b64_json',
      }),
    })
    body = await response.json()
  } catch (error) {
    errorText = error instanceof Error ? error.message : String(error)
  }
  const elapsedMs = Date.now() - startedWall
  const samples = await sampler.stop()
  const gpu = summarizeSamples(samples)
  const record = {
    ...test,
    elapsedMs,
    success: Boolean(response?.ok && body?.data?.[0]?.b64_json),
    httpStatus: response?.status ?? null,
    error: errorText || (response?.ok ? null : body?.error?.message ?? '未知错误'),
    gpu,
    samples: samples.map((sample) => ({
      ...sample,
      atMs: sample.atMs - startedWall,
    })),
  }
  if (record.success) {
    const header = Buffer.from(body.data[0].b64_json, 'base64').subarray(0, 24)
    record.outputWidth = header.readUInt32BE(16)
    record.outputHeight = header.readUInt32BE(20)
    record.outputBytesApprox = Math.floor(body.data[0].b64_json.length * 0.75)
    if (record.outputWidth !== test.width || record.outputHeight !== test.height) {
      record.success = false
      record.error = `输出尺寸不一致：${record.outputWidth}x${record.outputHeight}`
    }
  }
  process.stdout.write(
    `[${index}/${total}] ${test.resolution} ${test.ratio} ${test.size} ` +
      `${record.success ? `${(elapsedMs / 1000).toFixed(1)} 秒` : '失败'} ` +
      `显存 ${Math.round(gpu.usedMinMB)}-${Math.round(gpu.usedMaxMB)} MB\n`,
  )
  return record
}

await mkdir(rawDir, { recursive: true })
const healthBefore = await getJson(`${serviceUrl}/health`)
if (!healthBefore.weightsInstalled) throw new Error('尚未安装千问模型权重。')
await waitForIdle()

const machine = {
  computerName: os.hostname(),
  platform: `${os.platform()} ${os.release()} ${os.arch()}`,
  cpu: os.cpus()[0]?.model ?? '未知处理器',
  logicalCpus: os.cpus().length,
  memoryGB: os.totalmem() / 1024 ** 3,
  node: process.version,
  gpu: (() => {
    const [name, memoryTotalMB, driverVersion] = execFileSync(
      'nvidia-smi',
      ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits'],
      { encoding: 'utf8', windowsHide: true },
    )
      .trim()
      .split(/\s*,\s*/)
    return {
      name,
      memoryTotalMB: Number(memoryTotalMB),
      driverVersion,
    }
  })(),
}

const warmupSize = '768x768'
const warmupTest = {
  id: 'warmup-768x768',
  resolution: 'warmup',
  resolutionKey: 'warmup',
  ratio: '1:1',
  ratioName: 'Square',
  width: 768,
  height: 768,
  size: warmupSize,
  nativeWidth: 768,
  nativeHeight: 768,
  upscaled: false,
  supported: true,
}
process.stdout.write('正在用一次预热请求加载模型……\n')
const warmup = await runGeneration(warmupTest, 0, 60)
await writeFile(path.join(outputDir, 'warmup.json'), JSON.stringify(warmup, null, 2))
if (!warmup.success) throw new Error(`预热失败：${warmup.error}`)
await new Promise((resolve) => setTimeout(resolve, 3000))

const tests = []
for (const resolution of resolutionDefinitions) {
  for (const ratio of ratioDefinitions) {
    const [width, height] = dimensionsFor(resolution.shortEdge, ratio.ratio)
    const supported = isSupported(width, height)
    const native = supported ? nativeGenerationSize(width, height) : { width: null, height: null }
    tests.push({
      id: `${resolution.key}-${ratio.label.replace(':', 'x')}`,
      resolution: resolution.label,
      resolutionKey: resolution.key,
      ratio: ratio.label,
      ratioName: ratio.name,
      width,
      height,
      size: `${width}x${height}`,
      nativeWidth: native.width,
      nativeHeight: native.height,
      upscaled:
        supported && (native.width !== width || native.height !== height),
      supported,
      machine,
    })
  }
}

const results = []
for (let index = 0; index < tests.length; index += 1) {
  const test = tests[index]
  if (!test.supported) {
    const record = {
      ...test,
      elapsedMs: null,
      success: false,
      httpStatus: null,
      error: '该组合超过工作台单边 4096 像素或 840 万像素的限制。',
      gpu: summarizeSamples([]),
      samples: [],
    }
    results.push(record)
    process.stdout.write(`[${index + 1}/${tests.length}] ${test.resolution} ${test.ratio} 已跳过：不支持\n`)
    continue
  }
  await waitForIdle()
  const record = await runGeneration(test, index + 1, tests.length)
  results.push(record)
  await writeFile(matrixPath, JSON.stringify({ machine, prompt, warmup, results }, null, 2))
  await writeFile(path.join(rawDir, `${test.id}.json`), JSON.stringify(record, null, 2))
}

const columnNames = [
  'resolution',
  'ratio',
  'width',
  'height',
  'nativeWidth',
  'nativeHeight',
  'upscaled',
  'supported',
  'success',
  'elapsedMs',
  'usedMinMB',
  'usedMeanMB',
  'usedMaxMB',
  'utilizationMeanPct',
  'utilizationMaxPct',
  'temperatureMaxC',
  'error',
]
const csvRows = [
  columnNames.join(','),
  ...results.map((row) =>
    columnNames
      .map((name) => csvEscape(name.includes('MB') || name.includes('Pct') ? row.gpu[name] : row[name]))
      .join(','),
  ),
]
await writeFile(csvPath, csvRows.join('\n'))
await writeFile(
  summaryPath,
  `# 千问图像 2.1 Turbo 本地实测\n\n${markdownTable(results)}\n`,
)
await writeFile(matrixPath, JSON.stringify({ machine, prompt, warmup, results }, null, 2))

const successful = results.filter((row) => row.success)
const failed = results.filter((row) => row.supported && !row.success)
process.stdout.write(
  `测试完成：${successful.length} 组成功，` +
    `${results.length - successful.length} 组不支持，${failed.length} 组运行失败。\n`,
)
