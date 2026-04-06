# User Prompt 模板

请基于以下输入，为我生成一条可直接用于图像生成的关键帧任务。

## 固定输入

- 角色参考图：`{{reference_image}}`
- 角色名：`{{character_name}}`
- 角色锚点：`{{character_anchor}}`
- 输出分辨率：`1680x1680`
- 视觉风格：`{{visual_style}}`
- 负面要求：`{{global_negative_rules}}`

## 本帧变量

- frame_id：`{{frame_id}}`
- 场景：`{{scene_name}}`
- 动作：`{{action}}`
- 时间：`{{time_of_day}}`
- 地点描述：`{{location_detail}}`
- 镜头景别：`{{shot_type}}`
- 机位：`{{camera_angle}}`
- 光线：`{{lighting}}`
- 情绪：`{{mood}}`
- 背景道具：`{{props}}`

## 输出要求

请输出：

1. 完整 `positive_prompt`
2. 完整 `negative_prompt`
3. `consistency_checklist`
4. `retry_hint`
