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
  panelTitle: "SMPL-X mesh summary",
  rawMessagesTitle: "SMPL-X Mesh Raw Messages",
  noTopicMessage: "No SMPL-X mesh topic configured.",
  waitingMessage: "Waiting for next SMPL-X mesh update…",
};

type SmplxMeshPanelProps = {
  config: SceneUpdateSummaryPanelConfig;
  saveConfig: SaveConfig<SceneUpdateSummaryPanelConfig>;
};

function SmplxMeshPanel(props: SmplxMeshPanelProps): React.JSX.Element {
  return <SceneUpdateSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: SceneUpdateSummaryPanelConfig = {
  topicPath: "/human/smplx/mesh",
  expectedSchemaName: "foxglove.SceneUpdate",
  lichtblickPanelTitle: "SMPL-X Mesh",
};

export default Panel(
  Object.assign(SmplxMeshPanel, {
    panelType: "SmplxMesh",
    defaultConfig,
  }),
);
