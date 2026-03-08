import { useEffect, useRef, useState } from "react";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter";
import { usePaneSelector } from "../../hooks/use-pane-selector.hook";
import { useThreeStore } from "../../hooks/use-three-store.hook";
import useAssetLoader from "../../hooks/use-asset-loader.hook";
import { GeometryWindow, MaterialWindow, ObjectWindow } from "../EditorMenus/";
import Input from "../Input/Input";
import OptionsSelector from "../OptionsSelector";
import { AiOutlineDelete, AiOutlineCloudUpload, AiOutlineCheckCircle } from "react-icons/ai";
import "./SceneMenu.scss";

// Export a gltf.scene as a GLB ArrayBuffer.
// Clone and zero the position so the ground-snap offset applied on load
// is not baked into the exported file.
function exportSceneAsGLB(scene) {
  const clone = scene.clone();
  clone.position.set(0, 0, 0);
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      clone,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error("Expected binary output"));
      },
      reject,
      { binary: true, onlyVisible: true }
    );
  });
}

const ScenePane = () => {
  const { selectedOption, setSelectedOption } = usePaneSelector("OBJECT");
  const {
    changeBackground,
    resetBackground,
    background,
    meshes,
    selectedMesh,
    addMesh,
    removeMesh,
    setMeshUpload,
  } = useThreeStore();

  const handleUpload = async (id, gltf, name) => {
    setMeshUpload(id, "uploading");
    try {
      const glb = await exportSceneAsGLB(gltf.scene);
      const filename = name.replace(/[^a-zA-Z0-9._-]/g, "_") + ".glb";
      const res = await fetch("/upload-to-server", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Filename": filename,
        },
        body: glb,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");
      setMeshUpload(id, "done", json.sReference);
    } catch (err) {
      setMeshUpload(id, "error");
      alert(`Upload failed: ${err.message}`);
    }
  };

  const [backgroundType, setBackgroundType] = useState("");
  const fileInputRef = useRef(null);
  const [loadAsset, asset, assetName, loadError] = useAssetLoader();

  // When a file is loaded via the Load Model button, add it to the scene
  useEffect(() => {
    if (asset) {
      addMesh(asset, assetName || "Model");
    }
  }, [asset, assetName, addMesh]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fileMap = new Map([[file.name, file]]);
    loadAsset(fileMap);
    e.target.value = "";
  };

  return (
    <section className="scene-menu">
      <section className="top-layout">
        {/* Model list */}
        <div className="mesh-window">
          {meshes.length === 0 && (
            <p className="mesh-empty">No models loaded</p>
          )}
          {meshes.map(({ id, gltf, name, uploadStatus, sReference }) => {
            const children = [];
            gltf.scene.traverse((child) => children.push(child));
            return (
              <div key={id} className="model-group">
                <div className="model-group__header">
                  <span className="model-group__name">{name}</span>
                  <button
                    className={`model-group__upload${uploadStatus === "done" ? " uploaded" : ""}`}
                    title={sReference || "Upload to RPone server"}
                    disabled={uploadStatus === "uploading"}
                    onClick={() => handleUpload(id, gltf, name)}
                  >
                    {uploadStatus === "done"
                      ? <AiOutlineCheckCircle />
                      : <AiOutlineCloudUpload />}
                  </button>
                  <button
                    className="model-group__delete"
                    title="Remove model"
                    onClick={() => removeMesh(id)}
                  >
                    <AiOutlineDelete />
                  </button>
                </div>
                {children.map((child) => (
                  <div
                    key={child.uuid}
                    className={`model-group__child${selectedMesh?.uuid === child.uuid ? " selected" : ""}`}
                    onClick={() =>
                      useThreeStore.setState({ selectedMesh: child })
                    }
                  >
                    <div className="mesh-prefix" />
                    <p>{child.name === "" ? "Scene" : child.name}</p>
                    {child.material && (
                      <>
                        <div className="material-prefix" />
                        <p>{child.material.name}</p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        {/* Load model from disk */}
        <div className="load-model-row">
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          <button
            className="load-model-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            + Load Model
          </button>
          {loadError && <p className="load-error">{loadError}</p>}
        </div>

        {/* Background controls */}
        <div className="input-select">
          <span>Background</span>
          <select
            value={backgroundType}
            onChange={(e) => {
              setBackgroundType(e.target.value);
              if (e.target.value === "") resetBackground();
            }}
          >
            <option value=""> </option>
            <option value="color">COLOR</option>
            <option value="file">TEXTURE</option>
          </select>
          <Input
            backgroundInput
            invisible={backgroundType === "" || backgroundType === "file"}
            type={backgroundType}
            onChange={(e) => changeBackground(e)}
            id={"background-upload"}
          />
          <label
            htmlFor="background-upload"
            style={{
              display: backgroundType === "file" ? "initial" : "none",
              background: !background ? "black" : background,
            }}
          />
        </div>
      </section>

      <nav className="scene-options" style={{ width: "100%" }}>
        <OptionsSelector
          options={["OBJECT", "GEOMETRY", "MATERIAL"]}
          selectedOption={selectedOption}
          setSelectedOption={(option) => setSelectedOption(option)}
        />
        {selectedOption === "OBJECT" && <ObjectWindow />}
        {selectedOption === "GEOMETRY" && <GeometryWindow />}
        {selectedOption === "MATERIAL" && <MaterialWindow />}
      </nav>
    </section>
  );
};

export default ScenePane;
