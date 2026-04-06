import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
app.use(cors());
app.use(express.json({ limit: "30mb" }));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY || "";
const DASHSCOPE_BASE_URL =
  process.env.DASHSCOPE_BASE_URL || "https://dashscope.aliyuncs.com/api/v1";
const DASHSCOPE_COMPAT_URL =
  process.env.DASHSCOPE_COMPAT_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1";
const DEFAULT_IMAGE_MODEL =
  process.env.DASHSCOPE_IMAGE_MODEL || "wan2.2-t2i-flash";
const DEFAULT_REFERENCE_IMAGE_MODEL =
  process.env.DASHSCOPE_REFERENCE_IMAGE_MODEL || "qwen-image-edit-max";
const DEFAULT_TEXT_MODEL =
  process.env.DASHSCOPE_TEXT_MODEL || "qwen-vl-plus";
const generationRuns = new Map();

app.use(express.static(__dirname));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "agent-console.html"));
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractAssistantText(data) {
  return data.choices?.[0]?.message?.content || "";
}

function extractJsonArray(text) {
  const normalized = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const repairJsonLikeText = (value) => {
    let repaired = value.trim();
    const firstBracket = repaired.indexOf("[");
    const lastBracket = repaired.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket !== -1) {
      repaired = repaired.slice(firstBracket, lastBracket + 1);
    }

    repaired = repaired.replace(/,\s*]/g, "]");
    repaired = repaired.replace(/,\s*}/g, "}");

    const openBraces = (repaired.match(/{/g) || []).length;
    const closeBraces = (repaired.match(/}/g) || []).length;
    if (openBraces > closeBraces && repaired.endsWith("]")) {
      repaired =
        repaired.slice(0, -1) +
        "}".repeat(openBraces - closeBraces) +
        "]";
    }

    return repaired;
  };

  try {
    return JSON.parse(normalized);
  } catch (_) {
    const repaired = repairJsonLikeText(normalized);
    try {
      return JSON.parse(repaired);
    } catch (_) {
      return null;
    }
  }
}

