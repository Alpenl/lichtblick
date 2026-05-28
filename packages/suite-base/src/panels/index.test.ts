// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { TFunction } from "i18next";

import { getBuiltin } from "./index";

describe("getBuiltin", () => {
  it("registers the MVP coverage utility panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "MVP Coverage",
          type: "MvpCoverage",
          thumbnail: expect.anything(),
        }),
      ]),
    );
  });

  it("registers the playback performance utility panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Playback Performance",
          type: "PlaybackPerformance",
          thumbnail: expect.anything(),
        }),
      ]),
    );
  });

  it("registers the SMPL-X parameters summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "SMPL-X Parameters",
          type: "SmplxParameters",
        }),
      ]),
    );
  });

  it("registers the robot joint states summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Robot Joint States",
          type: "RobotJointStates",
        }),
      ]),
    );
  });

  it("registers the end-effector pose summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "End-Effector Pose",
          type: "EndEffectorPose",
        }),
      ]),
    );
  });

  it("registers the object pose summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Object Pose",
          type: "ObjectPose",
        }),
      ]),
    );
  });

  it("registers the object mesh summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Object Mesh",
          type: "ObjectMesh",
        }),
      ]),
    );
  });

  it("registers the SMPL-X mesh summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "SMPL-X Mesh",
          type: "SmplxMesh",
        }),
      ]),
    );
  });

  it("registers the SMPL-X keypoints summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "SMPL-X Keypoints",
          type: "SmplxKeypoints",
        }),
      ]),
    );
  });

  it("registers the left MANO mesh summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Left MANO Mesh",
          type: "LeftManoMesh",
        }),
      ]),
    );
  });

  it("registers the right MANO mesh summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Right MANO Mesh",
          type: "RightManoMesh",
        }),
      ]),
    );
  });

  it("registers the fixed camera calibration summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Fixed Camera Calibration",
          type: "FixedCameraCalibration",
        }),
      ]),
    );
  });

  it("registers the fixed camera video summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Fixed Camera Video",
          type: "FixedCameraVideo",
        }),
      ]),
    );
  });

  it("registers the EgoView video summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "EgoView Video",
          type: "EgoViewVideo",
        }),
      ]),
    );
  });

  it("registers the depth image summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Depth Image",
          type: "DepthImage",
        }),
      ]),
    );
  });

  it("registers the unified TF tree summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Unified TF Tree",
          type: "UnifiedTfTree",
        }),
      ]),
    );
  });

  it("registers the external robot status summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "External Robot Status",
          type: "ExternalRobotStatus",
        }),
      ]),
    );
  });

  it("registers the robot mesh summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Robot Mesh",
          type: "RobotMesh",
        }),
      ]),
    );
  });

  it("registers the teleop monitor summary panel in the built-in catalog", () => {
    const t = ((key: string) => key) as unknown as TFunction<"panels">;

    expect(getBuiltin(t)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Teleop Monitor",
          type: "ExternalTeleopMonitor",
        }),
      ]),
    );
  });
});
