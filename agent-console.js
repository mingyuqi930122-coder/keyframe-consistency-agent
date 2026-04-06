const els = {
  upload: document.getElementById("reference-upload"),
  preview: document.getElementById("reference-preview"),
  uploadState: document.getElementById("upload-state"),
  scenePool: document.getElementById("scene-pool"),
  outfitPool: document.getElementById("outfit-pool"),
  styleSelector: document.getElementById("style-selector"),
  promptTemplate: document.getElementById("prompt-template"),
  formulaPreview: document.getElementById("formula-preview"),
  generateButton: document.getElementById("generate-button"),
  runButton: document.getElementById("run-button"),
  generationStatus: document.getElementById("generation-status"),
  modelChip: document.getElementById("model-chip"),
  runStatus: document.getElementById("run-status"),
  imageRunStatus: document.getElementById("image-run-status"),
  promptLoading: document.getElementById("prompt-loading"),
  promptResults: document.getElementById("prompt-results"),
  imageStatusGrid: document.getElementById("image-status-grid"),
  galleryGrid: document.getElementById("gallery-grid"),
  galleryStatus: document.getElementById("gallery-status"),
  downloadAllButton: document.getElementById("download-all-button"),
  lightbox: document.getElementById("lightbox"),
  lightboxImage: document.getElementById("lightbox-image"),
  lightboxTitle: document.getElementById("lightbox-title"),
  lightboxSubtitle: document.getElementById("lightbox-subtitle"),
  lightboxClose: document.getElementById("lightbox-close"),
  lightboxDownload: document.getElementById("lightbox-download"),
  toast: document.getElementById("toast"),
  stepGenerate: document.getElementById("step-generate"),
  stepRun: document.getElementById("step-run")
};

let referenceImageData = "";
let latestPromptJobs = [];
let latestImageResults = [];
let currentRunId = "";
let runPollingTimer = null;
let selectedStyleMode = "三维卡通";
let currentPreviewImage = null;
const API_BASE = window.location.origin.startsWith("http")
  ? window.location.origin
  : "http://localhost:8787";

const STORAGE_KEYS = {
  referenceImageData: "framesmith.referenceImageData",
  referenceUploadLabel: "framesmith.referenceUploadLabel",
  scenePool: "framesmith.scenePool",
  outfitPool: "framesmith.outfitPool",
  styleMode: "framesmith.styleMode",
  latestPromptJobs: "framesmith.latestPromptJobs",
  currentRunId: "framesmith.currentRunId"
};

function loadImageElement(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });
}

async function normalizeReferenceImage(file) {
  const rawDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const image = await loadImageElement(rawDataUrl);
  const maxSide = 1536;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    return rawDataUrl;
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  return canvas.toDataURL("image/jpeg", 0.92);
}

function parseList(value) {
  return value
    .split(/[、，,]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 5);
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    els.toast.hidden = true;
  }, 1800);
}

function sanitizeFilename(value) {
  return String(value || "image")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

async function fetchImageBlob(url) {
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) {
    throw new Error(`下载失败：${response.status}`);
  }
  return response.blob();
}

function triggerDownload(url, filename) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

async function downloadImageToFile(url, filename, directoryHandle) {
  const blob = await fetchImageBlob(url);

  if (directoryHandle) {
    const fileHandle = await directoryHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return;
  }

  const objectUrl = URL.createObjectURL(blob);
  triggerDownload(objectUrl, filename);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
}

function openLightbox(imageItem) {
  if (!imageItem?.image_url) return;

  currentPreviewImage = imageItem;
  els.lightboxImage.src = imageItem.image_url;
  els.lightboxTitle.textContent = imageItem.frame_id || "预览图片";
  els.lightboxSubtitle.textContent = `${imageItem.task_status || imageItem.status || "已生成"} · 点击右侧按钮下载原图`;
  els.lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  els.lightbox.hidden = true;
  els.lightboxImage.src = "";
  document.body.style.overflow = "";
  currentPreviewImage = null;
}

function persistState() {
  localStorage.setItem(STORAGE_KEYS.referenceImageData, referenceImageData || "");
  localStorage.setItem(STORAGE_KEYS.scenePool, els.scenePool.value || "");
  localStorage.setItem(STORAGE_KEYS.outfitPool, els.outfitPool.value || "");
  localStorage.setItem(STORAGE_KEYS.styleMode, selectedStyleMode || "三维卡通");
  localStorage.setItem(STORAGE_KEYS.latestPromptJobs, JSON.stringify(latestPromptJobs || []));
  localStorage.setItem(STORAGE_KEYS.currentRunId, currentRunId || "");
}

