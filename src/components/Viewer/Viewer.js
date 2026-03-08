import { useCallback, useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import MeshLoader from "../MeshLoader";
import "./Viewer.scss";
import Editor from "./Editor";
import { useThreeStore } from "../../hooks/use-three-store.hook";
import { useXRSession, XRControllers, XREntry, GLCapture, VRPanel } from "../../xr";

const Viewer = () => {
  const {
    renderScene,
    enablePDB,
    enableLDP,
    enableLinear,
    enableFlat,
    enableLegacy,
  } = useThreeStore();

  const glRef = useRef(null);
  const overlayRef = useRef(null);
  useEffect(() => {
    overlayRef.current = document.getElementById("xr-overlay");
  }, []);
  const { isSupported, isPresenting, startSession, endSession } = useXRSession(overlayRef);

  const handleGL = useCallback((gl) => {
    glRef.current = gl;
  }, []);

  return (
    <main className={"viewer"}>
      {/* XR button lives outside Canvas — no reconciler conflict */}
      <XREntry
        isSupported={isSupported}
        isPresenting={isPresenting}
        onEnter={() => glRef.current && startSession(glRef.current)}
        onExit={endSession}
      />

      {!renderScene ? (
        <MeshLoader />
      ) : (
        <Canvas
          shadows
          gl={{
            preserveDrawingBuffer: enablePDB,
            logarithmicDepthBuffer: enableLDP,
          }}
          onCreated={({ gl }) => { gl.xr.enabled = true; }}
          linear={enableLinear}
          flat={enableFlat}
          legacy={enableLegacy}
        >
          {/* Captures gl ref so XR session can be started from outside Canvas */}
          <GLCapture onGL={handleGL} />
          <Editor isXRPresenting={isPresenting} />
          <XRControllers isPresenting={isPresenting} />
          <VRPanel isPresenting={isPresenting} onExit={endSession} />
        </Canvas>
      )}
    </main>
  );
};

export default Viewer;
