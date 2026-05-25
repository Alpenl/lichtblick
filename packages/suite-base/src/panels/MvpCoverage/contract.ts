// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { Time, compare, fromNanoSec, subtract as subtractTimes, toNanoSec } from "@lichtblick/rostime";
import { formatDuration } from "@lichtblick/suite-base/util/formatTime";
import { formatTimeRaw } from "@lichtblick/suite-base/util/time";

import { Topic, TopicStats } from "@lichtblick/suite-base/players/types";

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
    withMessages: number;
  };
  stageCoverage: Record<
    MvpStage,
    {
      label: string;
      required: number;
      present: number;
      withMessages: number;
      invalid: number;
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
      emptyTopics: string[];
    }>;
  };
  criticalWarnings: Array<{
    label: string;
    reason: string;
    topics: string[];
  }>;
  timelineReadiness: {
    ready: boolean;
    groups: Array<{
      label: string;
      topics: string[];
      status: "ready" | "blocked" | "missing-bounds" | "no-overlap";
      reason: string;
      overlapStart?: Time;
      overlapEnd?: Time;
      overlapDuration?: Time;
    }>;
  };
  demoCues: {
    ready: boolean;
    reason: string;
    recommendedWindow?: {
      start: Time;
      end: Time;
      duration: Time;
    };
    checkpoints: Array<{
      key: "start" | "midpoint" | "end";
      label: string;
      time: Time;
      focusLabel: string;
    }>;
  };
  matched: MvpTopicContract[];
  missing: MvpTopicContract[];
  empty: MvpTopicContract[];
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
      "/tf",
      "/human/smplx/mesh",
      "/human/smplx/keypoints",
      "/human/mano/left/mesh",
      "/human/mano/right/mesh",
    ],
  },
  {
    label: "Comparison / Object",
    topics: ["/tf", "/object/main/pose", "/object/main/mesh"],
  },
  {
    label: "Comparison / Robot",
    topics: ["/tf", "/robot/dexhand/mesh", "/robot/eef/pose"],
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
    label: "Inspection / Fixed Camera Calibration",
    topics: ["/mvp/camera/fixed/camera_info"],
  },
  {
    label: "Inspection / Fixed Camera Video",
    topics: ["/mvp/camera/fixed/compressed", "/mvp/camera/fixed/camera_info"],
  },
  {
    label: "Inspection / EgoView Video",
    topics: ["/mvp/camera/egoview/compressed"],
  },
  {
    label: "Inspection / Depth Image",
    topics: ["/mvp/camera/fixed/depth", "/mvp/camera/fixed/camera_info"],
  },
  {
    label: "Inspection / Unified TF Tree",
    topics: ["/tf"],
  },
  {
    label: "Inspection / SMPL-X Mesh",
    topics: ["/human/smplx/mesh"],
  },
  {
    label: "Inspection / SMPL-X Keypoints",
    topics: ["/human/smplx/keypoints"],
  },
  {
    label: "Inspection / Left MANO Mesh",
    topics: ["/human/mano/left/mesh"],
  },
  {
    label: "Inspection / Right MANO Mesh",
    topics: ["/human/mano/right/mesh"],
  },
  {
    label: "Inspection / Object Pose",
    topics: ["/object/main/pose"],
  },
  {
    label: "Inspection / Object Mesh",
    topics: ["/object/main/mesh"],
  },
  {
    label: "Inspection / Robot Mesh",
    topics: ["/robot/dexhand/mesh"],
  },
  {
    label: "Inspection / Robot Joint States",
    topics: ["/robot/dexhand/joint_states"],
  },
  {
    label: "Inspection / End-Effector Pose",
    topics: ["/robot/eef/pose"],
  },
] as const;

const MVP_TIMELINE_GROUPS = [
  {
    label: "Vision bundle",
    topics: [
      "/mvp/camera/fixed/compressed",
      "/mvp/camera/fixed/camera_info",
      "/mvp/camera/egoview/compressed",
      "/mvp/camera/fixed/depth",
    ],
  },
  {
    label: "Comparison bundle",
    topics: [
      "/tf",
      "/human/smplx/mesh",
      "/human/smplx/keypoints",
      "/human/mano/left/mesh",
      "/human/mano/right/mesh",
      "/object/main/pose",
      "/object/main/mesh",
      "/robot/dexhand/mesh",
      "/robot/eef/pose",
    ],
  },
  {
    label: "Inspection bundle",
    topics: [
      "/human/smplx/parameters",
      "/human/smplx/mesh",
      "/human/smplx/keypoints",
      "/human/mano/left/mesh",
      "/human/mano/right/mesh",
      "/object/main/pose",
      "/object/main/mesh",
      "/robot/dexhand/mesh",
      "/robot/dexhand/joint_states",
      "/robot/eef/pose",
    ],
  },
  {
    label: "Milestone 1 demo",
    topics: MVP_TOPIC_CONTRACT.map((contract) => contract.topic),
  },
] as const;

