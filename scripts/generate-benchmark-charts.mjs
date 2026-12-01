import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const resultRoot = path.resolve('benchmark-results')
const chartRoot = path.join(resultRoot, 'charts')
const matrix = JSON.parse(await readFile(path.join(resultRoot, 'matrix.json'), 'utf8'))
await mkdir(chartRoot, { recursive: true })

const resolutions = ['768', '720P', '1080P', '2K', '4K']
const ratios = ['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16', '21:9', '2:1', '1:2', '5:4', '4:5']
const successful = matrix.results.filter((row) => row.success)

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function formatTime(ms) {
  return (ms / 1000).toFixed(1)
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function scaleColor(value, min, max, stops) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '#252b33'
  const t = Math.max(0, Math.min(1, (value - min) / (max - min || 1)))
  for (let index = 0; index < stops.length - 1; index += 1) {
    const left = stops[index]
    const right = stops[index + 1]
    if (t <= right.at) {
      const local = (t - left.at) / (right.at - left.at || 1)
      const rgb = left.rgb.map((channel, channelIndex) =>
        Math.round(lerp(channel, right.rgb[channelIndex], local)),
      )
      return `rgb(${rgb.join(',')})`
    }
  }
  return `rgb(${stops.at(-1).rgb.join(',')})`
}

const timeStops = [
  { at: 0, rgb: [229, 247, 245] },
  { at: 0.34, rgb: [137, 213, 209] },
  { at: 0.7, rgb: [244, 177, 111] },
  { at: 1, rgb: [194, 61, 69] },
]
const vramStops = [
  { at: 0, rgb: [232, 244, 252] },
  { at: 0.4, rgb: [112, 177, 223] },
  { at: 0.72, rgb: [101, 99, 178] },
  { at: 1, rgb: [113, 42, 88] },
]

function heatmapSvg({ title, subtitle, valueLabel, getValue, min, max, stops, format }) {
  const margin = { top: 154, right: 44, bottom: 96, left: 150 }
  const cellWidth = 104
  const cellHeight = 78
  const width = margin.left + cellWidth * ratios.length + margin.right
  const height = margin.top + cellHeight * resolutions.length + margin.bottom
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `<title id="title">${escapeXml(title)}</title>`,
    `<desc id="desc">${escapeXml(subtitle)}</desc>`,
    '<rect width="100%" height="100%" fill="#0e1116"/>',
    '<style>text{font-family:Inter,"Segoe UI",Arial,sans-serif;fill:#f4f7fa}.label{font-weight:650}.tick{font-size:13px}.value{font-size:17px;font-weight:750}.value-dark{fill:#10252d}.value-light{fill:#ffffff}.na{font-size:12px;font-weight:650}.muted{fill:#9ba7b4}.title{font-size:28px;font-weight:800}.subtitle{font-size:14px}</style>',
    `<text x="${margin.left}" y="42" class="title">${escapeXml(title)}</text>`,
    `<text x="${margin.left}" y="69" class="subtitle muted">${escapeXml(subtitle)}</text>`,
  ]
  ratios.forEach((ratio, index) => {
    const x = margin.left + index * cellWidth + cellWidth / 2
    parts.push(`<text x="${x}" y="${margin.top - 20}" text-anchor="middle" class="label tick">${escapeXml(ratio)}</text>`)
  })
  resolutions.forEach((resolution, rowIndex) => {
    const y = margin.top + rowIndex * cellHeight
    parts.push(
      `<text x="${margin.left - 22}" y="${y + cellHeight / 2 + 5}" text-anchor="end" class="label tick">${escapeXml(resolution)}</text>`,
    )
    ratios.forEach((ratio, columnIndex) => {
      const row = matrix.results.find(
        (item) => item.resolution === resolution && item.ratio === ratio,
      )
      const value = row?.success ? getValue(row) : null
      const x = margin.left + columnIndex * cellWidth
      const fill = row?.success ? scaleColor(value, min, max, stops) : '#252b33'
      const normalized = row?.success ? (value - min) / (max - min || 1) : 0
      parts.push(`<rect x="${x + 3}" y="${y + 3}" width="${cellWidth - 6}" height="${cellHeight - 6}" rx="10" fill="${fill}"/>`)
      if (row?.success) {
        const valueClass = normalized < 0.3 ? 'value-dark' : 'value-light'
        parts.push(`<text x="${x + cellWidth / 2}" y="${y + cellHeight / 2 + 6}" text-anchor="middle" class="value ${valueClass}">${escapeXml(format(value, row))}</text>`)
      } else {
        parts.push(
          `<text x="${x + cellWidth / 2}" y="${y + cellHeight / 2 - 3}" text-anchor="middle" class="na muted">N/A</text>`,
          `<text x="${x + cellWidth / 2}" y="${y + cellHeight / 2 + 14}" text-anchor="middle" class="na muted">limit</text>`,
        )
      }
    })
  })
  const legendX = margin.left
  const legendY = height - 61
  parts.push(`<text x="${legendX}" y="${legendY - 12}" class="tick muted">${escapeXml(valueLabel)}</text>`)
  for (let index = 0; index < 180; index += 1) {
    const value = min + ((max - min) * index) / 179
    parts.push(`<rect x="${legendX + index * 4}" y="${legendY}" width="4.5" height="11" fill="${scaleColor(value, min, max, stops)}"/>`)
  }
  parts.push(
    `<text x="${legendX}" y="${legendY + 25}" class="tick muted">${escapeXml(format(min))}</text>`,
    `<text x="${legendX + 720}" y="${legendY + 25}" text-anchor="end" class="tick muted">${escapeXml(format(max))}</text>`,
    '<text x="44" y="' + (height - 13) + '" class="tick muted">Source: same prompt, Qwen-Image 2.1 Turbo Q4_K_M, 8 steps, 250 ms GPU sampling.</text>',
    '</svg>',
  )
  return parts.join('\n')
}

