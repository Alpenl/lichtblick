import Panel from "@lichtblick/suite-base/components/Panel";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

import {
  SceneUpdateSummaryPanel,
  SceneUpdateSummaryPanelConfig,
  SceneUpdateSummaryPanelDefinition,
} from "../SceneUpdateSummary/shared";

const DEFINITION: SceneUpdateSummaryPanelDefinition = {
  panelTitle: "Object mesh summary",
  rawMessagesTitle: "Object Mesh Raw Messages",
  noTopicMessage: "No object mesh topic configured.",
  waitingMessage: "Waiting for next object mesh update…",
  blockedTopicHealthMessage:
    "Object comparison and object mesh inspection stay blocked until this topic resolves to foxglove.SceneUpdate.",
  emptyTopicHealthMessage:
    "Object comparison and object mesh inspection stay blank until this topic publishes scene entities.",
};

type ObjectMeshPanelProps = {
  config: SceneUpdateSummaryPanelConfig;
  saveConfig: SaveConfig<SceneUpdateSummaryPanelConfig>;
};

function ObjectMeshPanel(props: ObjectMeshPanelProps): React.JSX.Element {
  return <SceneUpdateSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: SceneUpdateSummaryPanelConfig = {
  topicPath: "/object/main/mesh",
  expectedSchemaName: "foxglove.SceneUpdate",
  lichtblickPanelTitle: "Object Mesh",
};

export default Panel(
  Object.assign(ObjectMeshPanel, {
    panelType: "ObjectMesh",
    defaultConfig,
  }),
);