function restoreState() {
  const savedScenePool = localStorage.getItem(STORAGE_KEYS.scenePool);
  const savedOutfitPool = localStorage.getItem(STORAGE_KEYS.outfitPool);
  const savedStyleMode = localStorage.getItem(STORAGE_KEYS.styleMode);
  const savedReference = localStorage.getItem(STORAGE_KEYS.referenceImageData);
  const savedPrompts = localStorage.getItem(STORAGE_KEYS.latestPromptJobs);
  const savedRunId = localStorage.getItem(STORAGE_KEYS.currentRunId);
  const savedUploadLabel = localStorage.getItem(STORAGE_KEYS.referenceUploadLabel);

  if (savedScenePool) {
    els.scenePool.value = savedScenePool;
  }

  if (savedOutfitPool) {
    els.outfitPool.value = savedOutfitPool;
  }

  if (savedStyleMode) {
    selectedStyleMode = savedStyleMode;
    syncStyleSelector();
  }

  if (savedReference) {
    referenceImageData = savedReference;
    els.preview.src = savedReference;
    els.preview.hidden = false;
    els.uploadState.innerHTML = `<strong>${savedUploadLabel || "已恢复角色图"}</strong><span>已从本地恢复上传角色图，可以继续生成或查看结果</span>`;
  }

  if (savedPrompts) {
    try {
      latestPromptJobs = JSON.parse(savedPrompts);
      renderPromptResults(latestPromptJobs);
      if (latestPromptJobs.length) {
        els.runStatus.textContent = "已恢复 5 条详细提示词";
      }
    } catch (_) {}
  }

  if (savedRunId) {
    currentRunId = savedRunId;
    pollRunStatus(savedRunId);
  }
}

function setStepState(step) {
  els.stepGenerate.classList.remove("active-step");
  els.stepRun.classList.remove("active-step");

  if (step === "generate") {
    els.stepGenerate.classList.add("active-step");
  }

  if (step === "run") {
    els.stepRun.classList.add("active-step");
  }
}

function updateFormulaPreview() {
  const scenes = parseList(els.scenePool.value);
  const outfits = parseList(els.outfitPool.value);
  const sceneText = scenes.length ? scenes.join("、") : "场景一、场景二、场景三、场景四、场景五";
  const outfitText = outfits.length ? outfits.join("、") : "服装一、服装二、服装三、服装四、服装五";

  els.formulaPreview.textContent =
    `你是一个提示词专家，你需要严格根据我上传图片中的角色类型与外形，生成这个角色在（${sceneText}）场景中，穿着（${outfitText}）服装，整体风格为（${selectedStyleMode}），剩下你需要帮我写这个角色在这个场景里的动作以及场景的细节，画面需要有感染力。`;
}

function syncStyleSelector() {
  els.styleSelector.querySelectorAll(".style-chip").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.style === selectedStyleMode);
  });
}

function renderPromptResults(promptJobs = []) {
  if (!promptJobs.length) {
    els.promptResults.innerHTML = `<div class="result-card"><p>这里会显示通义千问返回的 5 条详细提示词。</p></div>`;
    return;
  }

  els.promptResults.innerHTML = promptJobs
    .map(
      (job, index) => `
        <article class="result-card">
          <strong>场景 ${index + 1} · ${job.scene}</strong>
          <p><strong>服装：</strong>${job.outfit}</p>
          <p>${job.prompt}</p>
        </article>
      `
    )
    .join("");
}

function renderImageStatuses(results = []) {
  latestImageResults = results;

  if (!results.length) {
    els.imageStatusGrid.innerHTML = `<div class="result-card"><p>点击“生成图片”后，这里会显示图片任务状态。</p></div>`;
    renderGallery([]);
    return;
  }

  els.imageStatusGrid.innerHTML = results
    .map(
      (result) => `
        <article class="result-card">
          <strong>${result.frame_id} · ${result.status}</strong>
          ${result.task_id ? `<p>task_id：${result.task_id}</p>` : ""}
          ${result.error ? `<p>${result.error}</p>` : ""}
        </article>
      `
    )
    .join("");

  renderGallery(results);
}