const timeValues = successful.map((row) => row.elapsedMs)
const vramValues = successful.map((row) => row.gpu.usedMaxMB)
await writeFile(
  path.join(chartRoot, 'generation-time-heatmap.svg'),
  heatmapSvg({
    title: 'Generation time by resolution and aspect ratio',
    subtitle: 'End-to-end workbench time, including native generation and any final resize',
    valueLabel: 'Seconds',
    getValue: (row) => row.elapsedMs,
    min: Math.min(...timeValues),
    max: Math.max(...timeValues),
    stops: timeStops,
    format: formatTime,
  }),
)
await writeFile(
  path.join(chartRoot, 'peak-vram-heatmap.svg'),
  heatmapSvg({
    title: 'Peak VRAM by resolution and aspect ratio',
    subtitle: 'RTX 5060 Laptop GPU, 8151 MB total, sampled every 250 ms',
    valueLabel: 'Megabytes',
    getValue: (row) => row.gpu.usedMaxMB,
    min: Math.min(...vramValues),
    max: Math.max(...vramValues),
    stops: vramStops,
    format: (value) => `${Math.round(value)} MB`,
  }),
)

function lineChartSvg({
  title,
  subtitle,
  series,
  xLabels = [],
  xTicks,
  xCount = xLabels.length,
  yMin,
  yMax,
  yStep,
  yUnit,
}) {
  const width = 1320
  const height = 620
  const margin = { top: 120, right: 280, bottom: 80, left: 85 }
  const plotWidth = width - margin.left - margin.right
  const plotHeight = height - margin.top - margin.bottom
  const colors = ['#54d1c9', '#f2a65a', '#8c86e8', '#e85d75', '#8fd694', '#f1d56b']
  const x = (index) => margin.left + (plotWidth * index) / Math.max(1, xCount - 1)
  const y = (value) => margin.top + plotHeight - ((value - yMin) / (yMax - yMin)) * plotHeight
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `<title id="title">${escapeXml(title)}</title>`,
    `<desc id="desc">${escapeXml(subtitle)}</desc>`,
    '<rect width="100%" height="100%" fill="#0e1116"/>',
    '<style>text{font-family:Inter,"Segoe UI",Arial,sans-serif;fill:#f4f7fa}.title{font-size:27px;font-weight:800}.subtitle{font-size:14px;fill:#9ba7b4}.axis{font-size:13px;fill:#9ba7b4}.legend{font-size:14px}.line{fill:none;stroke-width:3.3;stroke-linecap:round;stroke-linejoin:round}</style>',
    `<text x="${margin.left}" y="40" class="title">${escapeXml(title)}</text>`,
    `<text x="${margin.left}" y="68" class="subtitle">${escapeXml(subtitle)}</text>`,
  ]
  for (let value = yMin; value <= yMax + 0.001; value += yStep) {
    parts.push(
      `<line x1="${margin.left}" y1="${y(value)}" x2="${margin.left + plotWidth}" y2="${y(value)}" stroke="#2b333d"/>`,
      `<text x="${margin.left - 13}" y="${y(value) + 5}" text-anchor="end" class="axis">${Math.round(value)}${escapeXml(yUnit)}</text>`,
    )
  }
  const resolvedTicks =
    xTicks ?? xLabels.map((label, index) => ({ index, label }))
  resolvedTicks.forEach(({ index, label }) => {
    parts.push(
      `<line x1="${x(index)}" y1="${margin.top}" x2="${x(index)}" y2="${margin.top + plotHeight}" stroke="#202730"/>`,
      `<text x="${x(index)}" y="${margin.top + plotHeight + 29}" text-anchor="middle" class="axis">${escapeXml(label)}</text>`,
    )
  })
  series.forEach((item, index) => {
    const points = item.values
      .map((value, valueIndex) => `${x(valueIndex)},${y(value)}`)
      .join(' ')
    const color = item.color ?? colors[index % colors.length]
    parts.push(`<polyline class="line" stroke="${color}" points="${points}"/>`)
    item.values.forEach((value, valueIndex) => {
      parts.push(`<circle cx="${x(valueIndex)}" cy="${y(value)}" r="4.5" fill="${color}"/>`)
    })
    const legendY = margin.top + 30 + index * 27
    parts.push(
      `<line x1="${width - margin.right + 24}" y1="${legendY}" x2="${width - margin.right + 58}" y2="${legendY}" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`,
      `<text x="${width - margin.right + 70}" y="${legendY + 5}" class="legend">${escapeXml(item.label)}</text>`,
    )
  })
  parts.push(
    `<text x="${margin.left}" y="${height - 20}" class="subtitle">End-to-end request time. Higher tiers above native safe resolution include a final resize.</text>`,
    '</svg>',
  )
  return parts.join('\n')
}

