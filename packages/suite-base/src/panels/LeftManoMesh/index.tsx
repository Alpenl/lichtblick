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
  panelTitle: "Left MANO mesh summary",
  rawMessagesTitle: "Left MANO Mesh Raw Messages",
  noTopicMessage: "No left MANO mesh topic configured.",
  waitingMessage: "Waiting for next left MANO mesh update…",
};

type LeftManoMeshPanelProps = {
  config: SceneUpdateSummaryPanelConfig;
  saveConfig: SaveConfig<SceneUpdateSummaryPanelConfig>;
};

function LeftManoMeshPanel(props: LeftManoMeshPanelProps): React.JSX.Element {
  return <SceneUpdateSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: SceneUpdateSummaryPanelConfig = {
  topicPath: "/human/mano/left/mesh",
  expectedSchemaName: "foxglove.SceneUpdate",
  lichtblickPanelTitle: "Left MANO Mesh",
};

export default Panel(
  Object.assign(LeftManoMeshPanel, {
    panelType: "LeftManoMesh",
    defaultConfig,
  }),
);
