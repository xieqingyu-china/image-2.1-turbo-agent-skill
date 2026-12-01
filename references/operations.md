# 工作台操作与故障处理

## 健康检查与生命周期

检查服务：

```powershell
Invoke-RestMethod "$env:QWEN_IMAGE_WORKBENCH_URL/health"
```

未设置环境变量时，使用 `http://127.0.0.1:8316`。

健康但空闲的服务可能返回 `running: false`。这表示引擎已经卸载，下一次请求会按需加载，不代表服务故障。

已验证的 Windows 服务是计划任务 `QwenImage21TurboService`。换到其他电脑时，应先查明实际服务入口，不要直接套用这个任务名。

## 文生图接口

```text
POST /v1/images/generations
Content-Type: application/json
```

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

已验证响应在 `data[0].b64_json` 中返回 PNG。

## 图生图接口

```text
POST /api/generate
Content-Type: multipart/form-data
```

字段：

- `prompt`：必填。
- `size`：例如 `1024x640`、`1024x1024` 或 `1536x1024`。
- `strength`：存在参考图时，实际必须提供。
- `image[]`：1–4 张 PNG、JPEG、WebP 或 GIF；已验证服务限制每张最大 12 MB。

接近原图用 0.40，平衡编辑用 0.55，有意风格化用 0.75；只有用户要求时才在 0.25–0.85 内使用自定义值。

## 分辨率计算

已验证服务接受每条边 384–4096 像素、最多 840 万像素的输出。

内部原生画布按以下规则计算：

```text
scale = min(
  1,
  2048 / max(targetWidth, targetHeight),
  sqrt(2_500_000 / (targetWidth * targetHeight))
)

nativeWidth  = round(targetWidth  * scale / 32) * 32
nativeHeight = round(targetHeight * scale / 32) * 32
```

如果计算后的尺寸与目标不同，最终再缩放到用户请求的画布。

## 已验证的本地模型栈

- 视觉扩散模型：`qwen-image-2.1-turbo-Q4_K_M.gguf`
- 文本编码器：`Qwen3-VL-8B-Instruct-UD-Q4_K_XL.gguf`
- 视觉投影器：`mmproj-F16.gguf`
- VAE：`qwen_image_2.1_vae_bf16.safetensors`
- 运行时：`sd-server.exe` / 兼容 stable-diffusion.cpp 的接口
- 采样：8 步、CFG 1、Euler、Turbo Sigma 调度
- 显存策略：CPU 卸载、`--max-vram 6.5`、512×512 VAE 分块

## 最近生成目录

已验证的生成记录位于：

```text
%LOCALAPPDATA%\Qwen-Image-2.1-Turbo\output\gallery
```

只有符合生成文件命名规则的条目可以删除。清理历史时，不得删除参考源图、模型文件或其他用户资产。

## 故障处理

- 空闲卸载后的第一次请求会更慢，因为需要重新加载模型。
- 重启服务前先确认 `busy: false`。
- 高分辨率请求失败后，先用更安全的原生尺寸重试一次，再考虑修改显存限制。
- 如果持续爆显存，降低请求面积、保持 VAE 分块，并确认其他程序没有占用显卡。
- 如果结果出现漫画或喷绘感，降低参考图重绘强度，并删除互相冲突的风格描述。
- 如果编辑幅度太小，不要立即跳到 0.75；先简化场景并强化“只改哪里”的指令。

生成耗时和显存限制见[本地基准测试](benchmarks.md)。