const selectedRatios = ['1:1', '4:3', '16:9', '9:16', '5:4']
const timeSeries = selectedRatios.map((ratio) => ({
  label: ratio,
  values: resolutions.map((resolution) => {
    const row = matrix.results.find(
      (item) => item.resolution === resolution && item.ratio === ratio,
    )
    return row.elapsedMs / 1000
  }),
}))
await writeFile(
  path.join(chartRoot, 'time-by-resolution.svg'),
  lineChartSvg({
    title: 'Scaling across resolution tiers',
    subtitle: 'Representative ratios from the same 57 successful measurements',
    series: timeSeries,
    xLabels: resolutions,
    yMin: 0,
    yMax: 80,
    yStep: 20,
    yUnit: ' s',
  }),
)

const timelineIds = [
  ['1080P', '1:1', '#54d1c9'],
  ['1080P', '16:9', '#f2a65a'],
  ['2K', '1:1', '#8c86e8'],
  ['2K', '16:9', '#e85d75'],
]
const timelineSeries = timelineIds.map(([resolution, ratio, color]) => {
  const row = matrix.results.find(
    (item) => item.resolution === resolution && item.ratio === ratio,
  )
  const stride = Math.max(1, Math.ceil(row.samples.length / 220))
  return {
    label: `${resolution} ${ratio}`,
    color,
    samples: row.samples
      .filter((_, index) => index % stride === 0)
      .map((sample) => ({
        seconds: sample.atMs / 1000,
        usedMB: sample.usedMB,
      })),
  }
})

