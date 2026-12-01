# 千问图像 2.1 官方能力说明

资料快照获取于 2026 年 12 月 2 日：

- 官方仓库：<https://github.com/QwenLM/Qwen-Image-2.1>
- 官方说明文档：<https://github.com/QwenLM/Qwen-Image-2.1/blob/main/README.md>
- Turbo 模型卡：<https://huggingface.co/Qwen/Qwen-Image-2.1-Turbo>
- 官方博客：<https://qwen.ai/blog?id=qwen-image-2.1>

## 模型与架构

官方发布说明将其描述为统一的文生图和图像编辑模型，包含 7B 视觉生成组件、32 层单流 DiT、Qwen3-VL 8B 文本编码器，以及采用 16 倍空间压缩的 64 通道 RGBA VAE。模型使用混合粒度注意力和前缀 KV 缓存复用。

Turbo 检查点面向 8 步去噪，默认 CFG 为 1。应使用检查点自带的调度，不要把 Turbo 当作传统的 40 步模型。

## 官方能力

- 原生透明和常规 RGBA 生成。
- 单参考图与多参考图编辑。
- 官方编辑流程最多支持 10 张参考图。
- 通过圆圈、手绘标注或蒙版进行局部编辑。
- 官方展示中人像与产品一致性较好。
- 相比上一代改善文字排版、人像光线和细节纹理。
- 文生图和图像编辑均可选官方提示词改写检查点。

官方推荐的原生 2K 画面尺寸：

| 比例 | 尺寸 |
| --- | --- |
| 1:1 | 2048×2048 |
| 4:3 | 2400×1792 |
| 3:4 | 1792×2400 |
| 3:2 | 2528×1696 |
| 2:3 | 1696×2528 |
| 16:9 | 2752×1536 |
| 9:16 | 1536×2752 |

## 官方视觉证据

官方仓库展示了原生透明、多参考组合、圈选局部编辑、人像与产品一致性、文字渲染、全景和分镜能力。

![千问图像官方示例](https://qianwen-res.oss-cn-beijing.aliyuncs.com/Qwen-Image/image2.1/images/example-01.png)

![官方多参考图示例](https://qianwen-res.oss-cn-beijing.aliyuncs.com/Qwen-Image/image2.1/images/example-15.png)

![官方局部编辑示例](https://qianwen-res.oss-cn-beijing.aliyuncs.com/Qwen-Image/image2.1/images/example-18.png)

![官方文字渲染示例](https://qianwen-res.oss-cn-beijing.aliyuncs.com/Qwen-Image/image2.1/images/example-43.png)

这些图片来自官方来源，不是本地模型输出。仓库首页也保留了对应图片副本，使用时须遵守千问研究许可。

## 本集成补充的能力

- 可重复执行的智能体流程，用于选择文生图或图生图。
- 明确的 0.40 / 0.55 / 0.75 / 自定义参考图重绘档位。
- 防止照片参考意外变成漫画或插画风格的规则。
- 清楚区分原生分辨率与后处理缩放的高分辨率契约。
- 输出核验规则和破坏性操作保护。
- 面向 8 GB GGUF 部署的可复现脚本、原始耗时与显存数据和图表。

## 本集成没有增加什么

- 没有修改官方模型架构或训练。
- 没有把 8 GB 量化部署等同于完整精度的数据中心部署。
- 没有实现官方 10 参考图编辑、蒙版、原生 RGBA 或提示词改写；除非实际部署的工作台单独提供了这些功能。