function renderGallery(results = []) {
  const totalSlots = Math.max(results.length, 20);
  const successCount = results.filter((item) => item.image_url).length;
  const failedCount = results.filter((item) => ["FAILED", "failed", "CANCELED"].includes(item.task_status || item.status || "")).length;

  els.galleryStatus.textContent =
    successCount || failedCount
      ? `已返回 ${successCount} 张，失败 ${failedCount} 张`
      : "图片会按格子逐张追加显示";

  els.galleryGrid.innerHTML = Array.from({ length: totalSlots }, (_, index) => {
    const item = results[index];

    if (!item) {
      return `
        <article class="gallery-card gallery-card--placeholder">
          <div class="gallery-card-empty">
            <strong>待生成</strong>
            <p>第 ${index + 1} 张图片尚未提交</p>
          </div>
        </article>
      `;
    }

    if (item.image_url) {
      return `
        <article class="gallery-card">
          <img src="${item.image_url}" alt="${item.frame_id} 生成结果" data-preview-id="${item.frame_id}" />
          <div class="gallery-card-body">
            <div>
              <strong>${item.frame_id}</strong>
              <p>${item.task_status || item.status || "已生成"}</p>
            </div>
            <button class="icon-button" type="button" data-download-id="${item.frame_id}">下载</button>
          </div>
        </article>
      `;
    }

    const failed = ["FAILED", "failed", "CANCELED"].includes(item.task_status || item.status || "");
    return `
      <article class="gallery-card ${failed ? "gallery-card--failed" : "gallery-card--pending"}">
        <div class="gallery-card-empty">
          <strong>${item.frame_id}</strong>
          <p>${failed ? "生成失败" : "生成中..."}</p>
        </div>
      </article>
    `;
  }).join("");
}

async function downloadSingleImageById(frameId) {
  const item = latestImageResults.find((entry) => entry.frame_id === frameId && entry.image_url);
  if (!item) {
    showToast("这张图片还没有可下载结果");
    return;
  }

  try {
    await downloadImageToFile(item.image_url, `${sanitizeFilename(item.frame_id)}.png`);
    showToast("图片已开始下载");
  } catch (error) {
    showToast("单张下载失败");
  }
}

async function downloadAllImages() {
  const successItems = latestImageResults.filter((item) => item.image_url);
  if (!successItems.length) {
    showToast("当前还没有可批量下载的图片");
    return;
  }

  els.downloadAllButton.disabled = true;
  const originalText = els.downloadAllButton.textContent;
  els.downloadAllButton.textContent = "正在批量下载...";

  try {
    let directoryHandle = null;

    if ("showDirectoryPicker" in window) {
      directoryHandle = await window.showDirectoryPicker();
    }

    for (const item of successItems) {
      await downloadImageToFile(
        item.image_url,
        `${sanitizeFilename(item.frame_id)}.png`,
        directoryHandle
      );
    }

    showToast(directoryHandle ? "已保存到你选择的文件夹" : "已触发批量下载");
  } catch (error) {
    if (error?.name !== "AbortError") {
      showToast("批量下载失败");
    }
  } finally {
    els.downloadAllButton.disabled = false;
    els.downloadAllButton.textContent = originalText;
  }
}

function pollRunStatus(runId) {
  currentRunId = runId;
  persistState();

  if (runPollingTimer) {
    clearInterval(runPollingTimer);
  }

  runPollingTimer = setInterval(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/run-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_id: runId })
      });
      const data = await response.json();

      if (data.ok) {
        renderImageStatuses(data.results || []);
        els.imageRunStatus.textContent = `已提交 ${data.submitted_jobs || 0}/${data.total_jobs || 20}，已完成 ${data.finished_jobs || 0}/${data.total_jobs || 20}`;

        if (data.status === "completed" || data.status === "failed") {
          clearInterval(runPollingTimer);
          runPollingTimer = null;
          if (data.status === "completed") {
            localStorage.removeItem(STORAGE_KEYS.currentRunId);
          }
        }
      }
    } catch (_) {
      els.imageRunStatus.textContent = "图片状态轮询失败";
      clearInterval(runPollingTimer);
      runPollingTimer = null;
    }
  }, 3000);
}

els.upload.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  els.uploadState.innerHTML = `<strong>${file.name}</strong><span>正在处理图片格式，请稍候...</span>`;

  normalizeReferenceImage(file)
    .then((normalizedDataUrl) => {
      referenceImageData = normalizedDataUrl;
      els.preview.src = normalizedDataUrl;
      els.preview.hidden = false;
      els.uploadState.innerHTML = `<strong>${file.name}</strong><span>角色图已上传并已转换为兼容格式，现在可以生成详细提示词</span>`;
      localStorage.setItem(STORAGE_KEYS.referenceUploadLabel, file.name);
      persistState();
    })
    .catch(() => {
      referenceImageData = "";
      els.preview.hidden = true;
      els.uploadState.innerHTML = `<strong>${file.name}</strong><span>图片处理失败，请换一张 PNG 或 JPG 图片再试</span>`;
    });
});