function vramTimelineSvg(series) {
  const width = 1320
  const height = 620
  const margin = { top: 120, right: 280, bottom: 80, left: 85 }
  const plotWidth = width - margin.left - margin.right
  const plotHeight = height - margin.top - margin.bottom
  const maxSeconds = Math.max(...series.flatMap((item) => item.samples.map((sample) => sample.seconds)))
  const xMax = Math.ceil(maxSeconds / 10) * 10
  const x = (seconds) => margin.left + (plotWidth * seconds) / xMax
  const y = (value) => margin.top + plotHeight - (value / 8000) * plotHeight
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    '<title id="title">Real-time VRAM during representative generations</title>',
    '<desc id="desc">VRAM usage sampled every 250 milliseconds over wall-clock request time.</desc>',
    '<rect width="100%" height="100%" fill="#0e1116"/>',
    '<style>text{font-family:Inter,"Segoe UI",Arial,sans-serif;fill:#f4f7fa}.title{font-size:27px;font-weight:800}.subtitle{font-size:14px;fill:#9ba7b4}.axis{font-size:13px;fill:#9ba7b4}.legend{font-size:14px}.line{fill:none;stroke-width:3.1;stroke-linecap:round;stroke-linejoin:round}</style>',
    `<text x="${margin.left}" y="40" class="title">Real-time VRAM during representative generations</text>`,
    `<text x="${margin.left}" y="68" class="subtitle">Every 250 ms over real wall-clock request time; curves end when each request finishes</text>`,
  ]
  for (let value = 0; value <= 8000; value += 2000) {
    parts.push(
      `<line x1="${margin.left}" y1="${y(value)}" x2="${margin.left + plotWidth}" y2="${y(value)}" stroke="#2b333d"/>`,
      `<text x="${margin.left - 13}" y="${y(value) + 5}" text-anchor="end" class="axis">${value} MB</text>`,
    )
  }
  for (let seconds = 0; seconds <= xMax; seconds += 10) {
    parts.push(
      `<line x1="${x(seconds)}" y1="${margin.top}" x2="${x(seconds)}" y2="${margin.top + plotHeight}" stroke="#202730"/>`,
      `<text x="${x(seconds)}" y="${margin.top + plotHeight + 29}" text-anchor="middle" class="axis">${seconds}s</text>`,
    )
  }
  series.forEach((item, index) => {
    const points = item.samples
      .map((sample) => `${x(sample.seconds)},${y(sample.usedMB)}`)
      .join(' ')
    parts.push(`<polyline class="line" stroke="${item.color}" points="${points}"/>`)
    const legendY = margin.top + 30 + index * 27
    parts.push(
      `<line x1="${width - margin.right + 24}" y1="${legendY}" x2="${width - margin.right + 58}" y2="${legendY}" stroke="${item.color}" stroke-width="4" stroke-linecap="round"/>`,
      `<text x="${width - margin.right + 70}" y="${legendY + 5}" class="legend">${escapeXml(item.label)}</text>`,
    )
  })
  parts.push(
    `<text x="${margin.left}" y="${height - 20}" class="subtitle">Dips are expected with CPU offload and VAE/weight residency switches.</text>`,
    '</svg>',
  )
  return parts.join('\n')
}

await writeFile(path.join(chartRoot, 'vram-timeline.svg'), vramTimelineSvg(timelineSeries))

const metrics = {}
for (const resolution of resolutions) {
  const rows = successful.filter((row) => row.resolution === resolution)
  const times = rows.map((row) => row.elapsedMs / 1000)
  const vrams = rows.map((row) => row.gpu.usedMaxMB)
  metrics[resolution] = {
    tests: rows.length,
    timeMinSeconds: Math.min(...times),
    timeMeanSeconds: times.reduce((sum, value) => sum + value, 0) / times.length,
    timeMaxSeconds: Math.max(...times),
    vramMinPeakMB: Math.min(...vrams),
    vramMeanPeakMB: vrams.reduce((sum, value) => sum + value, 0) / vrams.length,
    vramMaxPeakMB: Math.max(...vrams),
  }
}
await writeFile(path.join(resultRoot, 'metrics.json'), JSON.stringify(metrics, null, 2))
console.log(`Generated charts and metrics in ${resultRoot}`)
