# 角色一致性出图工作台

这是一个面向面试题的可运行产品原型。

用户上传一张角色参考图后，只需要填写 `5 个场景` 和 `5 类服装`，系统会：

1. 先生成 5 条详细提示词
2. 再走参考图生图链路
3. 分批产出 20 张保持角色一致性的图片

这个版本重点验证了三件事：
- 角色一致性控制
- Prompt 模板化生成
- 产品化工作台体验

## 你可以直接体验什么

- 上传角色图
- 选择风格：`三维卡通` / `动漫风`
- 生成 5 条详细提示词
- 基于参考图继续生成最终图片
- 查看大图
- 单张下载
- 批量下载全部图片

## 技术结构

这个项目现在是一个前后端一体的 Node 应用：

- `agent-console.html`
- `agent-console.css`
- `agent-console.js`
- `server.js`

其中：
- 前端负责交互、提示词展示、状态展示、图片预览与下载
- 后端负责调用通义千问文本模型和参考图生图接口

## 本地运行

```bash
npm install
HOST=0.0.0.0 DASHSCOPE_API_KEY=你的Key npm start
```

启动后打开：

```text
http://localhost:8787
```

## 环境变量

至少需要：

- `DASHSCOPE_API_KEY`

可选：

- `DASHSCOPE_TEXT_MODEL`
- `DASHSCOPE_IMAGE_MODEL`
- `DASHSCOPE_REFERENCE_IMAGE_MODEL`

## 部署建议

最推荐直接部署成线上链接给面试官体验，而不是只交本地文件。

推荐平台：
- Render
- Railway

原因：
- 支持 Node / Express
- 可以安全保存服务端 API Key
- 面试官打开链接就能直接体验完整流程

## Render 快速部署

这个仓库已经可以直接部署到 Render。

你只需要：

1. 把项目推到 GitHub
2. 在 Render 新建 Web Service
3. 连接 GitHub 仓库
4. 配置环境变量 `DASHSCOPE_API_KEY`
5. 部署完成后，直接打开服务根链接

如果你使用仓库里的 `render.yaml`，会更省事。

## 目录说明

- `agent-console.html`：主页面
- `agent-console.css`：页面样式
- `agent-console.js`：前端逻辑
- `server.js`：服务端接口
- `DEPLOY.md`：上线说明
- `system_prompt.md`：Prompt 策略原稿
- `user_prompt_template.md`：Prompt 模板原稿
- `scene_matrix.json`：场景变量配置
- `workflow-config.json`：工作流配置

## 面试时可以怎么讲

一句话版本：

> 这是一个“角色一致性出图工作台”。我把上传角色图、Prompt 模板、场景变量、参考图生图、状态反馈和结果下载，封装成了一个可直接体验的产品。

你可以重点讲这 4 点：

1. `角色锁定`
   上传图是唯一角色来源，后续图片都围绕这个参考图生成。

2. `Prompt 模板化`
   用户只改变量部分，固定规则由系统统一控制。

3. `图生图而不是纯文生图`
   这样更符合题目里对角色一致性的要求。

4. `产品化交互`
   不是只给 prompt 或脚本，而是做成了可使用、可预览、可下载的界面。
