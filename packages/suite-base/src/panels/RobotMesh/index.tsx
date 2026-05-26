// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import Panel from "@lichtblick/suite-base/components/Panel";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

import {
  SceneUpdateSummaryPanel,
  SceneUpdateSummaryPanelConfig,
  SceneUpdateSummaryPanelDefinition,
} from "../SceneUpdateSummary/shared";

const DEFINITION: SceneUpdateSummaryPanelDefinition = {
  panelTitle: "Robot mesh summary",
  rawMessagesTitle: "Robot Mesh Raw Messages",
  noTopicMessage: "No robot mesh topic configured.",
  waitingMessage: "Waiting for next robot mesh update…",
  blockedTopicHealthMessage:
    "Robot comparison and robot mesh inspection stay blocked until this topic resolves to foxglove.SceneUpdate.",
  emptyTopicHealthMessage:
    "Robot comparison and robot mesh inspection stay blank until this topic publishes scene entities.",
};

type RobotMeshPanelProps = {
  config: SceneUpdateSummaryPanelConfig;
  saveConfig: SaveConfig<SceneUpdateSummaryPanelConfig>;
};

function RobotMeshPanel(props: RobotMeshPanelProps): React.JSX.Element {
  return <SceneUpdateSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: SceneUpdateSummaryPanelConfig = {
  topicPath: "/robot/dexhand/mesh",
  expectedSchemaName: "foxglove.SceneUpdate",
  lichtblickPanelTitle: "Robot Mesh",
};

export default Panel(
  Object.assign(RobotMeshPanel, {
    panelType: "RobotMesh",
    defaultConfig,
  }),
);
