import { useEffect } from "react";
import { useThree } from "@react-three/fiber";

/**
 * Lives inside the R3F Canvas. Captures the gl renderer and passes it up
 * via a callback so XR session management can live outside the Canvas.
 */
export default function GLCapture({ onGL }) {
  const { gl } = useThree();
  useEffect(() => { onGL(gl); }, [gl, onGL]);
  return null;
}
