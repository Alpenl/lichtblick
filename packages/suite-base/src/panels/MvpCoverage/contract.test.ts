// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { MVP_TOPIC_CONTRACT, summarizeMvpCoverage } from "./contract";

const FULL_MVP_TOPICS = MVP_TOPIC_CONTRACT.map(({ topic, schemaName }) => ({
  name: topic,
  schemaName,
}));

function buildTopicStatsForRange(
  startSec: number,
  endSec: number,
  overrides: Record<
    string,
    {
      numMessages?: number;
      firstMessageTime?: { sec: number; nsec: number };
      lastMessageTime?: { sec: number; nsec: number };
    }
  > = {},
) {
  return new Map(
    FULL_MVP_TOPICS.map((topic) => [
      topic.name,
      {
        numMessages: 3,
        firstMessageTime: { sec: startSec, nsec: 0 },
        lastMessageTime: { sec: endSec, nsec: 0 },
        ...overrides[topic.name],
      },
    ]),
  );
}

describe("summarizeMvpCoverage", () => {
  it("reports all required MVP topics when the canonical dataset is present", () => {
    const result = summarizeMvpCoverage(FULL_MVP_TOPICS, buildTopicStatsForRange(10, 20));

    expect(result.coverage.required).toBe(15);
    expect(result.coverage.present).toBe(15);
    expect(result.missing).toHaveLength(0);
    expect(result.invalid).toHaveLength(0);
    expect(result.timelineReadiness.ready).toBe(true);
    expect(result.timelineReadiness.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Milestone 1 demo",
          status: "ready",
          overlapStart: { sec: 10, nsec: 0 },
          overlapEnd: { sec: 20, nsec: 0 },
        }),
      ]),
    );
    expect(result.demoCues.ready).toBe(true);
    expect(result.demoCues.recommendedWindow).toEqual({
      start: { sec: 10, nsec: 0 },
      end: { sec: 20, nsec: 0 },
      duration: { sec: 10, nsec: 0 },
    });
    expect(result.demoCues.checkpoints).toEqual([
      expect.objectContaining({
        key: "start",
        label: "Segment start",
        time: { sec: 10, nsec: 0 },
        focusLabel: "Vision bundle",
      }),
      expect.objectContaining({
        key: "midpoint",
        label: "Segment midpoint",
        time: { sec: 15, nsec: 0 },
        focusLabel: "Comparison bundle",
      }),
      expect.objectContaining({
        key: "end",
        label: "Segment end",
        time: { sec: 20, nsec: 0 },
        focusLabel: "Inspection bundle",
      }),
    ]);
  });

  it("reports missing topics and schema mismatches", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/tf", schemaName: "foxglove.SceneUpdate" },
    ]);

    expect(result.coverage.present).toBe(1);
    expect(result.invalid).toEqual([
      expect.objectContaining({
        key: "tf",
        expectedSchema: "foxglove.FrameTransform",
        actualSchema: "foxglove.SceneUpdate",
      }),
    ]);
    expect(result.missing).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: "fixed_camera_info" })]),
    );
  });

  it("groups coverage by pipeline stage and reports the dataset as not demo-ready when stages are incomplete", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
      { name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/depth", schemaName: "foxglove.RawImage" },
      { name: "/tf", schemaName: "foxglove.FrameTransform" },
      { name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" },
    ]);

    expect(result.stageCoverage).toEqual({
      A: { label: "Pipeline A", required: 5, present: 5, withMessages: 5, invalid: 0, ready: true },
      B: { label: "Pipeline B", required: 7, present: 1, withMessages: 1, invalid: 0, ready: false },
      C: { label: "Pipeline C", required: 3, present: 0, withMessages: 0, invalid: 0, ready: false },
    });
    expect(result.demoReadiness.ready).toBe(false);
    expect(result.demoReadiness.reason).toContain("Pipeline B");
    expect(result.demoReadiness.reason).toContain("Pipeline C");
  });

  it("summarizes which default demo surfaces are blocked by missing or invalid topics", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
      { name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/depth", schemaName: "foxglove.RawImage" },
      { name: "/tf", schemaName: "foxglove.FrameTransform" },
      { name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" },
    ]);

    expect(result.layoutReadiness.ready).toBe(false);
    expect(result.layoutReadiness.blockedSurfaces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Comparison / Human",
          missingTopics: expect.arrayContaining(["/human/smplx/mesh", "/human/smplx/keypoints"]),
        }),
        expect.objectContaining({
          label: "Inspection / SMPL-X Mesh",
          missingTopics: ["/human/smplx/mesh"],
        }),
        expect.objectContaining({
          label: "Inspection / SMPL-X Keypoints",
          missingTopics: ["/human/smplx/keypoints"],
        }),
        expect.objectContaining({
          label: "Inspection / Left MANO Mesh",
          missingTopics: ["/human/mano/left/mesh"],
        }),
        expect.objectContaining({
          label: "Inspection / Right MANO Mesh",
          missingTopics: ["/human/mano/right/mesh"],
        }),
        expect.objectContaining({
          label: "Inspection / Object Pose",
          missingTopics: ["/object/main/pose"],
        }),
        expect.objectContaining({
          label: "Inspection / Object Mesh",
          missingTopics: ["/object/main/mesh"],
        }),
        expect.objectContaining({
          label: "Inspection / Robot Mesh",
          missingTopics: ["/robot/dexhand/mesh"],
        }),
        expect.objectContaining({
          label: "Inspection / Robot Joint States",
          missingTopics: ["/robot/dexhand/joint_states"],
        }),
        expect.objectContaining({
          label: "Inspection / End-Effector Pose",
          missingTopics: ["/robot/eef/pose"],
        }),
      ]),
    );
  });

  it("marks the fixed camera calibration inspection surface blocked when calibration is missing", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/tf", schemaName: "foxglove.FrameTransform" },
    ]);

    expect(result.layoutReadiness.blockedSurfaces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Inspection / Fixed Camera Calibration",
          missingTopics: ["/mvp/camera/fixed/camera_info"],
        }),
      ]),
    );
  });

  it("marks the fixed camera video inspection surface blocked when the video topic is missing", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
      { name: "/tf", schemaName: "foxglove.FrameTransform" },
    ]);

    expect(result.layoutReadiness.blockedSurfaces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Inspection / Fixed Camera Video",
          missingTopics: ["/mvp/camera/fixed/compressed"],
        }),
      ]),
    );
  });

  it("marks the EgoView video inspection surface blocked when the EgoView topic is missing", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
      { name: "/tf", schemaName: "foxglove.FrameTransform" },
    ]);

    expect(result.layoutReadiness.blockedSurfaces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Inspection / EgoView Video",
          missingTopics: ["/mvp/camera/egoview/compressed"],
        }),
      ]),
    );
  });

  it("marks the depth image inspection surface blocked when the depth topic is missing", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
      { name: "/tf", schemaName: "foxglove.FrameTransform" },
    ]);

    expect(result.layoutReadiness.blockedSurfaces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Inspection / Depth Image",
          missingTopics: ["/mvp/camera/fixed/depth"],
        }),
      ]),
    );
  });

  it("marks the unified TF tree inspection surface blocked when the TF topic is missing", () => {
    const result = summarizeMvpCoverage([
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
    ]);

    expect(result.layoutReadiness.blockedSurfaces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Inspection / Unified TF Tree",
          missingTopics: ["/tf"],
        }),
      ]),
    );
  });

  it("reports empty topics and raises critical warnings when calibration or tf cannot be trusted", () => {
    const result = summarizeMvpCoverage(
      [
        { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
        { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
        { name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" },
        { name: "/mvp/camera/fixed/depth", schemaName: "foxglove.RawImage" },
        { name: "/tf", schemaName: "foxglove.FrameTransform" },
        { name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" },
        { name: "/human/smplx/mesh", schemaName: "foxglove.SceneUpdate" },
        { name: "/human/smplx/keypoints", schemaName: "foxglove.PosesInFrame" },
        { name: "/human/mano/left/mesh", schemaName: "foxglove.SceneUpdate" },
        { name: "/human/mano/right/mesh", schemaName: "foxglove.SceneUpdate" },
        { name: "/object/main/pose", schemaName: "foxglove.PoseInFrame" },
        { name: "/object/main/mesh", schemaName: "foxglove.SceneUpdate" },
        { name: "/robot/dexhand/joint_states", schemaName: "genrobot.RobotJointState" },
        { name: "/robot/dexhand/mesh", schemaName: "foxglove.SceneUpdate" },
        { name: "/robot/eef/pose", schemaName: "foxglove.PoseInFrame" },
      ],
      new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 3 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 0 }],
        ["/mvp/camera/egoview/compressed", { numMessages: 3 }],
        ["/mvp/camera/fixed/depth", { numMessages: 3 }],
        ["/tf", { numMessages: 0 }],
      ]),
    );

    expect(result.coverage.present).toBe(15);
    expect(result.coverage.withMessages).toBe(13);
    expect(result.empty).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: "fixed_camera_info" }),
        expect.objectContaining({ key: "tf" }),
      ]),
    );
    expect(result.stageCoverage.A).toEqual({
      label: "Pipeline A",
      required: 5,
      present: 5,
      withMessages: 3,
      invalid: 0,
      ready: false,
    });
    expect(result.demoReadiness.ready).toBe(false);
    expect(result.demoReadiness.reason).toContain("Pipeline A");
    expect(result.layoutReadiness.blockedSurfaces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Vision / Fixed Camera",
          emptyTopics: ["/mvp/camera/fixed/camera_info"],
        }),
        expect.objectContaining({
          label: "Comparison / Human",
          emptyTopics: ["/tf"],
        }),
      ]),
    );
    expect(result.criticalWarnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Fixed camera calibration",
          topics: ["/mvp/camera/fixed/camera_info"],
        }),
        expect.objectContaining({
          label: "Unified TF tree",
          topics: ["/tf"],
        }),
      ]),
    );
  });

  it("marks the demo as not ready when timing evidence is missing for healthy topics", () => {
    const result = summarizeMvpCoverage(
      FULL_MVP_TOPICS,
      buildTopicStatsForRange(10, 20, {
        "/robot/dexhand/joint_states": {
          numMessages: 3,
          firstMessageTime: undefined,
          lastMessageTime: undefined,
        },
      }),
    );

    expect(result.timelineReadiness.ready).toBe(false);
    expect(result.timelineReadiness.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Milestone 1 demo",
          status: "missing-bounds",
        }),
      ]),
    );
    expect(result.timelineReadiness.groups.find((group) => group.label === "Milestone 1 demo")?.reason).toContain(
      "/robot/dexhand/joint_states",
    );
    expect(result.demoReadiness.ready).toBe(false);
    expect(result.demoReadiness.reason).toContain("Timing evidence");
    expect(result.demoCues.ready).toBe(false);
    expect(result.demoCues.checkpoints).toEqual([]);
  });

  it("marks the demo as not ready when the default surfaces do not share an overlap window", () => {
    const result = summarizeMvpCoverage(
      FULL_MVP_TOPICS,
      buildTopicStatsForRange(10, 20, {
        "/robot/dexhand/joint_states": {
          firstMessageTime: { sec: 30, nsec: 0 },
          lastMessageTime: { sec: 40, nsec: 0 },
        },
        "/robot/dexhand/mesh": {
          firstMessageTime: { sec: 30, nsec: 0 },
          lastMessageTime: { sec: 40, nsec: 0 },
        },
        "/robot/eef/pose": {
          firstMessageTime: { sec: 30, nsec: 0 },
          lastMessageTime: { sec: 40, nsec: 0 },
        },
      }),
    );

    expect(result.timelineReadiness.ready).toBe(false);
    expect(result.timelineReadiness.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Milestone 1 demo",
          status: "no-overlap",
        }),
      ]),
    );
    expect(result.demoReadiness.ready).toBe(false);
    expect(result.demoReadiness.reason).toContain("shared playback window");
    expect(result.demoCues.ready).toBe(false);
    expect(result.demoCues.checkpoints).toEqual([]);
  });
});
