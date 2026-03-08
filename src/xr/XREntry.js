import "./XREntry.css";

/**
 * Pure DOM button rendered outside the R3F Canvas.
 * Only visible on XR-capable browsers/devices.
 */
export default function XREntry({ isSupported, isPresenting, onEnter, onExit }) {
  if (!isSupported) return null;

  return (
    <button
      className={`xr-entry-btn${isPresenting ? " xr-entry-btn--exit" : ""}`}
      onClick={() => (isPresenting ? onExit() : onEnter())}
    >
      {isPresenting ? "Exit VR" : "Enter VR"}
    </button>
  );
}
