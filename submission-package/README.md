# Agent 作业提交包

这套提交包按题目要求组织，目标是同时体现：

- 自动化完成 20 张图的能力
- 主角一致性控制
- 场景显著差异化
- 产品化封装思维

## 交付结构

1. `01-final-images/`
   放 20 张最终成品图，分辨率统一为 `1680x1680`
2. `02-system-prompt.md`
   最终 System Prompt
3. `03-user-prompt-template.md`
   最终 User Prompt 模板
4. `04-scene-matrix.json`
   20 帧场景变量配置
5. `05-workflow-config.json`
   Agent 工作流配置
6. `06-n8n-workflow.json`
   主工作流 JSON
7. `07-logic-flow.md`
   工作流逻辑说明与导图
8. `08-agent-console/`
   前端产品化控制台
9. `09-liblib-comfy-template.json`
   Liblib / ComfyUI 出图模板

## 推荐提交方式

把这套内容打包成一个文件夹提交。核心表达顺序建议是：

1. 先看 `08-agent-console/`
2. 再看 `02-system-prompt.md` 和 `03-user-prompt-template.md`
3. 再看 `04-scene-matrix.json` 和 `06-n8n-workflow.json`
4. 最后看 `01-final-images/`

## 当前状态

已经完成：

- Prompt 模板
- 场景矩阵
- 主工作流 JSON
- 前端产品化原型
- Liblib 出图模板尝试版

尚未在当前环境直接完成：

- 20 张最终成品图生成

原因：

- 当前会话没有可直接调用的图像生成工具或你指定的 `nanobanana` 模型能力
- 因此这部分需要你在可用的图像平台上执行出图

## 你在汇报里可以这样说

“我把任务拆成了三层：上层是可视化 Agent 控制台，中层是统一 Prompt 与场景变量工作流，下层是图像生成执行链路。这样它不是一次性拼 Prompt，而是一个可复用的关键帧生产系统。”
