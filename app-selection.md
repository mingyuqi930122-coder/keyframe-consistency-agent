# 应用选型建议

## 我建议你用什么做

如果你是为了这道题拿高分，我建议主方案用：

1. `n8n` 做 Agent 编排
2. `OpenAI Responses API` 做提示词生成、变量补全、质检文案
3. `ComfyUI + FLUX` 做最终出图
4. `Figma` 做流程图、工作流截图整理、交付排版

这是因为这道题考的是“控制力 + 一致性 + 产品化思维”，而不是只拼一次性出图效果。

## 为什么是这套

### 1. n8n

适合把这题讲成真正的产品工作流，因为它天然适合：

- 批量跑 20 个 frame job
- 节点化展示逻辑，方便截图交作业
- 接 LLM、Webhook、图像服务都很方便

### 2. OpenAI Responses API

适合做“统一 Prompt 模板 + 自动变量改写”这件事：

- 可以稳定产出结构化文本
- 非常适合做 `System Prompt + User Prompt` 分层
- 可以顺带生成质检清单和失败重试建议

### 3. ComfyUI + FLUX

这题最难的是“同一个主角在 20 张图里不漂移”。

所以真正决定上限的不是 Agent 平台，而是出图链路是否可控。`ComfyUI` 的优势是：

- 可以把角色参考图作为稳定条件输入
- 可以加人像一致性模块、姿态控制、局部重绘
- 可以把失败图片只重修局部，不必整张推倒

### 4. Figma

Figma 很适合补齐这题最后的产品化表达：

- 流程图
- 工作流截图排版
- 20 张图的拼版展示
- Prompt 和逻辑说明整理

## 两套落地方案

### A. 最高分方案

- 编排：`n8n`
- LLM：`OpenAI Responses API`
- 出图：`ComfyUI + FLUX`
- 排版：`Figma`

适合你想突出：

- 控制力
- 一致性
- 可扩展性
- 工业化流程

### B. 最快交作业方案

- 编排：`Dify` 或 `Coze`
- LLM：平台内模型或 OpenAI
- 出图：`OpenAI Images API`
- 排版：`Figma`

适合你想突出：

- 快速搭建
- 可演示性
- Agent 产品感觉

但这套的一致性通常弱于 `ComfyUI` 方案。

## 你在汇报里可以直接说的结论

“我把任务拆成了三层：Agent 负责任务编排，LLM 负责统一 Prompt 模板和变量控制，ComfyUI 负责把角色一致性做成硬约束。这样 20 张图不是 20 次随机生成，而是一条可复用、可回放、可质检的生产线。”

## 官方链接

- n8n: https://n8n.io/
- Dify: https://docs.dify.ai/
- OpenAI Images API: https://platform.openai.com/docs/guides/image-generation
- OpenAI Responses API: https://platform.openai.com/docs/guides/responses-vs-chat-completions
- ComfyUI: https://github.com/comfyanonymous/ComfyUI
- FLUX: https://docs.bfl.ai/
- Figma: https://www.figma.com/
