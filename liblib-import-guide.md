# Liblib 导入说明

## 文件

导入这个文件：

- [comfyui-liblib-frame-workflow.json](/Users/mingyuqi/Documents/codex/agent-builds/keyframe-consistency-agent/comfyui-liblib-frame-workflow.json)

## 这次修了什么

你刚才报错的原因是：

- 旧文件是 `ComfyUI API prompt` 格式
- `Liblib` 要的是前端画布 `workflow` 格式

所以我现在已经把文件改成更接近 `Liblib / ComfyUI 前端画布` 的结构，包含：

- `version`
- `nodes`
- `links`
- `groups`
- `config`
- `extra`

## 这份工作流是做什么的

这是一个“单帧模板工作流”。

它的定位不是一次出 20 张，而是作为 `n8n` 或你手动批量执行的基础模板，每次生成 1 张图。这样你可以：

- 固定角色参考图
- 固定人物主设
- 每次只替换场景变量和 prompt
- 对失败帧单独重试

这比在 ComfyUI 里一次性做 20 张批次更适合这道题。

## 导入后你需要改的 4 个地方

### 1. 模型

在 `Load Checkpoint` 节点里把：

- `flux1-schnell-fp8.safetensors`

替换成你 Liblib 云端当前可用的模型名。

### 2. 参考图

在 `LoadImage` 节点里上传你的主角参考图。

### 3. 正向提示词

在 `Positive Prompt` 节点里把：

- `__POSITIVE_PROMPT__`

替换成每一帧的正向 prompt。

### 4. 负向提示词

当前负向提示词已经放了“变脸、变发型、塑料皮肤、手部错误”等常见问题。

## 建议参数

当前默认值：

- `steps`: `28`
- `cfg`: `1`
- `denoise`: `0.72`
- `size`: `1680 x 1680`

如果你发现：

- 角色不稳定：把 `denoise` 降到 `0.55 - 0.68`
- 场景变化不够大：把 `denoise` 提到 `0.75 - 0.82`
- 细节不够：适当提高 `steps`

## 如果还报错

如果 Liblib 继续报错，最常见原因就不是外层 JSON 结构了，而是：

- 节点类型名和你当前实例不一致
- 节点字段顺序或参数类型和 Liblib 当前版本不同
- 模型名不在你的实例中

那时候最有效的办法就是把新的报错截图发我，我继续按报错改。

## 最适合你的使用方式

1. 再次导入这份新文件
2. 如果导入成功，先别急着跑，先改模型名
3. 上传主角参考图
4. 试跑 1 张
5. 再让我根据跑通结果升级成更强一致性版
