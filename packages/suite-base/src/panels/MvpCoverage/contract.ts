// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { Topic } from "@lichtblick/suite-base/players/types";

export type MvpStage = "A" | "B" | "C";

export type MvpTopicContract = {
  key: string;
  label: string;
  topic: string;
  schemaName: string;
  stage: MvpStage;
};

export type MvpCoverageResult = {
  coverage: {
    required: number;
    present: number;
  };
  stageCoverage: Record<
    MvpStage,
    {
      label: string;
      required: number;
      present: number;
      ready: boolean;
    }
  >;
  demoReadiness: {
    ready: boolean;
    reason: string;
  };
  layoutReadiness: {
    ready: boolean;
    blockedSurfaces: Array<{
      label: string;
      missingTopics: string[];
      invalidTopics: string[];
    }>;
  };
  matched: MvpTopicContract[];
  missing: MvpTopicContract[];
  invalid: Array<
    MvpTopicContract & {
      expectedSchema: string;
      actualSchema?: string;
    }
  >;
};

export const MVP_TOPIC_CONTRACT: readonly MvpTopicContract[] = [
  {
    key: "fixed_video",
    label: "Fixed camera video",
    topic: "/mvp/camera/fixed/compressed",
    schemaName: "foxglove.CompressedImage",
    stage: "A",
  },
  {
    key: "fixed_camera_info",
    label: "Fixed camera calibration",
    topic: "/mvp/camera/fixed/camera_info",
    schemaName: "foxglove.CameraCalibration",
    stage: "A",
  },
  {
    key: "egoview_video",
    label: "EgoView video",
    topic: "/mvp/camera/egoview/compressed",
    schemaName: "foxglove.CompressedImage",
    stage: "A",
  },
  {
    key: "depth",
    label: "Estimated depth",
    topic: "/mvp/camera/fixed/depth",
    schemaName: "foxglove.RawImage",
    stage: "A",
  },
  {
    key: "tf",
    label: "Unified TF tree",
    topic: "/tf",
    schemaName: "foxglove.FrameTransform",
    stage: "A",
  },
  {
    key: "smplx_parameters",
    label: "SMPL-X parameters",
    topic: "/human/smplx/parameters",
    schemaName: "genrobot.SmplxParameters",
    stage: "B",
  },
  {
    key: "smplx_mesh",
    label: "SMPL-X mesh",
    topic: "/human/smplx/mesh",
    schemaName: "foxglove.SceneUpdate",
    stage: "B",
  },
  {
    key: "smplx_keypoints",
    label: "SMPL-X keypoints",
    topic: "/human/smplx/keypoints",
    schemaName: "foxglove.PosesInFrame",
    stage: "B",
  },
  {
    key: "mano_left_mesh",
    label: "Left MANO mesh",
    topic: "/human/mano/left/mesh",
    schemaName: "foxglove.SceneUpdate",
    stage: "B",
  },
  {
    key: "mano_right_mesh",
    label: "Right MANO mesh",
    topic: "/human/mano/right/mesh",
    schemaName: "foxglove.SceneUpdate",
    stage: "B",
  },
  {
    key: "object_pose",
    label: "Object 6DoF pose",
    topic: "/object/main/pose",
    schemaName: "foxglove.PoseInFrame",
    stage: "B",
  },
  {
    key: "object_mesh",
    label: "Object mesh",
    topic: "/object/main/mesh",
    schemaName: "foxglove.SceneUpdate",
    stage: "B",
  },
  {
    key: "robot_joint_states",
    label: "Dexterous hand joint states",
    topic: "/robot/dexhand/joint_states",
    schemaName: "genrobot.RobotJointState",
    stage: "C",
  },
  {
    key: "robot_mesh",
    label: "Robot or dexhand mesh",
    topic: "/robot/dexhand/mesh",
    schemaName: "foxglove.SceneUpdate",
    stage: "C",
  },
  {
    key: "eef_pose",
    label: "Retargeted end-effector pose",
    topic: "/robot/eef/pose",
    schemaName: "foxglove.PoseInFrame",
    stage: "C",
  },
];

const MVP_STAGE_LABELS: Record<MvpStage, string> = {
  A: "Pipeline A",
  B: "Pipeline B",
  C: "Pipeline C",
};

