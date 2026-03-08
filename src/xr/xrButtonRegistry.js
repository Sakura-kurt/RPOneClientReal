/**
 * Module-level registry of VR button meshes.
 * VRPanel registers meshes here; XRControllers raycasts against them.
 */
const buttons = new Map(); // mesh.uuid → { mesh, onClick }

export const registerButton = (uuid, mesh, onClick) => {
  buttons.set(uuid, { mesh, onClick });
};

export const unregisterButton = (uuid) => {
  buttons.delete(uuid);
};

export const getButtonMeshes = () =>
  [...buttons.values()].map((b) => b.mesh);

export const fireButton = (mesh) => {
  const entry = buttons.get(mesh.uuid);
  entry?.onClick();
};