async function submitImageJob({ frame, chosenModel, consistency_pipeline, retries = 2 }) {
  let attempt = 0;

  while (attempt <= retries) {
    try {
      const response = await fetch(
        `${DASHSCOPE_BASE_URL}/services/aigc/text2image/image-synthesis`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${DASHSCOPE_API_KEY}`,
            "X-DashScope-Async": "enable"
          },
          body: JSON.stringify({
            model: chosenModel,
            input: {
              prompt: frame.positive_prompt,
              negative_prompt: frame.negative_prompt
            },
            parameters: {
              size: "1344*1344",
              n: 1
            }
          })
        }
      );

      const data = await response.json();
      const apiError = data.code || data.error_code || "";
      const isRateLimited =
        apiError.includes("Throttling") ||
        JSON.stringify(data).includes("RateQuota") ||
        response.status === 429;

      if (!response.ok && isRateLimited && attempt < retries) {
        attempt += 1;
        await sleep(2500 * attempt);
        continue;
      }

      return {
        frame_id: frame.frame_id,
        status: response.ok ? "submitted" : "failed",
        mode: consistency_pipeline?.threeview_enabled
          ? "threeview_guided_img2img_strategy"
          : "prompt_only_generation",
        task_id: data.output?.task_id || "",
        image_url: data.output?.results?.[0]?.url || "",
        error: response.ok ? "" : JSON.stringify(data)
      };
    } catch (error) {
      if (attempt < retries) {
        attempt += 1;
        await sleep(2500 * attempt);
        continue;
      }

      return {
        frame_id: frame.frame_id,
        status: "failed",
        mode: "api_error",
        image_url: "",
        error: String(error)
      };
    }
  }

  return {
    frame_id: frame.frame_id,
    status: "failed",
    mode: "api_error",
    image_url: "",
    error: "Unknown submission failure"
  };
}

function extractGeneratedImageUrl(data) {
  const content = data.output?.choices?.[0]?.message?.content;
  if (Array.isArray(content)) {
    const imageItem = content.find((item) => item?.image);
    if (imageItem?.image) return imageItem.image;
  }

  return data.output?.results?.[0]?.url || "";
}

async function submitReferenceImageEditJob({
  frame,
  chosenModel,
  referenceImage,
  styleMode,
  retries = 1
}) {
  let attempt = 0;

  while (attempt <= retries) {
    try {
      const response = await fetch(
        `${DASHSCOPE_BASE_URL}/services/aigc/multimodal-generation/generation`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${DASHSCOPE_API_KEY}`
          },
          body: JSON.stringify({
            model: chosenModel,
            input: {
              messages: [
                {
                  role: "user",
                  content: [
                    {
                      image: referenceImage
                    },
                    {
                      text: `请严格以这张上传参考图中的同一个角色为唯一主角来源，完成一张新的图像编辑生成。

核心要求：
1. 必须保持为上传图中的同一个角色，不能换成别的猫、别的狗、别的人，也不能切换物种。
2. 必须继承上传图中角色的核心外形特征、脸部结构、毛色分布、身体比例、身份气质。
3. 允许变化的只有：场景、动作、镜头、光线、服装、环境细节。
4. 风格必须严格保持为：${styleMode}。
5. 不要随意引入第二个主体，不要改变角色种类，不要让角色漂移。
6. 动作必须首先符合场景逻辑，像真实发生在这个场景中的自然行为，不能为了夸张而硬做跳跃或无意义的大动作。
7. 动作必须带有明确的正向情绪，例如开心、舒服、惬意、轻松、雀跃、满足、好奇、投入，让角色像正在享受当下情境。
8. 画面必须有叙事感，要像故事中的一个被捕捉到的瞬间，而不是单纯摆拍；通过动作、视线、环境关系、道具关系传达“正在发生什么”。
9. 场景必须写得丰富具体，包含前景、中景、背景、环境材质、光影层次和氛围细节，避免空泛场景。

当前任务：
${frame.positive_prompt}`
                    }
                  ]
                }
              ]
            },
            parameters: {
              n: 1,
              size: "1024*1024",
              watermark: false,
              prompt_extend: true,
              negative_prompt: frame.negative_prompt
            }
          })
        }
      );

      const data = await response.json();
      const apiError = data.code || data.error_code || "";
      const isRateLimited =
        apiError.includes("Throttling") ||
        JSON.stringify(data).includes("RateQuota") ||
        response.status === 429;

      if (!response.ok && isRateLimited && attempt < retries) {
        attempt += 1;
        await sleep(2500 * attempt);
        continue;
      }

      return {
        frame_id: frame.frame_id,
        status: response.ok ? "SUCCEEDED" : "FAILED",
        task_status: response.ok ? "SUCCEEDED" : "FAILED",
        mode: "reference_image_edit",
        image_url: response.ok ? extractGeneratedImageUrl(data) : "",
        error: response.ok ? "" : JSON.stringify(data)
      };
    } catch (error) {
      if (attempt < retries) {
        attempt += 1;
        await sleep(2500 * attempt);
        continue;
      }

      return {
        frame_id: frame.frame_id,
        status: "FAILED",
        task_status: "FAILED",
        mode: "reference_image_edit",
        image_url: "",
        error: String(error)
      };
    }
  }

  return {
    frame_id: frame.frame_id,
    status: "FAILED",
    task_status: "FAILED",
    mode: "reference_image_edit",
    image_url: "",
    error: "Unknown image edit failure"
  };
}

function buildBatchPrompt(frame, batchIndex, batchStrategy) {
  return `${frame.positive_prompt}

批次要求：第 ${batchIndex} 批结果。
${batchStrategy}
要求与同场景其它批次结果保持同一角色一致，但在动作瞬间、镜头细节、构图节奏、环境细节上产生自然差异。`;
}

