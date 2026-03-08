import { useState, useRef } from "react";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import useTripo from "../../hooks/use-tripo.hook";
import "./TripoPanel.scss";

const MODEL_VERSIONS = ["v2.0-20240919", "v1.4-20240625", "v1.3-20240522"];

const STATUS_LABELS = {
  uploading: "Uploading image…",
  queued: "Queued…",
  running: "Generating…",
  success: "Done!",
  failed: "Failed",
  cancelled: "Cancelled",
};

const TripoPanel = () => {
  const { generate, reset, status, progress, error } = useTripo();

  // ── Mode ─────────────────────────────────────────────────────────────────
  const [mode, setMode] = useState("text");

  // ── Inputs ───────────────────────────────────────────────────────────────
  const [prompt, setPrompt] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [modelName, setModelName] = useState("Tripo Model");
  const fileInputRef = useRef(null);

  // ── Generation params ─────────────────────────────────────────────────────
  const [modelVersion, setModelVersion] = useState(MODEL_VERSIONS[0]);
  const [faceLimit, setFaceLimit] = useState(0);
  const [texture, setTexture] = useState("standard");
  const [pbr, setPbr] = useState(false);
  const [quad, setQuad] = useState(false);
  const [autoSize, setAutoSize] = useState(false);
  const [orientation, setOrientation] = useState("default");
  const [textureAlignment, setTextureAlignment] = useState("original");
  const [seed, setSeed] = useState(-1);
  const [textureSeed, setTextureSeed] = useState(-1);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    // Default model name to file base name
    setModelName(file.name.replace(/\.[^.]+$/, ""));
  };

  const handleGenerate = () => {
    generate({
      mode,
      prompt,
      imageFile,
      modelName,
      model_version: modelVersion,
      face_limit: faceLimit,
      texture,
      pbr,
      quad,
      auto_size: autoSize,
      orientation,
      texture_alignment: textureAlignment,
      seed,
      texture_seed: textureSeed,
    });
  };

  const handleReset = () => {
    reset();
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const isGenerating =
    status === "uploading" ||
    status === "queued" ||
    status === "running";

  const canGenerate =
    !isGenerating &&
    (mode === "text" ? prompt.trim().length > 0 : imageFile != null);

  return (
    <section className="tripo-panel">
      <h3>AI Generation</h3>
      <p className="tripo-panel__subtitle">Powered by Tripo3D</p>

      {/* Mode toggle */}
      <div className="tripo-panel__mode-toggle">
        <button
          className={mode === "text" ? "active" : ""}
          onClick={() => setMode("text")}
          disabled={isGenerating}
        >
          Text
        </button>
        <button
          className={mode === "image" ? "active" : ""}
          onClick={() => setMode("image")}
          disabled={isGenerating}
        >
          Image
        </button>
      </div>

      {/* Text prompt */}
      {mode === "text" && (
        <div className="tripo-panel__field">
          <label>Prompt</label>
          <textarea
            className="tripo-panel__textarea"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the 3D model you want to generate…"
            rows={3}
            disabled={isGenerating}
          />
        </div>
      )}

      {/* Image upload */}
      {mode === "image" && (
        <div className="tripo-panel__field">
          <label>Image</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleImageChange}
            disabled={isGenerating}
            className="tripo-panel__file-input"
          />
          {imagePreview && (
            <img
              src={imagePreview}
              alt="preview"
              className="tripo-panel__image-preview"
            />
          )}
        </div>
      )}

      {/* Model name */}
      <div className="tripo-panel__field">
        <label>Model name</label>
        <input
          type="text"
          value={modelName}
          onChange={(e) => setModelName(e.target.value)}
          disabled={isGenerating}
          className="tripo-panel__input"
        />
      </div>

      {/* Advanced toggle */}
      <button
        className="tripo-panel__advanced-toggle"
        onClick={() => setShowAdvanced((v) => !v)}
      >
        {showAdvanced ? "▲" : "▼"} Advanced
      </button>

      {showAdvanced && (
        <div className="tripo-panel__advanced">
          {/* model_version */}
          <div className="tripo-panel__field">
            <label>Model version</label>
            <select
              value={modelVersion}
              onChange={(e) => setModelVersion(e.target.value)}
              disabled={isGenerating}
            >
              {MODEL_VERSIONS.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>

          {/* face_limit */}
          <div className="tripo-panel__field">
            <label>Face limit <span>(0 = unlimited)</span></label>
            <input
              type="number"
              min={0}
              value={faceLimit}
              onChange={(e) => setFaceLimit(Number(e.target.value))}
              disabled={isGenerating}
              className="tripo-panel__input"
            />
          </div>

          {/* texture */}
          <div className="tripo-panel__field">
            <label>Texture quality</label>
            <select
              value={texture}
              onChange={(e) => setTexture(e.target.value)}
              disabled={isGenerating}
            >
              <option value="no">None</option>
              <option value="standard">Standard</option>
              <option value="HD">HD</option>
            </select>
          </div>

          {/* orientation */}
          <div className="tripo-panel__field">
            <label>Orientation</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value)}
              disabled={isGenerating}
            >
              <option value="default">Default</option>
              <option value="align_image">Align image</option>
            </select>
          </div>

          {/* texture_alignment */}
          <div className="tripo-panel__field">
            <label>Texture alignment</label>
            <select
              value={textureAlignment}
              onChange={(e) => setTextureAlignment(e.target.value)}
              disabled={isGenerating}
            >
              <option value="original">Original</option>
              <option value="geometry">Geometry</option>
            </select>
          </div>

          {/* seed */}
          <div className="tripo-panel__field">
            <label>Seed <span>(-1 = random)</span></label>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value))}
              disabled={isGenerating}
              className="tripo-panel__input"
            />
          </div>

          {/* texture_seed */}
          <div className="tripo-panel__field">
            <label>Texture seed <span>(-1 = random)</span></label>
            <input
              type="number"
              value={textureSeed}
              onChange={(e) => setTextureSeed(Number(e.target.value))}
              disabled={isGenerating}
              className="tripo-panel__input"
            />
          </div>

          {/* Checkboxes */}
          <div className="tripo-panel__checks">
            <label>
              <input
                type="checkbox"
                checked={pbr}
                onChange={(e) => setPbr(e.target.checked)}
                disabled={isGenerating}
              />
              PBR
            </label>
            <label>
              <input
                type="checkbox"
                checked={quad}
                onChange={(e) => setQuad(e.target.checked)}
                disabled={isGenerating}
              />
              Quad mesh
            </label>
            <label>
              <input
                type="checkbox"
                checked={autoSize}
                onChange={(e) => setAutoSize(e.target.checked)}
                disabled={isGenerating}
              />
              Auto size
            </label>
          </div>
        </div>
      )}

      {/* Status */}
      {status && (
        <div className={`tripo-panel__status tripo-panel__status--${status}`}>
          {isGenerating && (
            <AiOutlineLoading3Quarters className="tripo-panel__spinner" />
          )}
          <span>{STATUS_LABELS[status] ?? status}</span>
          {isGenerating && status === "running" && progress > 0 && (
            <span className="tripo-panel__progress">{progress}%</span>
          )}
        </div>
      )}

      {/* Progress bar */}
      {status === "running" && progress > 0 && (
        <div className="tripo-panel__bar">
          <div
            className="tripo-panel__bar-fill"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Error */}
      {error && <p className="tripo-panel__error">{error}</p>}

      {/* Actions */}
      <div className="tripo-panel__actions">
        <button
          className="tripo-panel__btn tripo-panel__btn--generate"
          onClick={handleGenerate}
          disabled={!canGenerate}
        >
          {isGenerating ? "Generating…" : "Generate"}
        </button>
        {(status === "success" || status === "failed" || status === "cancelled") && (
          <button
            className="tripo-panel__btn tripo-panel__btn--reset"
            onClick={handleReset}
          >
            Reset
          </button>
        )}
      </div>
    </section>
  );
};

export default TripoPanel;
