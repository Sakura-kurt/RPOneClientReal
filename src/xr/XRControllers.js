import { useEffect, useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import {
  XRControllerModelFactory,
} from "three/examples/jsm/webxr/XRControllerModelFactory";
import {
  Raycaster,
  Vector3,
  Quaternion,
  Line,
  BufferGeometry,
  LineBasicMaterial,
  Float32BufferAttribute,
} from "three";
import { useThreeStore } from "../hooks/use-three-store.hook";
import { getButtonMeshes, fireButton } from "./xrButtonRegistry";

// Walk up the parent chain to find the gltf.scene root for a hit object
function findModelRoot(object, meshes) {
  let obj = object;
  while (obj) {
    const found = meshes.find((m) => m.gltf.scene === obj);
    if (found) return found.gltf.scene;
    obj = obj.parent;
  }
  return null;
}

// Build a visible ray line for a controller
function buildRayLine() {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([0, 0, 0, 0, 0, -5], 3)
  );
  const material = new LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.5,
  });
  return new Line(geometry, material);
}

export default function XRControllers({ isPresenting }) {
  const { gl, scene } = useThree();
  const { meshes } = useThreeStore();
  const meshesRef = useRef(meshes);
  const controller0Ref = useRef(null); // right
  const controller1Ref = useRef(null); // left
  const gripRef = useRef(null);        // currently grabbed model root
  const raycaster = useRef(new Raycaster());
  const tempVec = useRef(new Vector3());

  // Grab offset (so object attaches at the point of contact, not origin)
  const grabPosOffset = useRef(new Vector3());
  const grabRotOffset = useRef(new Quaternion());

  // Two-hand scale state
  const rightSqueezing = useRef(false);
  const leftSqueezing = useRef(false);
  const initialDist = useRef(null);
  const initialScale = useRef(null);

  // Keep meshes ref current without re-running effect
  useEffect(() => { meshesRef.current = meshes; }, [meshes]);

  useEffect(() => {
    if (!isPresenting) return;

    const renderer = gl;
    const factory = new XRControllerModelFactory();

    // ── Controller 0 (right hand) ────────────────────────────────────────────
    const ctrl0 = renderer.xr.getController(0);
    const grip0 = renderer.xr.getControllerGrip(0);
    grip0.add(factory.createControllerModel(grip0));
    const ray0 = buildRayLine();
    ctrl0.add(ray0);
    scene.add(ctrl0, grip0);
    controller0Ref.current = ctrl0;

    // ── Controller 1 (left hand) ─────────────────────────────────────────────
    const ctrl1 = renderer.xr.getController(1);
    const grip1 = renderer.xr.getControllerGrip(1);
    grip1.add(factory.createControllerModel(grip1));
    const ray1 = buildRayLine();
    ctrl1.add(ray1);
    scene.add(ctrl1, grip1);
    controller1Ref.current = ctrl1;

    // ── Select (trigger) → hit VR buttons first, then select mesh ───────────
    const onSelect = () => {
      const ctrl = controller0Ref.current;
      if (!ctrl) return;
      const dir = new Vector3(0, 0, -1).applyQuaternion(ctrl.quaternion);
      raycaster.current.set(ctrl.position, dir);

      // Check VR panel buttons first
      const buttonMeshes = getButtonMeshes();
      if (buttonMeshes.length > 0) {
        const buttonHits = raycaster.current.intersectObjects(buttonMeshes, false);
        if (buttonHits.length > 0) {
          fireButton(buttonHits[0].object);
          return;
        }
      }

      // Then check scene models
      const targets = meshesRef.current.map((m) => m.gltf.scene);
      const hits = raycaster.current.intersectObjects(targets, true);
      if (hits.length > 0) {
        const root = findModelRoot(hits[0].object, meshesRef.current);
        useThreeStore.setState({ selectedMesh: root });
      } else {
        useThreeStore.setState({ selectedMesh: null });
      }
    };
    ctrl0.addEventListener("select", onSelect);

    // ── Right squeeze → grab (move + rotate) ────────────────────────────────
    const onRightSqueezeStart = () => {
      const { selectedMesh } = useThreeStore.getState();
      if (selectedMesh) {
        // Always grab the model root, even if selectedMesh is a child node
        const root = findModelRoot(selectedMesh, meshesRef.current) || selectedMesh;
        gripRef.current = root;
        rightSqueezing.current = true;
        // Record offset from controller to object at grab time
        const ctrl = controller0Ref.current;
        if (ctrl) {
          const ctrlWorldPos = new Vector3().setFromMatrixPosition(ctrl.matrixWorld);
          const ctrlWorldQuat = new Quaternion().setFromRotationMatrix(ctrl.matrixWorld);
          // Position offset in controller-local space so it rotates with your hand
          grabPosOffset.current
            .copy(root.position)
            .sub(ctrlWorldPos)
            .applyQuaternion(ctrlWorldQuat.clone().invert());
          // Rotation delta: controller-relative orientation of the object
          grabRotOffset.current
            .copy(ctrlWorldQuat)
            .invert()
            .premultiply(root.quaternion);
        }
        // Reset two-hand scale baseline whenever grip state changes
        initialDist.current = null;
        initialScale.current = null;
      }
    };
    const onRightSqueezeEnd = () => {
      rightSqueezing.current = false;
      gripRef.current = null;
      initialDist.current = null;
      initialScale.current = null;
    };
    ctrl0.addEventListener("squeezestart", onRightSqueezeStart);
    ctrl0.addEventListener("squeezeend", onRightSqueezeEnd);

    // ── Left squeeze → second grab point for two-hand scale ──────────────────
    const onLeftSqueezeStart = () => {
      leftSqueezing.current = true;
      initialDist.current = null;
      initialScale.current = null;
    };
    const onLeftSqueezeEnd = () => {
      leftSqueezing.current = false;
      initialDist.current = null;
      initialScale.current = null;
    };
    ctrl1.addEventListener("squeezestart", onLeftSqueezeStart);
    ctrl1.addEventListener("squeezeend", onLeftSqueezeEnd);

    return () => {
      ctrl0.removeEventListener("select", onSelect);
      ctrl0.removeEventListener("squeezestart", onRightSqueezeStart);
      ctrl0.removeEventListener("squeezeend", onRightSqueezeEnd);
      ctrl1.removeEventListener("squeezestart", onLeftSqueezeStart);
      ctrl1.removeEventListener("squeezeend", onLeftSqueezeEnd);
      scene.remove(ctrl0, grip0, ctrl1, grip1);
    };
  }, [isPresenting, gl, scene]);

  // Per-frame: move/rotate grabbed model, or two-hand scale
  useFrame(() => {
    if (!isPresenting || !gripRef.current) return;

    const ctrl0 = controller0Ref.current;
    const ctrl1 = controller1Ref.current;
    if (!ctrl0) return;

    const mesh = gripRef.current;

    // ── Two-hand scale (both grips held) ─────────────────────────────────────
    if (rightSqueezing.current && leftSqueezing.current && ctrl1) {
      tempVec.current.setFromMatrixPosition(ctrl0.matrixWorld);
      const pos0 = tempVec.current.clone();
      const pos1 = new Vector3().setFromMatrixPosition(ctrl1.matrixWorld);
      const currentDist = pos0.distanceTo(pos1);

      if (initialDist.current === null) {
        // Record baseline on the first frame both grips are held
        initialDist.current = currentDist;
        initialScale.current = mesh.scale.x; // assume uniform scale
      } else {
        const factor = currentDist / initialDist.current;
        const newScale = initialScale.current * factor;
        mesh.scale.setScalar(newScale);
      }
      return; // skip move/rotate while scaling
    }

    // Reset scale baseline when left hand releases
    if (!leftSqueezing.current) {
      initialDist.current = null;
      initialScale.current = null;
    }

    // ── Single-hand: move + rotate (with contact-point offset) ───────────────
    const ctrlWorldPos = new Vector3().setFromMatrixPosition(ctrl0.matrixWorld);
    const ctrlWorldQuat = new Quaternion().setFromRotationMatrix(ctrl0.matrixWorld);
    // Rotate the stored local offset back into world space and add to controller pos
    mesh.position.copy(grabPosOffset.current.clone().applyQuaternion(ctrlWorldQuat)).add(ctrlWorldPos);
    // Apply rotation delta on top of current controller orientation
    mesh.quaternion.copy(ctrlWorldQuat).multiply(grabRotOffset.current);
  });

  return null;
}
