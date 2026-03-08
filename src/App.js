import SceneOptions from "./components/SceneOptions";
import Viewer from "./components/Viewer/Viewer";
import ControlOptions from "./components/ControlOptions";

import "./App.scss";

const App = () => {
  return (
    <main className='App'>
      <Viewer></Viewer>
      <div id="xr-overlay">
        <SceneOptions></SceneOptions>
        <ControlOptions></ControlOptions>
      </div>
    </main>
  );
};

export default App;
