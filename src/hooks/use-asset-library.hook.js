import { useState, useCallback } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useThreeStore } from "./use-three-store.hook";

const BASE_URL =
  "https://raw.githubusercontent.com/ToxSam/open-source-3d-assets/main/data";

// Cache fetched JSON so switching collections doesn't re-fetch
const cache = {};

async function fetchJSON(url) {
  if (cache[url]) return cache[url];
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}`);
  const data = await res.json();
  cache[url] = data;
  return data;
}

export default function useAssetLibrary() {
  const { addMesh } = useThreeStore();

  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState(null);

  const [assets, setAssets] = useState([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [assetsError, setAssetsError] = useState(null);

  // Track which asset ids are currently being loaded into the scene
  const [loadingIds, setLoadingIds] = useState(new Set());
  const [loadedIds, setLoadedIds] = useState(new Set());

  const fetchProjects = useCallback(async () => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const data = await fetchJSON(`${BASE_URL}/projects.json`);
      setProjects(data);
    } catch (err) {
      setProjectsError(err.message);
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  const fetchAssets = useCallback(async (assetDataFile) => {
    setAssetsLoading(true);
    setAssetsError(null);
    setAssets([]);
    try {
      const data = await fetchJSON(`${BASE_URL}/${assetDataFile}`);
      setAssets(data);
    } catch (err) {
      setAssetsError(err.message);
    } finally {
      setAssetsLoading(false);
    }
  }, []);

  const addAssetToScene = useCallback(
    (asset) => {
      const { id, name, model_file_url } = asset;

      setLoadingIds((prev) => new Set(prev).add(id));

      const loader = new GLTFLoader();
      loader.setCrossOrigin("anonymous");
      loader.load(
        model_file_url,
        (gltf) => {
          addMesh(gltf, name);
          setLoadingIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          setLoadedIds((prev) => new Set(prev).add(id));
        },
        undefined,
        () => {
          setLoadingIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }
      );
    },
    [addMesh]
  );

  return {
    // Collections
    projects,
    projectsLoading,
    projectsError,
    fetchProjects,
    // Assets in selected collection
    assets,
    assetsLoading,
    assetsError,
    fetchAssets,
    // Scene loading state per asset
    addAssetToScene,
    loadingIds,
    loadedIds,
  };
}
