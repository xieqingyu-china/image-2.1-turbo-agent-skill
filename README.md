<p align="center">
  <img src="./assets/xieqingyu-program-studio-latest.svg" width="180" alt="谢清宇工作室最新版标志">
</p>

<p align="center">
  <a href="https://github.com/QwenLM/Qwen-Image-2.1"><img src="https://img.shields.io/badge/模型-Qwen--Image_2.1_Turbo-2F6BFF?style=for-the-badge" alt="千问图像 2.1 Turbo"></a>
  <a href="./SKILL.md"><img src="https://img.shields.io/badge/技能-通用智能体技能-0E1116?style=for-the-badge" alt="通用智能体技能"></a>
  <a href="./benchmark-results/summary.md"><img src="https://img.shields.io/badge/实测-57_组成功-2F6BFF?style=for-the-badge" alt="57 组实测成功"></a>
  <a href="./references/benchmarks.md"><img src="https://img.shields.io/badge/设备-RTX_5060_Laptop_8_GB-0E1116?style=for-the-badge" alt="RTX 5060 笔记本显卡 8 GB"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/原创代码-MIT-2F6BFF?style=for-the-badge" alt="原创代码采用 MIT 许可"></a>
  <a href="./NOTICE.md"><img src="https://img.shields.io/badge/模型材料-千问研究许可-0E1116?style=for-the-badge" alt="模型材料采用千问研究许可"></a>
</p>

<p align="center">
  <img src="./assets/qwen-image-logo.png" width="240" alt="千问图像标志">
  <br>
  <sub>本项目为独立本地集成，不是千问官方推理仓库，也不分发模型权重。</sub>
</p>

# 千问图像 2.1 Turbo 本地智能体技能

一套面向 **千问图像 2.1 Turbo** 本地工作台的可复现技能，专门解决消费级显卡上的文生图、图生图和参考图编辑问题。它重点约束四件事：照片参考被意外画成漫画、人物或产品发生身份漂移、重绘强度不可控，以及把后处理放大的大图误认成模型原生细节。

仓库包含技能说明、操作手册、官方能力核验、基准脚本、60 组实测矩阵和图表，可以直接交给新的智能体使用，也可以作为本地量化部署的验收资料。

> **成果来源**：本成果的起点来自谢清宇与 AI 助手围绕真实工作台持续讨论、调试和逐轮实测后形成的结论。通用技能、复现脚本和文档是在这些讨论与数据基础上共同整理完成。

## 顶部图片素材

下面四张图片来自千问官方仓库，分别用于说明原生透明画布、多参考图编辑、圈选局部编辑和文字渲染能力。图片只用于展示官方模型能力，不代表当前 8 GB 本地工作台已经开放全部功能。

<p align="center">
  <img src="./assets/official-example-04.png" width="92%" alt="千问图像原生透明画布示例">
  <br>
  <sub>原生透明画布与主体提取</sub>
</p>
<p align="center">
  <img src="./assets/official-example-15.png" width="31%" alt="千问图像多参考图编辑示例">
  <img src="./assets/official-example-18.png" width="31%" alt="千问图像圈选局部编辑示例">
  <img src="./assets/official-example-43.png" width="31%" alt="千问图像文字渲染示例">
  <br>
  <sub>多参考图编辑 · 圈选局部编辑 · 文字渲染</sub>
</p>
<p align="center"><sub>素材来源：QwenLM/Qwen-Image-2.1 官方仓库及其官方图片资源。使用和再分发须遵守千问研究许可。</sub></p>

## 为什么需要这套技能

测试中的本地图生图接口曾使用约 **0.75** 的隐式重绘强度。即使提示词要求“真实照片”，高重绘强度仍可能把摄影参考变成光滑、插画化或漫画化的画面。文生图没有这个隐式参考强度，因此同一套画面描述在文生图里往往更稳定。

本技能把这项取舍改成显式参数：

| 参考图档位 | 重绘强度 | 适用场景 |
| --- | ---: | --- |
| 保留原片 | **0.40** | 摄影、人物身份、产品、建筑和严格构图 |
| 平衡 | **0.55** | 默认档；保留主体结构，同时允许明确修改 |
| 风格化 | **0.75** | 有意的插画、漫画或强重绘 |
| 自定义 | **0.25–0.85** | 仅在用户明确要求中间数值时使用 |

