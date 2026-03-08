import { useState } from "react";
import { Box3, Group, Vector3 } from "three";
import { Exporter } from "../../utils/Exporter";
import Row from "../EditorMenus/components/Row";
import Input from "../Input/Input";
import { useThreeStore } from "../../hooks/use-three-store.hook";
import "./ExportMenu.scss";

// Build the RPone Scene Assembler JSON from the current meshes
function buildRPoneJSON(meshes, sceneName) {
  // Compute combined bounding box for the root aBound
  const combinedBox = new Box3();
  meshes.forEach(({ gltf }) => combinedBox.expandByObject(gltf.scene));
  const combinedSize = combinedBox.isEmpty()
    ? new Vector3(20, 20, 20)
    : combinedBox.getSize(new Vector3());

  const children = meshes.map(({ gltf, name, sReference }) => {
    const { x: px, y: py, z: pz } = gltf.scene.position;
    const { x: qx, y: qy, z: qz, w: qw } = gltf.scene.quaternion;
    const { x: sx, y: sy, z: sz } = gltf.scene.scale;

    const boundSize = new Box3()
      .setFromObject(gltf.scene)
      .getSize(new Vector3());

    return {
      sName: name,
      pResource: { sReference: sReference || name + ".glb" },
      pTransform: {
        aPosition: [px, py, pz],
        aRotation: [qx, qy, qz, qw],
        aScale: [sx, sy, sz],
      },
      aBound: [boundSize.x, boundSize.y, boundSize.z],
      aChildren: [],
    };
  });

  return [
    {
      sName: sceneName,
      pTransform: {
        aPosition: [0, 0, 0],
        aRotation: [0, 0, 0, 1],
        aScale: [1, 1, 1],
      },
      aBound: [combinedSize.x, combinedSize.y, combinedSize.z],
      aChildren: children,
    },
  ];
}

const ExportPane = () => {
  const { meshes } = useThreeStore();
  const [exportSettings, setExportSettings] = useState({
    trs: false,
    onlyVisible: true,
    truncateDrawRange: true,
    binary: false,
    maxTextureSize: Infinity,
    forceIndices: false,
    includeCustomExtensions: false,
  });
  const [fileName, setFileName] = useState("Scene");
  const [sceneName, setSceneName] = useState("My Scene");

  const toggle = (key) =>
    setExportSettings((prev) => ({ ...prev, [key]: !prev[key] }));

  const exportHandler = () => {
    if (fileName.length === 0) {
      return alert("Please provide a file name");
    }
    if (meshes.length === 0) {
      return alert("No models loaded to export");
    }

    // Combine all loaded model scenes into one Group for export
    const root = new Group();
    meshes.forEach(({ gltf }) => root.add(gltf.scene.clone()));

    const exporter = new Exporter(
      exportSettings.trs,
      exportSettings.onlyVisible,
      exportSettings.truncateDrawRange,
      exportSettings.binary,
      exportSettings.maxTextureSize,
      exportSettings.forceIndices,
      exportSettings.includeCustomExtensions
    );

    exporter.exportFile(root);
  };

  return (
    <section className="export-menu">
      <h3>Export Settings</h3>
      <Row
        title={"Enable TRS"}
        body={
          <Input
            type="checkbox"
            onChange={() => toggle("trs")}
            isChecked={exportSettings.trs}
          />
        }
      />
      <Row
        title={"Only Visible"}
        body={
          <Input
            type="checkbox"
            onChange={() => toggle("onlyVisible")}
            isChecked={exportSettings.onlyVisible}
          />
        }
      />
      <Row
        title={"Truncate Draw Range"}
        body={
          <Input
            type="checkbox"
            onChange={() => toggle("truncateDrawRange")}
            isChecked={exportSettings.truncateDrawRange}
          />
        }
      />
      <Row
        title={"Export as GLB"}
        body={
          <Input
            type="checkbox"
            onChange={() => toggle("binary")}
            isChecked={exportSettings.binary}
          />
        }
      />
      <Row
        title={"Max Texture Size"}
        body={
          <select
            value={exportSettings.maxTextureSize}
            onChange={(e) =>
              setExportSettings((prev) => ({
                ...prev,
                maxTextureSize: e.target.value,
              }))
            }
          >
            <option value={Infinity}>INFINITY</option>
            <option value={512}>512</option>
            <option value={1024}>1024</option>
          </select>
        }
      />
      <Row
        title={"Force Indices"}
        body={
          <Input
            type="checkbox"
            onChange={() => toggle("forceIndices")}
            isChecked={exportSettings.forceIndices}
          />
        }
      />
      <Row
        title={"Include Custom Extensions"}
        body={
          <Input
            type="checkbox"
            onChange={() => toggle("includeCustomExtensions")}
            isChecked={exportSettings.includeCustomExtensions}
          />
        }
      />
      <h3>Export</h3>
      <Row
        title={"File Name"}
        body={
          <Input
            darkBackground
            removeSpin
            type="text"
            onChange={(e) => setFileName(e.target.value)}
            value={fileName}
          />
        }
      />
      <button onClick={exportHandler}>
        Export Scene {meshes.length > 0 && `(${meshes.length} model${meshes.length > 1 ? "s" : ""})`}
      </button>

      <h3>RPone JSON</h3>
      <Row
        title={"Scene Name"}
        body={
          <Input
            darkBackground
            removeSpin
            type="text"
            onChange={(e) => setSceneName(e.target.value)}
            value={sceneName}
          />
        }
      />
      <button
        onClick={() => {
          if (meshes.length === 0) return alert("No models loaded to export");
          const json = buildRPoneJSON(meshes, sceneName);
          const blob = new Blob([JSON.stringify(json, null, 2)], {
            type: "application/json",
          });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = (fileName || "scene") + ".json";
          a.click();
          URL.revokeObjectURL(a.href);
        }}
      >
        Export RPone JSON
      </button>
    </section>
  );
};

export default ExportPane;
