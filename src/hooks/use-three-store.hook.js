import create from "zustand";
import { Box3 } from "three";

const reader = new FileReader();

let _uid = 0;
const nextId = () => `model_${++_uid}_${Date.now()}`;

export const useThreeStore = create((set) => ({
  background: undefined,
  isTexture: false,
  meshes: [],        // [{ id, gltf, name, sReference, uploadStatus }]
  selectedMesh: null,
  showGrid: true,
  infinteGrid: false,
  showGizmo: true,
  renderScene: false,
  enableLinear: false,
  enableFlat: false,
  enableLegacy: false,
  // preserve drawing buffer
  enbalePDB: false,
  // logarithmic depth buffer
  enableLDP: false,
  controlType: "translate",

  addMesh: (gltf, name = "Model") => {
    // Snap the model's bottom to y=0 (ground level) regardless of its origin
    const box = new Box3().setFromObject(gltf.scene);
    if (box.min.y !== Infinity) {
      gltf.scene.position.y -= box.min.y;
    }
    set((state) => ({
      meshes: [
        ...state.meshes,
        { id: nextId(), gltf, name, sReference: null, uploadStatus: null },
      ],
      renderScene: true,
    }));
  },

  removeMesh: (id) => {
    set((state) => {
      const newMeshes = state.meshes.filter((m) => m.id !== id);
      return {
        meshes: newMeshes,
        renderScene: newMeshes.length > 0,
        selectedMesh: null,
      };
    });
  },

  setMeshUpload: (id, uploadStatus, sReference = null) => {
    set((state) => ({
      meshes: state.meshes.map((m) =>
        m.id === id
          ? { ...m, uploadStatus, sReference: sReference ?? m.sReference }
          : m
      ),
    }));
  },

  changeBackground: (input) => {
    if (input.target.value.charAt(0) === "#") {
      return set(() => ({
        isTexture: false,
        background: input.target.value,
      }));
    }

    const file = input.target.files[0];

    if (file.name.slice(-4) !== ".hdr") {
      return alert("Uploaded file must be a .hdr file type");
    }

    reader.onload = function (e) {
      set({ isTexture: true, background: e.target.result });
    };

    reader.readAsDataURL(file);
  },

  resetBackground: () => {
    set({ isTexture: false, background: "#333333" });
  },
}));