const MVP_LAYOUT_SURFACES = [
  {
    label: "Comparison / Human",
    topics: [
      "/human/smplx/mesh",
      "/human/smplx/keypoints",
      "/human/mano/left/mesh",
      "/human/mano/right/mesh",
    ],
  },
  {
    label: "Comparison / Object",
    topics: ["/object/main/pose", "/object/main/mesh"],
  },
  {
    label: "Comparison / Robot",
    topics: ["/robot/dexhand/mesh", "/robot/eef/pose"],
  },
  {
    label: "Vision / Fixed Camera",
    topics: ["/mvp/camera/fixed/compressed", "/mvp/camera/fixed/camera_info"],
  },
  {
    label: "Vision / EgoView",
    topics: ["/mvp/camera/egoview/compressed"],
  },
  {
    label: "Vision / Depth",
    topics: ["/mvp/camera/fixed/depth", "/mvp/camera/fixed/camera_info"],
  },
  {
    label: "Inspection / SMPL-X Parameters",
    topics: ["/human/smplx/parameters"],
  },
  {
    label: "Inspection / Robot Joint States",
    topics: ["/robot/dexhand/joint_states"],
  },
] as const;

function buildTopicIndex(topics: readonly Pick<Topic, "name" | "schemaName">[]) {
  return new Map(topics.map((topic) => [topic.name, topic.schemaName]));
}

export function summarizeMvpCoverage(
  topics: readonly Pick<Topic, "name" | "schemaName">[],
): MvpCoverageResult {
  const topicIndex = buildTopicIndex(topics);
  const matched: MvpTopicContract[] = [];
  const missing: MvpTopicContract[] = [];
  const invalid: Array<MvpTopicContract & { expectedSchema: string; actualSchema?: string }> = [];

  for (const contract of MVP_TOPIC_CONTRACT) {
    const actualSchema = topicIndex.get(contract.topic);
    if (actualSchema == undefined) {
      missing.push(contract);
      continue;
    }

    if (actualSchema !== contract.schemaName) {
      invalid.push({ ...contract, expectedSchema: contract.schemaName, actualSchema });
      continue;
    }

    matched.push(contract);
  }

  const stageCoverage = (["A", "B", "C"] as const).reduce<
    Record<
      MvpStage,
      {
        label: string;
        required: number;
        present: number;
        ready: boolean;
      }
    >
  >((accumulator, stage) => {
    const stageContracts = MVP_TOPIC_CONTRACT.filter((contract) => contract.stage === stage);
    const stagePresent = matched.filter((contract) => contract.stage === stage).length;
    const required = stageContracts.length;

    accumulator[stage] = {
      label: MVP_STAGE_LABELS[stage],
      required,
      present: stagePresent,
      ready: stagePresent === required,
    };

    return accumulator;
  }, {} as MvpCoverageResult["stageCoverage"]);

  const incompleteStages = (["A", "B", "C"] as const)
    .filter((stage) => !stageCoverage[stage].ready)
    .map((stage) => stageCoverage[stage].label);

  const missingTopicNames = new Set(missing.map((entry) => entry.topic));
  const invalidTopicNames = new Set(invalid.map((entry) => entry.topic));
  const blockedSurfaces = MVP_LAYOUT_SURFACES.map((surface) => ({
    label: surface.label,
    missingTopics: surface.topics.filter((topic) => missingTopicNames.has(topic)),
    invalidTopics: surface.topics.filter((topic) => invalidTopicNames.has(topic)),
  })).filter((surface) => surface.missingTopics.length > 0 || surface.invalidTopics.length > 0);

  const demoReady = incompleteStages.length === 0 && invalid.length === 0;
  let demoReason = "Ready for milestone 1 demo";
  if (incompleteStages.length > 0) {
    demoReason = `Missing required coverage in ${incompleteStages.join(", ")}`;
  } else if (invalid.length > 0) {
    demoReason = "Schema mismatches must be resolved before the milestone 1 demo";
  }

  return {
    coverage: {
      required: MVP_TOPIC_CONTRACT.length,
      present: matched.length,
    },
    stageCoverage,
    demoReadiness: {
      ready: demoReady,
      reason: demoReason,
    },
    layoutReadiness: {
      ready: blockedSurfaces.length === 0,
      blockedSurfaces,
    },
    matched,
    missing,
    invalid,
  };
}
