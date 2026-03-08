import { useEffect, useRef, useState } from "react";

/**
 * Detects WebXR support and manages the immersive-vr session lifecycle.
 * Requests dom-overlay so HTML panels remain visible in the headset.
 */
export default function useXRSession(overlayRef) {
  const [isSupported, setIsSupported] = useState(false);
  const [isPresenting, setIsPresenting] = useState(false);
  const sessionRef = useRef(null);

  useEffect(() => {
    if (!navigator.xr) return;
    navigator.xr
      .isSessionSupported("immersive-vr")
      .then((supported) => setIsSupported(supported))
      .catch(() => setIsSupported(false));
  }, []);

  const startSession = async (renderer) => {
    if (!isSupported || isPresenting) return;
    try {
      const sessionInit = {
        optionalFeatures: [
          "local-floor",
          "bounded-floor",
          "hand-tracking",
          "layers",
          "dom-overlay",
        ],
      };
      // Attach dom-overlay root if the element is available
      if (overlayRef?.current) {
        sessionInit.domOverlay = { root: overlayRef.current };
      }
      const session = await navigator.xr.requestSession(
        "immersive-vr",
        sessionInit
      );
      sessionRef.current = session;
      await renderer.xr.setSession(session);
      setIsPresenting(true);

      session.addEventListener("end", () => {
        sessionRef.current = null;
        setIsPresenting(false);
      });
    } catch (err) {
      console.warn("XR session failed:", err);
    }
  };

  const endSession = () => {
    if (sessionRef.current) {
      sessionRef.current.end();
    }
  };

  return { isSupported, isPresenting, startSession, endSession };
}
