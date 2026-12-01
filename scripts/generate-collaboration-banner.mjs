import { readFile, writeFile } from 'node:fs/promises'

const serviceUrl = 'http://127.0.0.1:8316'
const studioPath =
  'C:/Users/LaoXie/Desktop/谢清宇工作室/01_品牌视觉/XieqingyuProgramStudio_横幅_白底.png'
const qwenPath = 'assets/qwen-image-logo.png'
const outputPath =
  'assets/qwen-image-2-1-xieqingyu-studio-collaboration-ai.png'

// 两张参考图分别约束左侧工作室品牌与右侧千问品牌。
const [studio, qwen] = await Promise.all([
  readFile(studioPath),
  readFile(qwenPath),
])
const form = new FormData()
form.append(
  'prompt',
  "Create a polished horizontal co-brand collaboration lockup on a clean white background with generous margins. On the left, faithfully reproduce the supplied Xieqingyu Program Studio banner logo, including the black abstract geometric X mark and both wordmarks '谢清宇工作室' and 'XIEQINGYU PROGRAM STUDIO'. The X mark must have NO colored diagonal line or seam inside it; keep only the thin blue underline beneath the English wordmark. In the center, place one clean thin vertical neutral-gray divider. On the right, faithfully reproduce the supplied Qwen-Image-2.1 logo in its official purple-violet. Keep all logos crisp, aligned on one horizontal axis, with balanced spacing. Do not add any other text, icons, decorations, borders, gradients, or background elements. Flat vector-style clean logo sheet, 3.2:1 ultra-wide composition.",
)
form.append(
  'negative_prompt',
  'extra text, misspelled Chinese, warped letters, duplicate logos, colored diagonal line inside the studio mark, stripe through X, vertical stripe through text, noise, clutter, border, gradient background, decorative icons',
)
form.append('size', '2048x640')
form.append('strength', '0.55')
form.append('image[]', new Blob([studio], { type: 'image/png' }), 'studio-banner.png')
form.append('image[]', new Blob([qwen], { type: 'image/png' }), 'qwen-image-logo.png')

const started = Date.now()
const response = await fetch(`${serviceUrl}/api/generate`, {
  method: 'POST',
  body: form,
})
const body = await response.json().catch(async () => ({
  error: { message: await response.text() },
}))
if (!response.ok) {
  throw new Error(`HTTP ${response.status}: ${JSON.stringify(body)}`)
}

let bytes
if (body.image?.url) {
  const imageResponse = await fetch(new URL(body.image.url, serviceUrl))
  if (!imageResponse.ok) {
    throw new Error(`下载生成图片失败：HTTP ${imageResponse.status}`)
  }
  bytes = Buffer.from(await imageResponse.arrayBuffer())
} else {
  const base64 =
    body.data?.[0]?.b64_json ??
    body.images?.[0]?.b64_json ??
    body.images?.[0] ??
    body.image
  if (typeof base64 !== 'string') {
    throw new Error(`响应中没有可读取的图片：${JSON.stringify(body).slice(0, 1000)}`)
  }
  bytes = Buffer.from(
    base64.replace(/^data:image\/png;base64,/, ''),
    'base64',
  )
}
await writeFile(outputPath, bytes)
console.log(
  JSON.stringify(
    {
      outputPath,
      bytes: bytes.length,
      elapsedSeconds: ((Date.now() - started) / 1000).toFixed(1),
    },
    null,
    2,
  ),
)
