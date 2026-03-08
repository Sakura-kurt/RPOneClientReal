import { useState, useRef, useCallback } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useThreeStore } from "./use-three-store.hook";

// Statuses: null | "uploading" | "queued" | "running" | "success" | "failed" | "cancelled"

export default function useTripo() {
  const { addMesh } = useThreeStore();

  const [status, setStatus] = useState(null);
  const [progress, setProgress] = useState(0);
  const [taskId, setTaskId] = useState(null);
  const [error, setError] = useState(null);

  const pollRef = useRef(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    stopPolling();
    setStatus(null);
    setProgress(0);
    setTaskId(null);
    setError(null);
  }, [stopPolling]);

  // Upload an image File → returns file_token string
  const uploadImage = useCallback(async (file) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/tripo/api/upload", {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.message || `Upload failed (${res.status})`);
    }
    const json = await res.json();
    // Tripo returns { code: 0, data: { image_token: "..." } }
    return json.data.image_token;
  }, []);

  // Poll task until terminal state; resolve with output URL or reject
  const pollTask = useCallback(
    (id) =>
      new Promise((resolve, reject) => {
        stopPolling();
        pollRef.current = setInterval(async () => {
          try {
            const res = await fetch(`/tripo/api/task/${id}`);
            if (!res.ok) throw new Error(`Poll failed (${res.status})`);
            const json = await res.json();
            const task = json.data;

            setProgress(task.progress ?? 0);
            setStatus(task.status);

            if (task.status === "success") {
              stopPolling();
              resolve(task.output?.model?.url ?? task.output?.pbr_model?.url);
            } else if (
              task.status === "failed" ||
              task.status === "cancelled"
            ) {
              stopPolling();
              reject(new Error(task.status));
            }
          } catch (err) {
            stopPolling();
            reject(err);
          }
        }, 2000);
      }),
    [stopPolling]
  );

  // Download GLB via the CRA proxy (avoids CORS on Tripo CDN)
  const downloadGLB = useCallback((url) => {
    return new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      const proxyUrl = `/tripo/download?url=${encodeURIComponent(url)}`;
      loader.load(proxyUrl, resolve, undefined, reject);
    });
  }, []);

  /**
   * generate(params)
   *
   * params:
   *   mode            "text" | "image"
   *   prompt          string   (text mode)
   *   imageFile       File     (image mode, mutually exclusive with imageToken)
   *   imageToken      string   (image mode, pre-uploaded token)
   *   modelName       string   label shown in scene panel
   *   model_version   string
   *   face_limit      number   (0 = no limit)
   *   texture         "no" | "standard" | "HD"
   *   pbr             boolean
   *   quad            boolean
   *   auto_size       boolean
   *   orientation     "default" | "align_image"
   *   texture_alignment "original" | "geometry"
   *   seed            number   (-1 = random)
   *   texture_seed    number   (-1 = random)
   */
  const generate = useCallback(
    async (params) => {
      const {
        mode = "text",
        prompt = "",
        imageFile = null,
        imageToken: providedToken = null,
        modelName = "Tripo Model",
        model_version,
        face_limit,
        texture,
        pbr,
        quad,
        auto_size,
        orientation,
        texture_alignment,
        seed,
        texture_seed,
      } = params;

      reset();

      try {
        // ── 1. Upload image if needed ─────────────────────────────────────────
        let file_token = providedToken;
        if (mode === "image" && imageFile && !file_token) {
          setStatus("uploading");
          file_token = await uploadImage(imageFile);
        }

        // ── 2. Build task payload ─────────────────────────────────────────────
        const payload = {
          type: mode === "image" ? "image_to_model" : "text_to_model",
        };

        if (mode === "text" && prompt) payload.prompt = prompt;
        if (mode === "image" && file_token) {
          // Determine mime type from file name
          const ext = imageFile
            ? imageFile.name.split(".").pop().toLowerCase()
            : "jpg";
          payload.file = { type: ext, file_token };
        }

        // Optional generation params — only include if set to avoid API rejections
        if (model_version) payload.model_version = model_version;
        if (face_limit != null && face_limit > 0) payload.face_limit = face_limit;
        if (texture) payload.texture = texture;
        if (pbr != null) payload.pbr = pbr;
        if (quad != null) payload.quad = quad;
        if (auto_size != null) payload.auto_size = auto_size;
        if (orientation) payload.orientation = orientation;
        if (texture_alignment) payload.texture_alignment = texture_alignment;
        if (seed != null && seed >= 0) payload.seed = seed;
        if (texture_seed != null && texture_seed >= 0) payload.texture_seed = texture_seed;

        // ── 3. Create task ────────────────────────────────────────────────────
        setStatus("queued");
        const createRes = await fetch("/tripo/api/task", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!createRes.ok) {
          const body = await createRes.json().catch(() => ({}));
          throw new Error(body.message || `Task creation failed (${createRes.status})`);
        }
        const createJson = await createRes.json();
        const id = createJson.data.task_id;
        setTaskId(id);

        // ── 4. Poll until done ────────────────────────────────────────────────
        setStatus("running");
        const glbUrl = await pollTask(id);

        // ── 5. Download + parse GLB ───────────────────────────────────────────
        if (!glbUrl) throw new Error("No model URL in task output");
        const gltf = await downloadGLB(glbUrl);
        addMesh(gltf, modelName);
        setStatus("success");
      } catch (err) {
        stopPolling();
        setStatus("failed");
        setError(err.message);
      }
    },
    [reset, uploadImage, pollTask, downloadGLB, addMesh, stopPolling]
  );

  return { generate, reset, status, progress, taskId, error };
}