技能还会约束提示词结构、原生分辨率与放大分辨率、输出核验、服务检查以及“最近生成”的删除行为。

## 官方模型能力

千问图像 2.1 官方发布说明将其描述为统一的文生图和图像编辑模型，主要能力包括：

- 7B 视觉生成组件和 32 层单流 DiT。
- Qwen3-VL 8B 文本编码器和 64 通道 RGBA VAE，采用 16 倍空间压缩。
- Turbo 检查点面向 8 步去噪，默认 CFG 为 1。
- 原生透明 RGBA 生成和主体提取。
- 官方编辑流程最多支持 10 张参考图。
- 支持圆圈标记、手绘标注和蒙版引导的局部编辑。
- 人像和产品一致性、文字渲染、全景与分镜能力。
- 文生图和图片编辑可选官方提示词改写检查点。

官方原生 2K 示例尺寸包括：1:1 为 2048×2048，4:3 为 2400×1792，3:2 为 2528×1696，16:9 为 2752×1536。完整来源核验见[官方能力说明](references/official-capabilities.md)。

## 本技能补充了什么

这是一套 **8 GB 显存的量化部署规范**，不能替代官方完整推理流程。

| 能力 | 官方模型 | 本机已验证工作台 |
| --- | --- | --- |
| 文生图 | 支持 | 支持 |
| 图生图 | 支持 | 支持 |
| 参考图数量 | 最多 10 张 | 最多 4 张 |
| 重绘强度 | 由推理流程决定 | 明确提供 0.40 / 0.55 / 0.75 / 自定义 |
| 原生透明输出 | 支持 | 当前工作台未开放 |
| 蒙版与局部编辑 | 支持 | 当前工作台未开放 |
| 提示词改写 | 官方检查点 | 当前工作台未集成 |
| 原生画布 | 官方推荐 2K | 原生安全上限约 250 万像素，更大画面会放大 |
| 权重 | 官方完整检查点 | Q4_K_M GGUF 和量化文本编码器 |

它能防止新智能体把放大后的画布说成原生细节、在需要保真的照片编辑里误用 0.75 风格化档位，或者把本地尚未开放的功能写成“已经支持”。

## 本机实测环境

实测于 **2026 年 12 月 2 日**在这台电脑上完成。

| 组件 | 配置 |
| --- | --- |
| 电脑 | 机械革命极光系列，`DESKTOP-L58LUEF` |
| 操作系统 | Windows 10 专业版 22H2，版本号 19045，64 位 |
| 处理器 | 第 13 代英特尔酷睿 i7-13700HX，16 核 24 线程 |
| 内存 | 15.7 GB 可用 |
| 显卡 | NVIDIA GeForce RTX 5060 笔记本显卡，8151 MB |
| 驱动 | 621.24 |
| 运行时 | Node.js v26.13.1 |
| 采样 | 8 步、CFG 1、Euler、Turbo Sigma 调度 |
| 显存策略 | CPU 卸载，最大显存 6.5 GB，512×512 VAE 分块 |

### 测试方法

- 5 档分辨率 × 12 种画面比例，共 **60 个组合**。
- 57 个组合成功，3 个组合超过工作台限制。
- 先用一个 768×768 请求完成冷启动预热，再逐项顺序生成。
- 每个组合使用同一提示词和同一模型参数。
- 每 250 毫秒通过 `nvidia-smi` 采样真实显存、GPU 利用率和温度。
- 耗时包含模型生成和最终高分辨率缩放。

### 分辨率结果

| 分辨率档位 | 成功数 | 耗时范围 | 平均耗时 | 峰值显存范围 | 平均峰值显存 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 768 | 12/12 | 15.4–35.9 秒 | 24.7 秒 | 5947–7068 MB | 6396 MB |
| 720P | 12/12 | 14.9–30.5 秒 | 21.1 秒 | 5788–6867 MB | 6109 MB |
| 1080P | 12/12 | 28.9–57.0 秒 | 45.0 秒 | 6516–7037 MB | 6786 MB |
| 2K | 12/12 | 43.9–67.9 秒 | 60.4 秒 | 6785–7072 MB | 6978 MB |
| 4K | 9/12 | 59.6–67.1 秒 | 64.6 秒 | 6965–7090 MB | 7048 MB |

