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
- 差异化目标：`{{difference_goal}}`

## 输出要求

请输出以下内容：

1. 一段完整的 `positive_prompt`
2. 一段完整的 `negative_prompt`
3. 一个 5 项以内的 `consistency_checklist`
4. 一个 `retry_hint`

## 特别强调

- 角色只能是同一个人，不能变脸、变发型、变体型、变服饰主设定
- 场景必须与其他帧显著不同
- 画面尽量像真实拍摄，不要有明显 AI 痕迹
- 镜头语言要具体，不要只堆砌形容词