els.scenePool.addEventListener("input", updateFormulaPreview);
els.outfitPool.addEventListener("input", updateFormulaPreview);
els.scenePool.addEventListener("input", persistState);
els.outfitPool.addEventListener("input", persistState);
els.styleSelector.querySelectorAll(".style-chip").forEach((button) => {
  button.addEventListener("click", () => {
    selectedStyleMode = button.dataset.style || "三维卡通";
    syncStyleSelector();
    updateFormulaPreview();
    persistState();
  });
});

els.generateButton.addEventListener("click", async () => {
  if (!referenceImageData) {
    els.runStatus.textContent = "请先上传角色参考图";
    showToast("请先上传角色参考图");
    return;
  }

  const scenes = parseList(els.scenePool.value);
  const outfits = parseList(els.outfitPool.value);

  els.generateButton.disabled = true;
  els.generateButton.textContent = "生成中...";
  els.promptLoading.hidden = false;
  els.promptResults.innerHTML = "";
  els.runStatus.textContent = "提示词生成中...";
  els.generationStatus.textContent = "正在调用通义千问生成 5 条详细提示词...";
  setStepState("generate");

  try {
    const response = await fetch(`${API_BASE}/api/generate-prompts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reference_image: referenceImageData,
        scene_list: scenes,
        outfit_list: outfits,
        style_mode: selectedStyleMode,
        prompt_template: els.promptTemplate.value.trim()
      })
    });

    const data = await response.json();
    latestPromptJobs = data.prompts || [];
    persistState();
    renderPromptResults(latestPromptJobs);
    els.runStatus.textContent = data.ok ? "5 条提示词生成完成" : "提示词生成失败";
    els.generationStatus.textContent = data.ok
      ? "已生成 5 条详细提示词，现在可以开始生成图片"
      : "提示词生成失败，请稍后重试";

    if (data.ok) {
      setStepState("run");
      showToast("5 条详细提示词已生成");
    }
  } catch (error) {
    els.runStatus.textContent = "提示词生成失败";
    renderPromptResults([
      {
        scene: "系统错误",
        outfit: "-",
        prompt: String(error)
      }
    ]);
  } finally {
    els.generateButton.disabled = false;
    els.generateButton.textContent = "生成详细提示词";
    els.promptLoading.hidden = true;
  }
});

els.runButton.addEventListener("click", async () => {
  if (!latestPromptJobs.length) {
    els.imageRunStatus.textContent = "请先生成 5 条详细提示词";
    return;
  }

  els.runButton.disabled = true;
  els.imageRunStatus.textContent = "正在提交图片生成任务...";
  els.imageStatusGrid.innerHTML = `<div class="result-card"><p>系统正在分批生成图片，请稍候...</p></div>`;
  setStepState("run");

  try {
    const response = await fetch(`${API_BASE}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reference_image: referenceImageData,
        style_mode: selectedStyleMode,
        prompts: latestPromptJobs
      })
    });

    const data = await response.json();
    renderImageStatuses(data.results || []);
    els.imageRunStatus.textContent = data.ok ? "图片任务已开始，结果会陆续出现" : "图片生成失败";

    if (data.ok && data.run_id) {
      pollRunStatus(data.run_id);
    }
  } catch (error) {
    els.imageRunStatus.textContent = "无法连接后端";
    renderImageStatuses([{ frame_id: "SYSTEM", status: "error", error: String(error) }]);
  } finally {
    els.runButton.disabled = false;
  }
});

els.galleryGrid.addEventListener("click", (event) => {
  const previewTarget = event.target.closest("[data-preview-id]");
  if (previewTarget) {
    const frameId = previewTarget.getAttribute("data-preview-id");
    const item = latestImageResults.find((entry) => entry.frame_id === frameId);
    openLightbox(item);
    return;
  }

  const downloadTarget = event.target.closest("[data-download-id]");
  if (downloadTarget) {
    const frameId = downloadTarget.getAttribute("data-download-id");
    downloadSingleImageById(frameId);
  }
});

els.downloadAllButton.addEventListener("click", downloadAllImages);

els.lightbox.addEventListener("click", (event) => {
  if (event.target.dataset.closeLightbox === "true") {
    closeLightbox();
  }
});

els.lightboxClose.addEventListener("click", closeLightbox);

els.lightboxDownload.addEventListener("click", async () => {
  if (!currentPreviewImage?.image_url) return;
  try {
    await downloadImageToFile(
      currentPreviewImage.image_url,
      `${sanitizeFilename(currentPreviewImage.frame_id)}.png`
    );
    showToast("图片已开始下载");
  } catch (_) {
    showToast("单张下载失败");
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !els.lightbox.hidden) {
    closeLightbox();
  }
});

updateFormulaPreview();
syncStyleSelector();
restoreState();
if (!latestPromptJobs.length) {
  renderPromptResults();
}
if (!latestImageResults.length) {
  renderImageStatuses();
}
