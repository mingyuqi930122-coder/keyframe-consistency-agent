# 上线交付建议

## 最推荐的交付方式

直接交付一个可访问链接，而不是只交本地文件。

原因：
- 面试官可以直接体验上传角色图、生成提示词、生成图片的完整流程
- 你的“产品化思维”会比静态稿更有说服力
- 当前项目已经是前后端一体的 Node 服务，更适合直接部署成一个 Web Service

## 当前项目的上线结构

这个项目现在已经支持：
- Express 同时提供前端静态页面
- `/api/generate-prompts`
- `/api/generate`
- `/api/run-status`
- 根路径 `/` 直接打开 `agent-console.html`

也就是说，部署后只需要打开服务根链接即可体验。

## 推荐平台

优先推荐：
- Render
- Railway

原因：
- 更适合直接部署 Node/Express 服务
- 可以安全配置服务端环境变量
- 不需要把 API Key 暴露到前端

## 必要环境变量

- `DASHSCOPE_API_KEY`
- `DASHSCOPE_IMAGE_MODEL`
- 可选：`DASHSCOPE_REFERENCE_IMAGE_MODEL`
- 可选：`DASHSCOPE_TEXT_MODEL`

## 本地启动

```bash
npm install
HOST=0.0.0.0 DASHSCOPE_API_KEY=你的Key npm start
```

然后访问：

```text
http://localhost:8787
```

## 面试交付建议

建议同时交这 3 类内容：

1. 在线体验链接
2. 源码压缩包
3. 简短说明文档

说明文档里建议写清：
- 产品目标
- 角色一致性如何保证
- 为什么采用“先生成 5 条提示词，再分批生成 20 张图”
- 为什么使用参考图生图而不是纯文生图
