import OptionsSelector from "../OptionsSelector";
import { ExportPane, ScenePane, SettingsPane } from "../ScenePanes";
import { AssetBrowser } from "../AssetBrowser";
import { TripoPanel } from "../TripoPanel";
import { usePaneSelector } from "../../hooks/use-pane-selector.hook";
import "./SceneOptions.scss";

const SceneOptions = () => {
  const { selectedOption, setSelectedOption } = usePaneSelector("SCENE");

  return (
    <nav className='scene-options'>
      <OptionsSelector
        isTop
        options={["SCENE", "ASSETS", "GENERATE", "EXPORT", "SETTINGS"]}
        selectedOption={selectedOption}
        setSelectedOption={(option) => setSelectedOption(option)}
      />
      {selectedOption === "SCENE" && <ScenePane />}
      {selectedOption === "ASSETS" && <AssetBrowser />}
      {selectedOption === "GENERATE" && <TripoPanel />}
      {selectedOption === "EXPORT" && <ExportPane />}
      {selectedOption === "SETTINGS" && <SettingsPane />}
    </nav>
  );
};

export default SceneOptions;
