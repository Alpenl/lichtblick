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
  panelTitle: "Object pose summary",
  rawMessagesTitle: "Object Pose Raw Messages",
  noTopicMessage: "No object pose topic configured.",
  waitingMessage: "Waiting for next object pose message…",
  blockedTopicHealthMessage:
    "Object comparison and object inspection stay blocked until this topic resolves to foxglove.PoseInFrame.",
  emptyTopicHealthMessage:
    "Object comparison and object inspection stay blank until this topic publishes pose messages.",
};

type ObjectPosePanelProps = {
  config: PoseSummaryPanelConfig;
  saveConfig: SaveConfig<PoseSummaryPanelConfig>;
};

function ObjectPosePanel(props: ObjectPosePanelProps): React.JSX.Element {
  return <PoseSummaryPanel {...props} definition={DEFINITION} />;
}

export const defaultConfig: PoseSummaryPanelConfig = {
  topicPath: "/object/main/pose",
  expectedSchemaName: "foxglove.PoseInFrame",
  lichtblickPanelTitle: "Object Pose",
};

export default Panel(
  Object.assign(ObjectPosePanel, {
    panelType: "ObjectPose",
    defaultConfig,
  }),
);