冷启动耗时 **24.2 秒**，GPU 温度最高采样值 **84.9°C**。全局显存峰值 **7090 MB**，出现在 4K 3:4。4K 21:9、2:1 和 1:2 因任一边超过 4096 像素或总面积超过 840 万像素，被当前工作台拒绝。

![生成耗时热力图](benchmark-results/charts/generation-time-heatmap.svg)

![显存峰值热力图](benchmark-results/charts/peak-vram-heatmap.svg)

![不同分辨率的耗时增长曲线](benchmark-results/charts/time-by-resolution.svg)

![代表性任务的实时显存曲线](benchmark-results/charts/vram-timeline.svg)

完整 60 行数据见[实测汇总](benchmark-results/summary.md)。原始采样、CSV 和机器可读元数据见[基准结果目录](benchmark-results)。

## 必须讲清的分辨率规则

当前工作台接受每条边 384–4096 像素、总面积不超过 840 万像素的画布，但原生生成上限约为 **250 万像素**。

例如：

- 4K 16:9 请求输出 3840×2160 PNG，但本次运行实际先按 2048×1152 生成，再缩放到目标尺寸。
- 4K 1:1 请求 2160×2160，但本次运行实际先按 1568×1568 生成，再缩放。
- 2560×1600 壁纸如果超过原生安全像素预算，也遵循同一规则。

这样可以得到用户要求的文件尺寸，但不能声称画面包含模型原生 4K 细节。

## 快速开始

1. 把仓库中的技能目录放进智能体技能目录。Codex 在 Windows 上可使用：

   ```text
   C:\Users\<用户名>\.codex\skills\local-qwen-image-workbench
   ```

2. 确认本地工作台可用。默认地址为 `http://127.0.0.1:8316/`，地址不同则设置 `QWEN_IMAGE_WORKBENCH_URL`。

3. 向智能体提出图片任务，例如：

   > 编辑这张产品照片，保持产品几何结构、材质和自然棚拍光线，把背景换成湿润石板。使用“保留原片”档位。

4. 智能体应选择 0.40、发送参考图、核验返回的 PNG，并明确说明是否发生了后处理放大。

## 接口示例

### 文生图

```json
{
  "model": "qwen-image-2.1-turbo",
  "prompt": "暮色中的湖边木屋，安静的电影感摄影画面",
  "negative_prompt": "",
  "n": 1,
  "size": "1536x1024",
  "response_format": "b64_json"
}
```

### 图生图

向 `POST /api/generate` 发送 `multipart/form-data`，字段如下：

- `prompt`：提示词。
- `size`：目标尺寸。
- `strength`：0.40、0.55、0.75，或用户明确指定的自定义值。
- `image[]`：1–4 张参考图。

精确字段、生命周期和排错方法见[接口与故障处理](references/operations.md)。

## 复现实测

工作台启动后运行：

```bash
node scripts/benchmark-qwen-image.mjs
node scripts/generate-benchmark-charts.mjs
```

脚本会把 JSON 矩阵、CSV、Markdown 汇总、每个组合的原始采样和 SVG 图表写到 `benchmark-results/`。完整流程包含 57 次顺序生成和一次预热，因此需要较长时间；测试刻意保持单请求串行，确保耗时和显存数据可比。

## 仓库结构

```text
.
├── assets/                 品牌标志和千问官方图片素材
├── SKILL.md                给智能体读取的技能说明
├── references/
│   ├── benchmarks.md       实测方法和解释
│   ├── official-capabilities.md
│   └── operations.md       接口、生命周期和排错
├── scripts/
│   ├── benchmark-qwen-image.mjs
│   └── generate-benchmark-charts.mjs
└── benchmark-results/
    ├── benchmark.csv
    ├── matrix.json
    ├── summary.md
    ├── charts/
    └── raw/
```

## 来源与许可

千问图像 2.1 的官方文档和示例图由千问 / 通义团队创作。本仓库的原创代码和实测数据采用 MIT 许可；模型权重及千问材料继续适用 **千问研究许可协议**，当前公开条款为非商业研究用途。商业使用前请阅读[第三方声明](NOTICE.md)和[官方许可](https://github.com/QwenLM/Qwen-Image-2.1/blob/main/LICENSE)。

如果后续要做商业项目，请先单独确认模型权重、官方图片素材和品牌名称的授权范围，不要只依据本仓库的 MIT 许可。