const MVP_DEMO_CUE_UNLOCK_REASON =
  "Demo cue sheet will unlock after the milestone 1 overlap window is proven";

function buildTopicIndex(topics: readonly Pick<Topic, "name" | "schemaName">[]) {
  return new Map(topics.map((topic) => [topic.name, topic.schemaName]));
}

function joinTopics(topics: string[]): string {
  return topics.join(", ");
}

export function summarizeMvpCoverage(
  topics: readonly Pick<Topic, "name" | "schemaName">[],
  topicStats: ReadonlyMap<string, TopicStats> = new Map(),
): MvpCoverageResult {
  const topicIndex = buildTopicIndex(topics);
  const matched: MvpTopicContract[] = [];
  const missing: MvpTopicContract[] = [];
  const empty: MvpTopicContract[] = [];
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

    const stats = topicStats.get(contract.topic);
    if (stats != undefined && stats.numMessages === 0) {
      empty.push(contract);
    }
  }

  const stageCoverage = (["A", "B", "C"] as const).reduce<
    Record<
      MvpStage,
      {
        label: string;
        required: number;
        present: number;
        withMessages: number;
        invalid: number;
        ready: boolean;
      }
    >
  >((accumulator, stage) => {
    const stageContracts = MVP_TOPIC_CONTRACT.filter((contract) => contract.stage === stage);
    const stagePresent = matched.filter((contract) => contract.stage === stage).length;
    const stageWithMessages = matched.filter(
      (contract) => contract.stage === stage && !empty.some((entry) => entry.key === contract.key),
    ).length;
    const stageInvalid = invalid.filter((contract) => contract.stage === stage).length;
    const required = stageContracts.length;

    accumulator[stage] = {
      label: MVP_STAGE_LABELS[stage],
      required,
      present: stagePresent,
      withMessages: stageWithMessages,
      invalid: stageInvalid,
      ready: stagePresent === required && stageWithMessages === required && stageInvalid === 0,
    };

    return accumulator;
  }, {} as MvpCoverageResult["stageCoverage"]);

  const incompleteStages = (["A", "B", "C"] as const)
    .filter((stage) => !stageCoverage[stage].ready)
    .map((stage) => stageCoverage[stage].label);

  const missingTopicNames = new Set(missing.map((entry) => entry.topic));
  const invalidTopicNames = new Set(invalid.map((entry) => entry.topic));
  const emptyTopicNames = new Set(empty.map((entry) => entry.topic));
  const blockedSurfaces = MVP_LAYOUT_SURFACES.map((surface) => ({
    label: surface.label,
    missingTopics: surface.topics.filter((topic) => missingTopicNames.has(topic)),
    invalidTopics: surface.topics.filter((topic) => invalidTopicNames.has(topic)),
    emptyTopics: surface.topics.filter((topic) => emptyTopicNames.has(topic)),
  })).filter(
    (surface) =>
      surface.missingTopics.length > 0 ||
      surface.invalidTopics.length > 0 ||
      surface.emptyTopics.length > 0,
  );

  const criticalWarnings: MvpCoverageResult["criticalWarnings"] = [];
  if (missingTopicNames.has("/mvp/camera/fixed/camera_info") || emptyTopicNames.has("/mvp/camera/fixed/camera_info")) {
    criticalWarnings.push({
      label: "Fixed camera calibration",
      reason:
        "Fixed camera and depth surfaces can load without trustworthy calibration, which breaks 2D/3D alignment checks.",
      topics: ["/mvp/camera/fixed/camera_info"],
    });
  }
  if (missingTopicNames.has("/tf") || invalidTopicNames.has("/tf") || emptyTopicNames.has("/tf")) {
    criticalWarnings.push({
      label: "Unified TF tree",
      reason:
        "Human, object, and robot views cannot be trusted as a shared scene if `/tf` is missing, empty, or mismatched.",
      topics: ["/tf"],
    });
  }

  const timelineGroups: MvpCoverageResult["timelineReadiness"]["groups"] = MVP_TIMELINE_GROUPS.map(
    (group) => {
      const blockedMissingTopics = group.topics.filter((topic) => missingTopicNames.has(topic));
      const blockedInvalidTopics = group.topics.filter((topic) => invalidTopicNames.has(topic));
      const blockedEmptyTopics = group.topics.filter((topic) => emptyTopicNames.has(topic));

      if (
        blockedMissingTopics.length > 0 ||
        blockedInvalidTopics.length > 0 ||
        blockedEmptyTopics.length > 0
      ) {
        const issues: string[] = [];
        if (blockedMissingTopics.length > 0) {
          issues.push(`missing ${joinTopics(blockedMissingTopics)}`);
        }
        if (blockedInvalidTopics.length > 0) {
          issues.push(`invalid ${joinTopics(blockedInvalidTopics)}`);
        }
        if (blockedEmptyTopics.length > 0) {
          issues.push(`empty ${joinTopics(blockedEmptyTopics)}`);
        }

        return {
          label: group.label,
          topics: [...group.topics],
          status: "blocked" as const,
          reason: `Topic health blocked by ${issues.join(" · ")}`,
        };
      }

      const missingBoundsTopics = group.topics.filter((topic) => {
        const stats = topicStats.get(topic);
        return stats?.firstMessageTime == undefined || stats.lastMessageTime == undefined;
      });
      if (missingBoundsTopics.length > 0) {
        return {
          label: group.label,
          topics: [...group.topics],
          status: "missing-bounds" as const,
          reason: `Timing evidence missing for ${joinTopics(missingBoundsTopics)}`,
        };
      }

      const bounds = group.topics.map((topic) => {
        const stats = topicStats.get(topic)!;
        return {
          firstMessageTime: stats.firstMessageTime!,
          lastMessageTime: stats.lastMessageTime!,
        };
      });

      const overlapStart = bounds.reduce(
        (latest, current) =>
          compare(current.firstMessageTime, latest) > 0 ? current.firstMessageTime : latest,
        bounds[0]!.firstMessageTime,
      );
      const overlapEnd = bounds.reduce(
        (earliest, current) =>
          compare(current.lastMessageTime, earliest) < 0 ? current.lastMessageTime : earliest,
        bounds[0]!.lastMessageTime,
      );

      if (compare(overlapStart, overlapEnd) > 0) {
        return {
          label: group.label,
          topics: [...group.topics],
          status: "no-overlap" as const,
          reason: `No shared playback window across ${group.topics.length} healthy topics`,
        };
      }

      const overlapDuration = subtractTimes(overlapEnd, overlapStart);
      return {
        label: group.label,
        topics: [...group.topics],
        status: "ready" as const,
        reason: `Shared window ${formatTimeRaw(overlapStart)} -> ${formatTimeRaw(
          overlapEnd,
        )} (${formatDuration(overlapDuration)})`,
        overlapStart,
        overlapEnd,
        overlapDuration,
      };
    },
  );
  const demoTimelineGroup =
    timelineGroups.find((group) => group.label === "Milestone 1 demo") ?? timelineGroups.at(-1)!;
  const timelineReadiness = {
    ready: demoTimelineGroup.status === "ready",
    groups: timelineGroups,
  };

  const demoReady =
    incompleteStages.length === 0 &&
    invalid.length === 0 &&
    empty.length === 0 &&
    timelineReadiness.ready;
  let demoReason = "Ready for milestone 1 demo";
  if (incompleteStages.length > 0) {
    demoReason = `Missing required coverage in ${incompleteStages.join(", ")}`;
  } else if (invalid.length > 0) {
    demoReason = "Schema mismatches must be resolved before the milestone 1 demo";
  } else if (empty.length > 0) {
    demoReason = "Some required topics are present but empty";
  } else if (!timelineReadiness.ready) {
    demoReason = demoTimelineGroup.reason;
  }

  const demoCues: MvpCoverageResult["demoCues"] =
    demoTimelineGroup.status === "ready" &&
    demoTimelineGroup.overlapStart != undefined &&
    demoTimelineGroup.overlapEnd != undefined &&
    demoTimelineGroup.overlapDuration != undefined
      ? {
          ready: true,
          reason: "Milestone 1 overlap window proven",
          recommendedWindow: {
            start: demoTimelineGroup.overlapStart,
            end: demoTimelineGroup.overlapEnd,
            duration: demoTimelineGroup.overlapDuration,
          },
          checkpoints: [
            {
              key: "start",
              label: "Segment start",
              time: demoTimelineGroup.overlapStart,
              focusLabel: "Vision bundle",
            },
            {
              key: "midpoint",
              label: "Segment midpoint",
              time: fromNanoSec(
                (toNanoSec(demoTimelineGroup.overlapStart) +
                  toNanoSec(demoTimelineGroup.overlapEnd)) /
                  2n,
              ),
              focusLabel: "Comparison bundle",
            },
            {
              key: "end",
              label: "Segment end",
              time: demoTimelineGroup.overlapEnd,
              focusLabel: "Inspection bundle",
            },
          ],
        }
      : {
          ready: false,
          reason: MVP_DEMO_CUE_UNLOCK_REASON,
          checkpoints: [],
        };

  return {
    coverage: {
      required: MVP_TOPIC_CONTRACT.length,
      present: matched.length,
      withMessages: matched.length - empty.length,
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
    criticalWarnings,
    timelineReadiness,
    demoCues,
    matched,
    missing,
    empty,
    invalid,
  };
}
