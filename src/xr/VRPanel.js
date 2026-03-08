import { useRef, useState, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { Box3, Euler, Vector3 } from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter";
import { useThreeStore } from "../hooks/use-three-store.hook";
import useAssetLibrary from "../hooks/use-asset-library.hook";
import { registerButton, unregisterButton } from "./xrButtonRegistry";

const ROW_H = 0.10;
const BTN_H = 0.065;
const PANEL_W = 1.5;
const ASSETS_PER_PAGE = 5;

// ─── Palette ──────────────────────────────────────────────────────────────────
const C = {
  panelBg:      "#0c0b09",
  frameBorder:  "#2e2418",
  headerBg:     "#161210",
  divider:      "#2a2218",
  titleText:    "#e8d5a8",
  dimText:      "#6a6050",
  itemText:     "#d8cfc0",
  tabActive:    "#3a2d1a",
  tabInactive:  "#141210",
  tabAccent:    "#c49a4a",
  btnUpload:    "#1c2e3d",
  btnUploaded:  "#162b1e",
  btnUploading: "#252520",
  btnDelete:    "#3a1818",
  btnAdd:       "#162b1e",
  btnNav:       "#201c14",
  btnExport:    "#1c2535",
  btnExit:      "#3a1818",
  btnUploadAll: "#1c2e3d",
};

// ─── Export helpers ───────────────────────────────────────────────────────────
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

function buildRPoneJSON(meshes) {
  const children = meshes.map(({ gltf, name, sReference }) => {
    const { x: px, y: py, z: pz } = gltf.scene.position;
    const { x: qx, y: qy, z: qz, w: qw } = gltf.scene.quaternion;
    const { x: sx, y: sy, z: sz } = gltf.scene.scale;
    const boundSize = new Box3().setFromObject(gltf.scene).getSize(new Vector3());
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
      sName: "VR Scene",
      pTransform: { aPosition: [0, 0, 0], aRotation: [0, 0, 0, 1], aScale: [1, 1, 1] },
      aBound: [999, 999, 999],
      aChildren: children,
      wClass: 73,
      twObjectIx: 0,
    },
  ];
}

// ─── Thin divider line ────────────────────────────────────────────────────────
function Divider({ y, z = 0.002 }) {
  return (
    <mesh position={[0, y, z]}>
      <planeGeometry args={[PANEL_W - 0.08, 0.003]} />
      <meshBasicMaterial color={C.divider} />
    </mesh>
  );
}

// ─── Reusable VR button ───────────────────────────────────────────────────────
function VRButton({ label, position, color, onClick, width = 0.18, fontSize = 0.028 }) {
  const meshRef = useRef();

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    registerButton(mesh.uuid, mesh, onClick);
    return () => unregisterButton(mesh.uuid);
  }, [onClick]);

  return (
    <group position={position}>
      {/* Button body */}
      <mesh ref={meshRef}>
        <planeGeometry args={[width, BTN_H]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {/* Subtle top-edge highlight */}
      <mesh position={[0, BTN_H / 2 - 0.002, 0.001]}>
        <planeGeometry args={[width, 0.003]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.06} />
      </mesh>
      <Text
        position={[0, 0, 0.003]}
        fontSize={fontSize}
        color="#e8dfd0"
        anchorX="center"
        anchorY="middle"
        maxWidth={width - 0.012}
      >
        {label}
      </Text>
    </group>
  );
}

