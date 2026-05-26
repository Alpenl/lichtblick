// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import Panel from "@lichtblick/suite-base/components/Panel";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

import {
  PosesInFrameSummaryPanel,
  PosesInFrameSummaryPanelConfig,
  PosesInFrameSummaryPanelDefinition,
} from "../PosesInFrameSummary/shared";

const DEFINITION: PosesInFrameSummaryPanelDefinition = {
  panelTitle: "SMPL-X keypoints summary",
  rawMessagesTitle: "SMPL-X Keypoints Raw Messages",
  noTopicMessage: "No SMPL-X keypoints topic configured.",
  waitingMessage: "Waiting for next SMPL-X keypoints update…",
  blockedTopicHealthMessage:
    "Human comparison and SMPL-X keypoint inspection stay blocked until this topic resolves to foxglove.PosesInFrame.",
  emptyTopicHealthMessage:
    "Human comparison and SMPL-X keypoint inspection stay blank until this topic publishes pose arrays.",
};

type SmplxKeypointsPanelProps = {
  config: PosesInFrameSummaryPanelConfig;
  saveConfig: SaveConfig<PosesInFrameSummaryPanelConfig>;
};

function SmplxKeypointsPanel(props: SmplxKeypointsPanelProps): React.JSX.Element {
  return <PosesInFrameSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: PosesInFrameSummaryPanelConfig = {
  topicPath: "/human/smplx/keypoints",
  expectedSchemaName: "foxglove.PosesInFrame",
  lichtblickPanelTitle: "SMPL-X Keypoints",
};

export default Panel(
  Object.assign(SmplxKeypointsPanel, {
    panelType: "SmplxKeypoints",
    defaultConfig,
  }),
);