async function generateDetailedPrompts({ referenceImage, sceneList, outfitList, promptTemplate, styleMode }) {
  const response = await fetch(`${DASHSCOPE_COMPAT_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${DASHSCOPE_API_KEY}`
    },
    body: JSON.stringify({
      model: DEFAULT_TEXT_MODEL,
      temperature: 0.6,
      messages: [
        {
          role: "system",
          content:
            "你是一个提示词专家。你负责根据用户上传的角色参考图和给定的 5 个场景、5 类服装，输出 5 条适合直接送入生图模型的中文详细提示词。你必须优先保证同一个角色的一致性。你必须先识别上传图里的唯一主角，并在 5 条提示词里始终使用同一个主角身份、同一个物种、同一种外形。若识别为柯基，则 5 条都必须是同一只柯基；若识别为猫，则 5 条都必须是同一只猫。绝对不能在不同场景里切换成猫、兔子、小狗、女孩、男孩、女人、男人或任何其他角色。你的提示词必须强调符合场景逻辑的自然动作、明确的正向情绪、以及更强的叙事感与场景细节，避免无意义的夸张跳跃、站桩姿势和空泛背景。只返回 JSON 数组，不要输出任何额外解释。JSON 数组长度必须为 5，每项字段为 scene、outfit、prompt。"
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `${promptTemplate}

场景列表：${sceneList.join("、")}
服装列表：${outfitList.join("、")}
风格约束：${styleMode}

补充要求：
1. 每个场景只能对应一条提示词。
2. 每条提示词必须写清楚动作、场景细节、镜头感和光线氛围。
3. 主角必须始终是同一个角色，不能改变物种类型、脸部结构、毛发颜色、身体比例和核心外形特征。
4. 先识别上传图里的唯一主角，再把这个识别结果应用到全部 5 条提示词中，不能每条各写各的。
5. 如果上传图里是柯基、小狗、猫等动物角色，输出提示词时必须明确保留它的动物身份，不能写成女孩、男孩、女人、男人，也不能在 5 条里切换成别的动物。
6. 每条 prompt 的开头都要明确写出“同一只角色”以及识别出的角色类型，确保一致。
7. 风格必须严格遵循：${styleMode}。
8. 动作描写必须符合场景逻辑，像真实会在这个场景里发生的自然行为，而不是为了夸张而硬加跳跃、腾空或无意义的大动作。
9. 每条提示词都要传达明确的正向情绪，例如开心、舒服、惬意、轻松、满足、好奇、投入，让角色像在享受场景而不是摆拍。
10. 每条提示词都要有叙事感，像从故事里截取的一瞬间；要交代角色在做什么、为什么这样做、和环境如何互动。
11. 场景描写必须丰富具体，补充前景、中景、背景、环境材质、天气、光线层次、空间纵深、道具与氛围细节，让画面更满、更有故事感。
12. 输出格式必须严格为 JSON 数组。`
            },
            ...(referenceImage
              ? [
                  {
                    type: "image_url",
                    image_url: {
                      url: referenceImage
                    }
                  }
                ]
              : [])
          ]
        }
      ]
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(JSON.stringify(data));
  }

  const text = extractAssistantText(data);
  const parsed = extractJsonArray(text);
  if (!Array.isArray(parsed)) {
    throw new Error(`Unable to parse prompt JSON: ${text}`);
  }

  return parsed.slice(0, 5).map((item, index) => ({
    scene: item.scene || sceneList[index] || `场景${index + 1}`,
    outfit: item.outfit || outfitList[index] || `服装${index + 1}`,
    prompt: item.prompt || ""
  }));
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "framesmith-runner" });
});

app.post("/api/generate-prompts", async (req, res) => {
  const {
    reference_image: referenceImage = "",
    scene_list: sceneList = [],
    outfit_list: outfitList = [],
    style_mode: styleMode = "三维卡通",
    prompt_template: promptTemplate = ""
  } = req.body;

  if (!DASHSCOPE_API_KEY) {
    return res.status(400).json({ ok: false, error: "Missing DASHSCOPE_API_KEY env var" });
  }

  try {
    const prompts = await generateDetailedPrompts({
      referenceImage,
      sceneList: sceneList.slice(0, 5),
      outfitList: outfitList.slice(0, 5),
      styleMode,
      promptTemplate
    });

    res.json({ ok: true, prompts });
  } catch (error) {
    res.status(500).json({ ok: false, error: String(error) });
  }
});

