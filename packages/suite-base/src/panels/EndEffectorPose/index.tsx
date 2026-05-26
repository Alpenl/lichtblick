// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import Panel from "@lichtblick/suite-base/components/Panel";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

import {
  PoseSummaryPanel,
  PoseSummaryPanelConfig,
  PoseSummaryPanelDefinition,
} from "../PoseSummary/shared";

const DEFINITION: PoseSummaryPanelDefinition = {
  panelTitle: "End-effector pose summary",
  rawMessagesTitle: "End-Effector Pose Raw Messages",
  noTopicMessage: "No end-effector pose topic configured.",
  waitingMessage: "Waiting for next end-effector pose message…",
  blockedTopicHealthMessage:
    "Robot comparison and end-effector inspection stay blocked until this topic resolves to foxglove.PoseInFrame.",
  emptyTopicHealthMessage:
    "Robot comparison and end-effector inspection stay blank until this topic publishes pose messages.",
};

type EndEffectorPosePanelProps = {
  config: PoseSummaryPanelConfig;
  saveConfig: SaveConfig<PoseSummaryPanelConfig>;
};

function EndEffectorPosePanel(props: EndEffectorPosePanelProps): React.JSX.Element {
  return <PoseSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: PoseSummaryPanelConfig = {
  topicPath: "/robot/eef/pose",
  expectedSchemaName: "foxglove.PoseInFrame",
  lichtblickPanelTitle: "End-Effector Pose",
};

export default Panel(
  Object.assign(EndEffectorPosePanel, {
    panelType: "EndEffectorPose",
    defaultConfig,
  }),
);
