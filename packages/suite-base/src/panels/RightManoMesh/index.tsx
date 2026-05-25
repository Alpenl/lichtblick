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
  panelTitle: "Right MANO mesh summary",
  rawMessagesTitle: "Right MANO Mesh Raw Messages",
  noTopicMessage: "No right MANO mesh topic configured.",
  waitingMessage: "Waiting for next right MANO mesh update…",
};

type RightManoMeshPanelProps = {
  config: SceneUpdateSummaryPanelConfig;
  saveConfig: SaveConfig<SceneUpdateSummaryPanelConfig>;
};

function RightManoMeshPanel(props: RightManoMeshPanelProps): React.JSX.Element {
  return <SceneUpdateSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: SceneUpdateSummaryPanelConfig = {
  topicPath: "/human/mano/right/mesh",
  expectedSchemaName: "foxglove.SceneUpdate",
  lichtblickPanelTitle: "Right MANO Mesh",
};

export default Panel(
  Object.assign(RightManoMeshPanel, {
    panelType: "RightManoMesh",
    defaultConfig,
  }),
);