app.post("/api/prepare-jobs", async (req, res) => {
  const payload = req.body;

  const prepared = {
    ok: true,
    pipeline: {
      stage_1: payload.consistency_pipeline?.threeview_enabled
        ? "generate_threeview_reference"
        : "skip_threeview_reference",
      stage_2: "expand_20_frame_jobs",
      stage_3: "image_to_image_generation",
      stage_4: "consistency_qa"
    },
    threeview_job: payload.consistency_pipeline?.threeview_enabled
      ? {
          prompt: payload.consistency_pipeline.threeview_prompt,
          source_image_attached: payload.reference_image_attached
        }
      : null,
    frame_jobs: (payload.frames || []).map((frame) => ({
      frame_id: frame.frame_id,
      positive_prompt: frame.positive_prompt,
      negative_prompt: frame.negative_prompt,
      mode: "img2img",
      uses_threeview_reference: Boolean(payload.consistency_pipeline?.threeview_enabled)
    }))
  };

  res.json(prepared);
});

app.post("/api/generate", async (req, res) => {
  const {
    prompts = [],
    style_mode: styleMode = "三维卡通",
    reference_image: referenceImage = ""
  } = req.body;

  if (!DASHSCOPE_API_KEY) {
    return res.status(400).json({
      ok: false,
      error: "Missing DASHSCOPE_API_KEY env var"
    });
  }

  if (!referenceImage) {
    return res.status(400).json({
      ok: false,
      error: "Missing reference_image"
    });
  }

  const chosenModel = DEFAULT_REFERENCE_IMAGE_MODEL;
  const subset = prompts.slice(0, 5);
  const hiddenBatchStrategy = "保持同一角色一致，只允许动作瞬间、构图细节和场景局部元素产生自然变化。";
  const runId = randomUUID();
  const totalJobs = subset.length * 4;
  const placeholderResults = [];

  for (let batchIndex = 1; batchIndex <= 4; batchIndex += 1) {
    for (const [index, item] of subset.entries()) {
      placeholderResults.push({
        frame_id: `S${index + 1}-B${batchIndex}`,
        status: "PENDING",
        task_status: "PENDING",
        image_url: "",
        error: ""
      });
    }
  }

  const runState = {
    run_id: runId,
    status: "submitting",
    total_jobs: totalJobs,
    submitted_jobs: 0,
    finished_jobs: 0,
    results: placeholderResults,
    created_at: Date.now()
  };

  generationRuns.set(runId, runState);

  (async () => {
    for (let batchIndex = 1; batchIndex <= 4; batchIndex += 1) {
      for (const [index, item] of subset.entries()) {
        const resultIndex = (batchIndex - 1) * subset.length + index;
        const batchFrame = {
          frame_id: `S${index + 1}-B${batchIndex}`,
          positive_prompt: buildBatchPrompt(
            {
              positive_prompt: `请严格保持为上传参考图中的同一个角色。不得变成别的角色，不得改变物种，不得改变毛色分布和核心外形。整体视觉风格必须为${styleMode}。${item.prompt}`
            },
            batchIndex,
            hiddenBatchStrategy
          ),
          negative_prompt:
            "不要变成另一个角色，不要换成别的猫、别的狗、别的人，不要角色漂移，不要改变毛色分布，不要改变脸部结构，不要改变身体比例，不要塑料质感，不要诡异肢体，不要文字，不要水印"
        };

        runState.results[resultIndex] = {
          ...runState.results[resultIndex],
          status: "RUNNING",
          task_status: "RUNNING"
        };

        const result = await submitReferenceImageEditJob({
          frame: batchFrame,
          chosenModel,
          referenceImage,
          styleMode,
          retries: 2
        });

        runState.results[resultIndex] = {
          ...runState.results[resultIndex],
          ...result
        };
        runState.submitted_jobs += 1;
        runState.finished_jobs = runState.results.filter((item) =>
          ["SUCCEEDED", "FAILED", "CANCELED"].includes(item.task_status || item.status || "")
        ).length;
        await sleep(1200);
      }
    }

    runState.status = "completed";
  })().catch((error) => {
    runState.status = "failed";
    runState.error = String(error);
  });

  res.json({
    ok: true,
    run_id: runId,
    status: runState.status,
    total_jobs: runState.total_jobs,
    results: runState.results
  });
});

