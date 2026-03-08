import { useRef, useState } from "react";
import {
  Environment,
  GizmoHelper,
  GizmoViewport,
  OrbitControls,
  Grid,
  Select,
  TransformControls,
  useHelper,
} from "@react-three/drei";
import { BoxHelper } from "three";
import { useThreeStore } from "../../hooks/use-three-store.hook";

// Renders a yellow bounding box around the currently selected object
const SelectionBox = ({ mesh }) => {
  const ref = useRef(mesh);
  useHelper(ref, BoxHelper, "yellow");
  return null;
};

// Walk up the parent chain to find the root gltf.scene for a clicked node
const findModelRoot = (node, meshes) => {
  let obj = node;
  while (obj) {
    const found = meshes.find((m) => m.gltf.scene === obj);
    if (found) return found.gltf.scene;
    obj = obj.parent;
  }
  return node;
};

const Editor = ({ isXRPresenting = false }) => {
  const [orbitControlsEnabled, setOrbitControlsEnabled] = useState(true);

  const { meshes, showGrid, infinteGrid, selectedMesh, controlType, showGizmo } =
    useThreeStore();

  const background = useThreeStore((state) => state.background);
  const isTexture = useThreeStore((state) => state.isTexture);

  // Always operate on the whole model root, not an individual child node
  const modelRoot = selectedMesh ? findModelRoot(selectedMesh, meshes) : null;

  return (
    <>
      {/* Transform gizmo for selected object — disabled in XR (controllers take over) */}
      {modelRoot && !isXRPresenting && (
        <TransformControls
          onMouseUp={() => setOrbitControlsEnabled(true)}
          onMouseDown={() => setOrbitControlsEnabled(false)}
          mode={controlType}
          object={modelRoot}
        />
      )}
      {/* Yellow bounding box on selected object */}
      {modelRoot && <SelectionBox mesh={modelRoot} />}
      {orbitControlsEnabled && !isXRPresenting && <OrbitControls />}

      {/* Lights */}
      <ambientLight intensity={1} />
      <directionalLight color='white' position={[-2, -3, 5]} />

      {/* Background */}
      {background && !isTexture && (
        <color attach='background' args={[background]} />
      )}
      {isTexture && (
        <Environment
          background
          ground={{ height: 15, radius: 80, scale: 200 }}
          files={background}
        />
      )}

      {/* All loaded models — click any mesh to select it */}
      <Select
        box
        multiple
        onChange={(selectedArr) =>
          selectedArr.length > 0
            ? useThreeStore.setState({ selectedMesh: selectedArr[0] })
            : useThreeStore.setState({ selectedMesh: null })
        }
      >
        {meshes.map(({ id, gltf }) => (
          <primitive key={id} object={gltf.scene} />
        ))}
      </Select>
      {/* Grid */}
      {showGrid && (
        <Grid
          position-y={0}
          args={[10.5, 10.5]}
          cellSize={0.35}
          cellThickness={1}
          cellColor='#6f6f6f'
          sectionSize={2.75}
          sectionThickness={1.5}
          fadeDistance={10}
          fadeStrength={1}
          followCamera={false}
          infiniteGrid={infinteGrid}
          receiveShadow
        />
      )}
      {/* Gizmo */}
      {showGizmo && (
        <GizmoHelper alignment='bottom-right' margin={[80, 80]}>
          <GizmoViewport
            axisColors={["red", "green", "blue"]}
            labelColor='black'
          />
        </GizmoHelper>
      )}
    </>
  );
};

export default Editor;
