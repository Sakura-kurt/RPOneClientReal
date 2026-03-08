import { useEffect, useState } from "react";
import useAssetLibrary from "../../hooks/use-asset-library.hook";
import "./AssetBrowser.scss";

const AssetCard = ({ asset, onAdd, isLoading, isLoaded }) => {
  const sizeKb = asset.metadata?.file_size
    ? `${(asset.metadata.file_size / 1024).toFixed(0)} KB`
    : null;

  return (
    <div className="asset-card">
      <div className="asset-card__thumb">
        <img
          src={asset.thumbnail_url}
          alt={asset.name}
          loading="lazy"
          onError={(e) => { e.target.style.display = "none"; }}
        />
      </div>
      <div className="asset-card__info">
        <p className="asset-card__name" title={asset.name}>
          {asset.name}
        </p>
        {sizeKb && <p className="asset-card__size">{sizeKb}</p>}
      </div>
      <button
        className={`asset-card__add${isLoaded ? " loaded" : ""}${isLoading ? " loading" : ""}`}
        onClick={() => onAdd(asset)}
        disabled={isLoading}
        title="Add to scene"
      >
        {isLoading ? "..." : isLoaded ? "✓" : "+"}
      </button>
    </div>
  );
};

const AssetBrowser = () => {
  const {
    projects,
    projectsLoading,
    projectsError,
    fetchProjects,
    assets,
    assetsLoading,
    assetsError,
    fetchAssets,
    addAssetToScene,
    loadingIds,
    loadedIds,
  } = useAssetLibrary();

  const [selectedProject, setSelectedProject] = useState(null);
  const [search, setSearch] = useState("");

  // Fetch the collection list once on mount
  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  // When the selected project changes, fetch its assets
  useEffect(() => {
    if (selectedProject) {
      fetchAssets(selectedProject.asset_data_file);
      setSearch("");
    }
  }, [selectedProject, fetchAssets]);

  const filteredAssets = assets.filter((a) =>
    a.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <section className="asset-browser">
      <h3>Asset Library</h3>
      <p className="asset-browser__subtitle">
        Free CC0 assets — no attribution required
      </p>

      {/* Collection picker */}
      <div className="asset-browser__picker">
        <label>Collection</label>
        {projectsLoading && <span className="asset-browser__status">Loading...</span>}
        {projectsError && <span className="asset-browser__error">{projectsError}</span>}
        {!projectsLoading && (
          <select
            value={selectedProject?.id || ""}
            onChange={(e) => {
              const proj = projects.find((p) => p.id === e.target.value);
              setSelectedProject(proj || null);
            }}
          >
            <option value="">— pick a collection —</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        {selectedProject && (
          <p className="asset-browser__desc">{selectedProject.description}</p>
        )}
      </div>

      {/* Search within collection */}
      {assets.length > 0 && (
        <div className="asset-browser__search">
          <input
            type="text"
            placeholder="Search assets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span>{filteredAssets.length} / {assets.length}</span>
        </div>
      )}

      {/* Asset grid */}
      <div className="asset-browser__grid">
        {assetsLoading && (
          <p className="asset-browser__status">Loading assets...</p>
        )}
        {assetsError && (
          <p className="asset-browser__error">{assetsError}</p>
        )}
        {!assetsLoading && !selectedProject && (
          <p className="asset-browser__hint">Select a collection above to browse models</p>
        )}
        {!assetsLoading &&
          filteredAssets.map((asset) => (
            <AssetCard
              key={asset.id}
              asset={asset}
              onAdd={addAssetToScene}
              isLoading={loadingIds.has(asset.id)}
              isLoaded={loadedIds.has(asset.id)}
            />
          ))}
      </div>
    </section>
  );
};

export default AssetBrowser;
