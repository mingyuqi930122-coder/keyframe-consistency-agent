# n8n Workflow Runbook

## Purpose

这个工作流用于批量生成 20 张关键帧图片，并把“角色一致性”做成生产线中的硬约束，而不是靠人工逐张修 Prompt。

## Trigger

- 默认触发器：`Manual Trigger`
- 演示方式：在 n8n 中手动执行一次
- 后续可改：`Webhook Trigger` 或 `Schedule Trigger`

## Inputs

在 `Set Global Config` 节点里配置：

- `character_name`
- `reference_image`
- `visual_style`
- `global_negative_rules`
- `seed_lock`

在 `Build Frame Jobs` 节点里维护 20 张图的场景矩阵。

## Outputs

输出分三类：

1. `Approved Frame`
   通过质检的 frame 记录
2. `Review Queue Item`
   超过重试次数仍不通过的 frame
3. `Build Delivery Summary`
   整个批次的汇总结果

## Node Design

1. `Manual Trigger`
   手动启动工作流
2. `Set Global Config`
   注入角色主设、参考图、全局风格、负面约束
3. `Build Frame Jobs`
   生成 20 个 frame job
4. `Split In Batches`
   逐张处理，避免一次并发 20 张难以回溯
5. `OpenAI Prompt Pack`
   基于统一 System Prompt 思路组装每一帧 Prompt
6. `Normalize Prompt Pack`
   把 LLM 输出整理成稳定字段
7. `ComfyUI Render`
   调图像工作流生成 1680x1680 图片
8. `OpenAI QA Review`
   做一致性和低 AI 感质检
9. `Normalize QA`
   标准化 QA 结果
10. `QA Pass?`
   判断是否通过
11. `Approved Frame`
   写入通过结果
12. `Retry Available?`
   判断是否允许再试
13. `Prepare Retry`
   保留角色锚点，仅增强负面约束并重试
14. `Review Queue Item`
   连续失败的帧进入人工复核队列
15. `Build Delivery Summary`
   汇总本次 run 的结果

## Idempotency

- 批次级唯一键：`run_id`
- 帧级唯一键：`frame_id`
- 安全重跑方式：只重新生成失败帧，不改动已通过帧

## Retry Policy

- 默认每帧最多重试 2 次
- 重试时不允许改动角色锚点
- 重试只允许修改：
  - `global_negative_rules`
  - `retry_hint`
  - 局部镜头和场景描述细节

## Credentials

不要把密钥直接写在节点中，统一使用环境变量：

- `OPENAI_API_KEY`
- `COMFYUI_WEBHOOK_URL`

## How To Demo

1. 在 n8n 中导入 [n8n-workflow.json](/Users/mingyuqi/Documents/codex/agent-builds/keyframe-consistency-agent/n8n-workflow.json)
2. 修改 `Set Global Config` 节点中的人物参考图和风格
3. 修改 `ComfyUI Render` 节点中的目标地址
4. 点击 `Execute Workflow`
5. 截图以下几个节点用于交付：
   - `Build Frame Jobs`
   - `OpenAI Prompt Pack`
   - `QA Pass?`
   - `Build Delivery Summary`

## Stop-The-Line Conditions

出现以下任一情况，应停止批量生成并转人工复核：

- 同一角色出现明显变脸
- 发型、服饰主设定发生漂移
- 肢体错误连续出现
- 5 个场景之间差异不明显
- 整体画面 AI 感过强

## Interview Framing

你可以这样讲：

“我没有把这题做成 20 次独立出图，而是做成一条可回放的生产线。n8n 负责编排，OpenAI 负责统一 Prompt 模板和 QA，ComfyUI 负责角色一致性和最终出图。这样一致性是流程保证出来的，不是靠手工运气。” 