// ─── Main panel ───────────────────────────────────────────────────────────────
export default function VRPanel({ isPresenting, onExit }) {
  const groupRef = useRef();
  const { camera } = useThree();
  const targetPosRef = useRef(null);

  const { meshes, removeMesh, setMeshUpload } = useThreeStore();

  const { projects, fetchProjects, assets, fetchAssets, addAssetToScene, loadingIds } =
    useAssetLibrary();

  const [activeTab, setActiveTab] = useState("scene");
  const [selectedProject, setSelectedProject] = useState(null);
  const [assetPage, setAssetPage] = useState(0);
  const [uploadingIds, setUploadingIds] = useState(new Set());
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = (text, color = "#4a9a6a") => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ text, color });
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (isPresenting) fetchProjects();
  }, [isPresenting, fetchProjects]);

  useEffect(() => {
    if (projects.length > 0 && !selectedProject) {
      const first = projects[0];
      setSelectedProject(first);
      fetchAssets(first.asset_data_file);
    }
  }, [projects, selectedProject, fetchAssets]);

  useEffect(() => { setAssetPage(0); }, [assets]);

  // Reset on VR entry so panel snaps into position immediately
  useEffect(() => {
    if (isPresenting) targetPosRef.current = null;
  }, [isPresenting]);

  // Helper: apply lying-flat transform toward the camera
  const applyDeskTransform = (group, camPos, targetPos) => {
    const dx = camPos.x - targetPos.x;
    const dz = camPos.z - targetPos.z;
    const yaw = Math.atan2(dx, dz);
    // 'YXZ': yaw around world-Y first, then tilt around the new X — correct desk angle
    // -Math.PI * 0.28 ≈ 50° from vertical = ~40° from flat
    group.rotation.copy(new Euler(-Math.PI * 0.28, yaw, 0, "YXZ"));
  };

  // Lazy-follow with smooth lerp; rotation only updates on placement
  useFrame(() => {
    if (!isPresenting || !groupRef.current) return;

    const group = groupRef.current;
    const camForward = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    camForward.y = 0;
    camForward.normalize();

    // Target: 0.9 m ahead, offset 0.5 m to the left, 0.5 m below eye
    const camLeft = new Vector3(-1, 0, 0).applyQuaternion(camera.quaternion);
    camLeft.y = 0;
    camLeft.normalize();
    const deskTarget = camera.position.clone()
      .addScaledVector(camForward, 0.9)
      .addScaledVector(camLeft, 0.5);
    deskTarget.y = camera.position.y - 0.5;

    if (!targetPosRef.current) {
      // First frame — snap immediately and set rotation once
      targetPosRef.current = deskTarget.clone();
      group.position.copy(deskTarget);
      applyDeskTransform(group, camera.position, deskTarget);
    } else {
      // Lazy follow: reposition only when panel drifts >~75° off-center
      const toPanel = new Vector3().subVectors(group.position, camera.position);
      toPanel.y = 0;
      if (toPanel.length() > 0.01) toPanel.normalize();
      if (toPanel.dot(camForward) < -0.87) {
        targetPosRef.current.copy(deskTarget);
        // Update rotation only when repositioning
        applyDeskTransform(group, camera.position, deskTarget);
      }
      // Smooth position lerp only — rotation stays fixed between placements
      group.position.lerp(targetPosRef.current, 0.03);
    }
  });

  if (!isPresenting) return null;

  // ── Upload a model to the RPone server ─────────────────────────────────────
  const handleUpload = async (id, gltf, name) => {
    setUploadingIds((prev) => new Set(prev).add(id));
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
      showToast(`✓ Uploaded: ${name}`);
    } catch {
      setMeshUpload(id, "error");
      showToast(`✗ Failed: ${name}`, "#9a3a3a");
    } finally {
      setUploadingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  // ── Upload all pending models ───────────────────────────────────────────────
  const handleUploadAll = () => {
    meshes
      .filter((m) => m.uploadStatus !== "done" && !uploadingIds.has(m.id))
      .forEach(({ id, gltf, name }) => handleUpload(id, gltf, name));
  };

  // ── Export RPone Scene JSON ─────────────────────────────────────────────────
  const handleExportJSON = () => {
    if (meshes.length === 0) return;
    const json = buildRPoneJSON(meshes);
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "scene.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // ── Layout ──────────────────────────────────────────────────────────────────
  const pagedAssets = assets.slice(
    assetPage * ASSETS_PER_PAGE,
    (assetPage + 1) * ASSETS_PER_PAGE
  );
  const totalPages = Math.ceil(assets.length / ASSETS_PER_PAGE);

  let contentRows;
  if (activeTab === "scene") {
    contentRows = Math.max(meshes.length, 1) + 2 + (meshes.length > 0 ? 1 : 0);
  } else if (activeTab === "assets") {
    contentRows = pagedAssets.length + 3 + (totalPages > 1 ? 1 : 0);
  } else {
    contentRows = 4;
  }

  const panelH = 0.20 + contentRows * ROW_H;
  const topY = panelH / 2 - 0.07;

  // Header strip height covers title + tab row
  const headerH = ROW_H * 1.9;
  const headerY = topY - headerH / 2 + 0.04;

  return (
    <group ref={groupRef}>
      {/* Outer border frame */}
      <mesh position={[0, 0, -0.001]}>
        <planeGeometry args={[PANEL_W + 0.018, panelH + 0.018]} />
        <meshBasicMaterial color={C.frameBorder} />
      </mesh>

      {/* Panel background */}
      <mesh>
        <planeGeometry args={[PANEL_W, panelH]} />
        <meshBasicMaterial color={C.panelBg} transparent opacity={0.97} />
      </mesh>

      {/* Header strip behind title + tabs */}
      <mesh position={[0, headerY, 0.001]}>
        <planeGeometry args={[PANEL_W, headerH]} />
        <meshBasicMaterial color={C.headerBg} />
      </mesh>

      {/* Title */}
      <Text
        position={[0, topY, 0.004]}
        fontSize={0.044}
        color={C.titleText}
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.06}
      >
        SCENE EDITOR
      </Text>

      {/* Divider below title */}
      <Divider y={topY - ROW_H * 0.62} />

      {/* Tabs */}
      <VRButton
        label="SCENE"
        position={[-0.42, topY - ROW_H, 0.003]}
        color={activeTab === "scene" ? C.tabActive : C.tabInactive}
        fontSize={0.026}
        onClick={() => setActiveTab("scene")}
      />
      <VRButton
        label="ASSETS"
        position={[0, topY - ROW_H, 0.003]}
        color={activeTab === "assets" ? C.tabActive : C.tabInactive}
        fontSize={0.026}
        onClick={() => setActiveTab("assets")}
      />
      <VRButton
        label="EXPORT"
        position={[0.42, topY - ROW_H, 0.003]}
        color={activeTab === "export" ? C.tabActive : C.tabInactive}
        fontSize={0.026}
        onClick={() => setActiveTab("export")}
      />

      {/* Active tab accent dot */}
      <mesh position={[
        activeTab === "scene" ? -0.42 : activeTab === "assets" ? 0 : 0.42,
        topY - ROW_H - BTN_H / 2 - 0.005,
        0.004,
      ]}>
        <planeGeometry args={[0.04, 0.004]} />
        <meshBasicMaterial color={C.tabAccent} />
      </mesh>

      {/* Divider below tabs */}
      <Divider y={topY - ROW_H * 1.58} />

      {/* ── SCENE TAB ──────────────────────────────────────────────────────── */}
      {activeTab === "scene" && (
        <group>
          {meshes.length === 0 && (
            <Text
              position={[0, topY - ROW_H * 2, 0.003]}
              fontSize={0.030}
              color={C.dimText}
              anchorX="center"
            >
              No models loaded
            </Text>
          )}
          {meshes.map((m, i) => {
            const y = topY - ROW_H * (2 + i);
            const isUploading = uploadingIds.has(m.id);
            const uploadLabel =
              m.uploadStatus === "done" ? "✓ Done" : isUploading ? "..." : "Upload";
            const uploadColor =
              m.uploadStatus === "done" ? C.btnUploaded : isUploading ? C.btnUploading : C.btnUpload;
            return (
              <group key={m.id}>
                {/* Row stripe for readability */}
                {i % 2 === 0 && (
                  <mesh position={[0, y, 0.001]}>
                    <planeGeometry args={[PANEL_W, ROW_H - 0.01]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={0.018} />
                  </mesh>
                )}
                <Text
                  position={[-0.30, y, 0.003]}
                  fontSize={0.027}
                  color={C.itemText}
                  anchorX="left"
                  anchorY="middle"
                  maxWidth={0.52}
                >
                  {m.name}
                </Text>
                <VRButton
                  label={uploadLabel}
                  position={[0.28, y, 0.003]}
                  color={uploadColor}
                  onClick={() =>
                    !isUploading && m.uploadStatus !== "done" && handleUpload(m.id, m.gltf, m.name)
                  }
                />
                <VRButton
                  label="Remove"
                  position={[0.50, y, 0.003]}
                  color={C.btnDelete}
                  onClick={() => removeMesh(m.id)}
                />
              </group>
            );
          })}
          {meshes.length > 0 && (
            <>
              <Divider y={topY - ROW_H * (2 + meshes.length) - 0.018} />
              <VRButton
                label="Upload All"
                position={[0, topY - ROW_H * (2 + meshes.length), 0.003]}
                width={0.36}
                color={meshes.every((m) => m.uploadStatus === "done") ? C.btnUploaded : C.btnUploadAll}
                onClick={handleUploadAll}
              />
            </>
          )}
        </group>
      )}

      {/* ── ASSETS TAB ─────────────────────────────────────────────────────── */}
      {activeTab === "assets" && (
        <group>
          {/* Collection picker */}
          <VRButton
            label="‹"
            position={[-0.60, topY - ROW_H * 2, 0.003]}
            color={C.btnNav}
            fontSize={0.036}
            onClick={() => {
              const idx = projects.indexOf(selectedProject);
              const prev = projects[(idx - 1 + projects.length) % projects.length];
              setSelectedProject(prev);
              fetchAssets(prev.asset_data_file);
            }}
          />
          <Text
            position={[0, topY - ROW_H * 2, 0.003]}
            fontSize={0.028}
            color={C.titleText}
            anchorX="center"
            maxWidth={0.85}
            letterSpacing={0.02}
          >
            {selectedProject?.name || "Loading..."}
          </Text>
          <VRButton
            label="›"
            position={[0.60, topY - ROW_H * 2, 0.003]}
            color={C.btnNav}
            fontSize={0.036}
            onClick={() => {
              const idx = projects.indexOf(selectedProject);
              const next = projects[(idx + 1) % projects.length];
              setSelectedProject(next);
              fetchAssets(next.asset_data_file);
            }}
          />

          <Divider y={topY - ROW_H * 2.58} />

          {/* Asset list */}
          {pagedAssets.map((asset, i) => {
            const y = topY - ROW_H * (3 + i);
            const isLoading = loadingIds.has(asset.id);
            return (
              <group key={asset.id}>
                {i % 2 === 0 && (
                  <mesh position={[0, y, 0.001]}>
                    <planeGeometry args={[PANEL_W, ROW_H - 0.01]} />
                    <meshBasicMaterial color="#ffffff" transparent opacity={0.018} />
                  </mesh>
                )}
                <Text
                  position={[-0.30, y, 0.003]}
                  fontSize={0.026}
                  color={C.itemText}
                  anchorX="left"
                  anchorY="middle"
                  maxWidth={0.70}
                >
                  {asset.name}
                </Text>
                <VRButton
                  label={isLoading ? "..." : "+ Add"}
                  position={[0.50, y, 0.003]}
                  color={isLoading ? C.btnUploading : C.btnAdd}
                  onClick={() => !isLoading && addAssetToScene(asset)}
                />
              </group>
            );
          })}

          {/* Pagination */}
          {totalPages > 1 && (
            <group>
              <Divider y={topY - ROW_H * (3 + ASSETS_PER_PAGE) - 0.018} />
              <VRButton
                label="‹ Prev"
                position={[-0.22, topY - ROW_H * (3 + ASSETS_PER_PAGE), 0.003]}
                color={assetPage > 0 ? C.btnNav : C.tabInactive}
                onClick={() => assetPage > 0 && setAssetPage((p) => p - 1)}
              />
              <Text
                position={[0, topY - ROW_H * (3 + ASSETS_PER_PAGE), 0.003]}
                fontSize={0.026}
                color={C.dimText}
                anchorX="center"
              >
                {assetPage + 1} / {totalPages}
              </Text>
              <VRButton
                label="Next ›"
                position={[0.22, topY - ROW_H * (3 + ASSETS_PER_PAGE), 0.003]}
                color={assetPage < totalPages - 1 ? C.btnNav : C.tabInactive}
                onClick={() => assetPage < totalPages - 1 && setAssetPage((p) => p + 1)}
              />
            </group>
          )}
        </group>
      )}

      {/* ── EXPORT TAB ─────────────────────────────────────────────────────── */}
      {activeTab === "export" && (
        <group>
          <Text
            position={[0, topY - ROW_H * 2, 0.003]}
            fontSize={0.028}
            color={C.dimText}
            anchorX="center"
          >
            {meshes.length} model{meshes.length !== 1 ? "s" : ""} in scene
          </Text>
          <Divider y={topY - ROW_H * 2.55} />
          <VRButton
            label="Export RPone JSON"
            position={[0, topY - ROW_H * 3, 0.003]}
            width={0.42}
            fontSize={0.027}
            color={meshes.length > 0 ? C.btnExport : C.tabInactive}
            onClick={handleExportJSON}
          />
          <Text
            position={[0, topY - ROW_H * 4, 0.003]}
            fontSize={0.022}
            color={C.dimText}
            anchorX="center"
          >
            Downloads scene.json to device
          </Text>
        </group>
      )}

      {/* Toast notification */}
      {toast && (
        <group position={[0, panelH / 2 + 0.06, 0.003]}>
          <mesh>
            <planeGeometry args={[PANEL_W, 0.07]} />
            <meshBasicMaterial color={toast.color} transparent opacity={0.92} />
          </mesh>
          <Text position={[0, 0, 0.002]} fontSize={0.028} color="#ffffff" anchorX="center" anchorY="middle">
            {toast.text}
          </Text>
        </group>
      )}

      {/* Divider above exit */}
      <Divider y={-panelH / 2 + 0.115} />

      {/* Exit VR */}
      <VRButton
        label="EXIT VR"
        position={[0, -panelH / 2 + 0.05, 0.003]}
        width={0.22}
        fontSize={0.026}
        color={C.btnExit}
        onClick={onExit}
      />
    </group>
  );
}