app.post("/api/run-status", async (req, res) => {
  const { run_id: runId = "" } = req.body;
  const run = generationRuns.get(runId);

  if (!run) {
    return res.status(404).json({ ok: false, error: "Run not found" });
  }

  const updatedResults = await Promise.all(
    run.results.map(async (item) => {
      if (!item.task_id) return item;
      if (["SUCCEEDED", "FAILED", "CANCELED"].includes(item.task_status || "")) return item;

      try {
        const response = await fetch(`${DASHSCOPE_BASE_URL}/tasks/${item.task_id}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${DASHSCOPE_API_KEY}`
          }
        });
        const data = await response.json();
        return {
          ...item,
          task_status: data.output?.task_status || data.output?.status || "",
          image_url: data.output?.results?.[0]?.url || item.image_url || "",
          error: data.output?.message || item.error || ""
        };
      } catch (error) {
        return {
          ...item,
          task_status: "FAILED",
          error: String(error)
        };
      }
    })
  );

  run.results = updatedResults;
  run.finished_jobs = updatedResults.filter((item) =>
    ["SUCCEEDED", "FAILED", "CANCELED"].includes(item.task_status || "")
  ).length;

  if (run.status !== "failed") {
    run.status =
      run.submitted_jobs >= run.total_jobs && run.finished_jobs >= run.total_jobs
        ? "completed"
        : run.submitted_jobs > 0
          ? "running"
          : run.status;
  }

  res.json({
    ok: true,
    run_id: run.run_id,
    status: run.status,
    total_jobs: run.total_jobs,
    submitted_jobs: run.submitted_jobs,
    finished_jobs: run.finished_jobs,
    results: run.results
  });
});

app.get("/api/latest-run", (_req, res) => {
  const runs = Array.from(generationRuns.values()).sort((a, b) => b.created_at - a.created_at);
  const latest = runs[0];

  if (!latest) {
    return res.status(404).json({ ok: false, error: "No runs yet" });
  }

  res.json({
    ok: true,
    run_id: latest.run_id,
    status: latest.status,
    total_jobs: latest.total_jobs,
    submitted_jobs: latest.submitted_jobs,
    finished_jobs: latest.finished_jobs,
    results: latest.results
  });
});

app.post("/api/task-status", async (req, res) => {
  const { task_ids = [] } = req.body;

  if (!DASHSCOPE_API_KEY) {
    return res.status(400).json({
      ok: false,
      error: "Missing DASHSCOPE_API_KEY env var"
    });
  }

  const results = await Promise.all(
    task_ids.map(async (taskId) => {
      try {
        const response = await fetch(
          `${DASHSCOPE_BASE_URL}/tasks/${taskId}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${DASHSCOPE_API_KEY}`
            }
          }
        );

        const data = await response.json();
        return {
          task_id: taskId,
          task_status: data.output?.task_status || data.output?.status || "",
          image_url: data.output?.results?.[0]?.url || "",
          raw: data
        };
      } catch (error) {
        return {
          task_id: taskId,
          task_status: "FAILED",
          image_url: "",
          error: String(error)
        };
      }
    })
  );

  res.json({ ok: true, results });
});

const port = process.env.PORT || 8787;
const host = process.env.HOST || "0.0.0.0";
app.listen(port, host, () => {
  console.log(`FrameSmith Runner API listening on http://${host}:${port}`);
});
