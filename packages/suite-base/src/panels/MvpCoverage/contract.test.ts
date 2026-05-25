// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { summarizeMvpCoverage } from "./contract";

describe("summarizeMvpCoverage", () => {
  it("reports all required MVP topics when the canonical dataset is present", () => {
    const result = summarizeMvpCoverage([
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
    ]);

    expect(result.coverage.required).toBe(15);
    expect(result.coverage.present).toBe(15);
    expect(result.missing).toHaveLength(0);
    expect(result.invalid).toHaveLength(0);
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
          label: "Inspection / Robot Joint States",
          missingTopics: ["/robot/dexhand/joint_states"],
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
});
