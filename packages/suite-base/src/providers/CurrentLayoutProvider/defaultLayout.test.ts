// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { createDefaultLayout, defaultLayout } from "./defaultLayout";

function collectPanelIds(layout: unknown): string[] {
  if (typeof layout === "string") {
    return [layout];
  }
  if (layout == undefined || typeof layout !== "object") {
    return [];
  }

  const candidate = layout as { first?: unknown; second?: unknown };
  return [...collectPanelIds(candidate.first), ...collectPanelIds(candidate.second)];
}

describe("defaultLayout", () => {
  it("contains the MVP demo panel set", () => {
    expect(Object.keys(defaultLayout.configById)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^3D!/),
        expect.stringMatching(/^FixedCameraCalibration!/),
        expect.stringMatching(/^FixedCameraVideo!/),
        expect.stringMatching(/^EgoViewVideo!/),
        expect.stringMatching(/^DepthImage!/),
        expect.stringMatching(/^UnifiedTfTree!/),
        expect.stringMatching(/^SmplxParameters!/),
        expect.stringMatching(/^SmplxMesh!/),
        expect.stringMatching(/^SmplxKeypoints!/),
        expect.stringMatching(/^LeftManoMesh!/),
        expect.stringMatching(/^RightManoMesh!/),
        expect.stringMatching(/^ObjectPose!/),
        expect.stringMatching(/^ObjectMesh!/),
        expect.stringMatching(/^RobotMesh!/),
        expect.stringMatching(/^RobotJointStates!/),
        expect.stringMatching(/^EndEffectorPose!/),
        expect.stringMatching(/^PlaybackPerformance!/),
        expect.stringMatching(/^Tab!baseline$/),
        expect.stringMatching(/^Tab!/),
        expect.stringMatching(/^MvpCoverage!/),
      ]),
    );
  });

  it("preconfigures the fixed camera, egoview, and depth demo tabs with runtime image panels", () => {
    expect(defaultLayout.configById["Tab!vision"]).toMatchObject({
      lichtblickPanelTitle: "Vision Demo",
      activeTabIdx: 0,
      tabs: [
        { title: "Fixed Camera", layout: "Image!fixed" },
        { title: "EgoView", layout: "Image!egoview" },
        { title: "Depth", layout: "Image!depth" },
      ],
    });
    expect(defaultLayout.configById["Image!fixed"]).toMatchObject({
      lichtblickPanelTitle: "Fixed Camera",
      imageMode: {
        imageTopic: "/mvp/camera/fixed/compressed",
        calibrationTopic: "/mvp/camera/fixed/camera_info",
      },
    });
    expect(defaultLayout.configById["Image!egoview"]).toMatchObject({
      lichtblickPanelTitle: "EgoView",
      imageMode: {
        imageTopic: "/mvp/camera/egoview/compressed",
      },
    });
    expect(defaultLayout.configById["Image!depth"]).toMatchObject({
      lichtblickPanelTitle: "Depth",
      imageMode: {
        imageTopic: "/mvp/camera/fixed/depth",
        calibrationTopic: "/mvp/camera/fixed/camera_info",
      },
    });
  });

  it("preconfigures human and robot parameter inspection tabs", () => {
    expect(defaultLayout.configById["FixedCameraCalibration!fixed"]).toMatchObject({
      topicPath: "/mvp/camera/fixed/camera_info",
      expectedSchemaName: "foxglove.CameraCalibration",
    });
    expect(defaultLayout.configById["FixedCameraVideo!fixed"]).toMatchObject({
      topicPath: "/mvp/camera/fixed/compressed",
      expectedSchemaName: "foxglove.CompressedImage",
      calibrationTopicPath: "/mvp/camera/fixed/camera_info",
      calibrationExpectedSchemaName: "foxglove.CameraCalibration",
    });
    expect(defaultLayout.configById["EgoViewVideo!egoview"]).toMatchObject({
      topicPath: "/mvp/camera/egoview/compressed",
      expectedSchemaName: "foxglove.CompressedImage",
    });
    expect(defaultLayout.configById["DepthImage!depth"]).toMatchObject({
      topicPath: "/mvp/camera/fixed/depth",
      expectedSchemaName: "foxglove.RawImage",
      calibrationTopicPath: "/mvp/camera/fixed/camera_info",
      calibrationExpectedSchemaName: "foxglove.CameraCalibration",
    });
    expect(defaultLayout.configById["UnifiedTfTree!tf"]).toMatchObject({
      topicPath: "/tf",
      expectedSchemaName: "foxglove.FrameTransform",
      requiredFrameId: "base_link",
    });
    expect(defaultLayout.configById["SmplxParameters!smplx"]).toMatchObject({
      topicPath: "/human/smplx/parameters",
      expectedSchemaName: "genrobot.SmplxParameters",
    });
    expect(defaultLayout.configById["SmplxMesh!mesh"]).toMatchObject({
      topicPath: "/human/smplx/mesh",
      expectedSchemaName: "foxglove.SceneUpdate",
    });
    expect(defaultLayout.configById["SmplxKeypoints!keypoints"]).toMatchObject({
      topicPath: "/human/smplx/keypoints",
      expectedSchemaName: "foxglove.PosesInFrame",
    });
    expect(defaultLayout.configById["LeftManoMesh!left"]).toMatchObject({
      topicPath: "/human/mano/left/mesh",
      expectedSchemaName: "foxglove.SceneUpdate",
    });
    expect(defaultLayout.configById["RightManoMesh!right"]).toMatchObject({
      topicPath: "/human/mano/right/mesh",
      expectedSchemaName: "foxglove.SceneUpdate",
    });
    expect(defaultLayout.configById["ObjectPose!object"]).toMatchObject({
      topicPath: "/object/main/pose",
      expectedSchemaName: "foxglove.PoseInFrame",
    });
    expect(defaultLayout.configById["ObjectMesh!mesh"]).toMatchObject({
      topicPath: "/object/main/mesh",
      expectedSchemaName: "foxglove.SceneUpdate",
    });
    expect(defaultLayout.configById["RobotMesh!mesh"]).toMatchObject({
      topicPath: "/robot/dexhand/mesh",
      expectedSchemaName: "foxglove.SceneUpdate",
    });
    expect(defaultLayout.configById["RobotJointStates!robot"]).toMatchObject({
      topicPath: "/robot/dexhand/joint_states",
      expectedSchemaName: "genrobot.RobotJointState",
    });
    expect(defaultLayout.configById["EndEffectorPose!eef"]).toMatchObject({
      topicPath: "/robot/eef/pose",
      expectedSchemaName: "foxglove.PoseInFrame",
    });
    expect(defaultLayout.configById["PlaybackPerformance!baseline"]).toMatchObject({
      lichtblickPanelTitle: "Playback Performance",
    });
    expect(defaultLayout.configById["Tab!baseline"]).toMatchObject({
      lichtblickPanelTitle: "Demo Baseline",
      activeTabIdx: 0,
      tabs: [
        { title: "MVP Coverage", layout: "MvpCoverage!mvpdemo" },
        { title: "Playback Performance", layout: "PlaybackPerformance!baseline" },
      ],
    });
    expect(defaultLayout.configById["Tab!inspection"]).toMatchObject({
      lichtblickPanelTitle: "Inspection",
      activeTabIdx: 0,
      tabs: [
        { title: "Fixed Camera Calibration", layout: "FixedCameraCalibration!fixed" },
        { title: "Fixed Camera Video", layout: "FixedCameraVideo!fixed" },
        { title: "EgoView Video", layout: "EgoViewVideo!egoview" },
        { title: "Depth Image", layout: "DepthImage!depth" },
        { title: "Unified TF Tree", layout: "UnifiedTfTree!tf" },
        { title: "SMPL-X Parameters", layout: "SmplxParameters!smplx" },
        { title: "SMPL-X Mesh", layout: "SmplxMesh!mesh" },
        { title: "SMPL-X Keypoints", layout: "SmplxKeypoints!keypoints" },
        { title: "Left MANO Mesh", layout: "LeftManoMesh!left" },
        { title: "Right MANO Mesh", layout: "RightManoMesh!right" },
        { title: "Object Pose", layout: "ObjectPose!object" },
        { title: "Object Mesh", layout: "ObjectMesh!mesh" },
        { title: "Robot Mesh", layout: "RobotMesh!mesh" },
        { title: "Robot Joint States", layout: "RobotJointStates!robot" },
        { title: "End-Effector Pose", layout: "EndEffectorPose!eef" },
      ],
    });
  });

  it("creates focused human, object, and robot 3D views for the comparison layout", () => {
    expect(defaultLayout.configById["3D!human"]).toMatchObject({
      lichtblickPanelTitle: "Comparison / Human",
      followMode: "follow-pose",
      followTf: "base_link",
      scene: {
        syncCamera: true,
        transforms: {
          enablePreloading: true,
        },
      },
      cameraState: {
        distance: 6,
        perspective: true,
        phi: 50,
        target: [0, 0, 0],
        targetOffset: [0, 1, 0],
        targetOrientation: [0, 0, 0, 1],
        thetaOffset: 35,
        fovy: 45,
        near: 0.01,
        far: 5000,
      },
      topics: {
        "/human/smplx/mesh": { visible: true },
        "/human/smplx/keypoints": { visible: true },
        "/human/mano/left/mesh": { visible: true },
        "/human/mano/right/mesh": { visible: true },
      },
      layers: {
        "845139cb-26bc-40b3-8161-8ab60af4baf5": {
          visible: true,
          frameLocked: true,
          label: "Grid",
          layerId: "foxglove.Grid",
          size: 10,
          divisions: 10,
          color: "#248eff",
        },
      },
    });

    expect(defaultLayout.configById["3D!object"]).toMatchObject({
      lichtblickPanelTitle: "Comparison / Object",
      followMode: "follow-pose",
      followTf: "base_link",
      scene: {
        syncCamera: true,
        transforms: {
          enablePreloading: true,
        },
      },
      cameraState: {
        distance: 4,
        perspective: true,
        phi: 45,
        target: [0, 0, 0],
        targetOffset: [0, 1, 0],
        targetOrientation: [0, 0, 0, 1],
        thetaOffset: 15,
        fovy: 45,
        near: 0.01,
        far: 5000,
      },
      topics: {
        "/object/main/pose": { visible: true },
        "/object/main/mesh": { visible: true },
      },
      layers: {
        "845139cb-26bc-40b3-8161-8ab60af4baf5": {
          visible: true,
          frameLocked: true,
          label: "Grid",
          layerId: "foxglove.Grid",
          size: 10,
          divisions: 10,
          color: "#248eff",
        },
      },
    });

    expect(defaultLayout.configById["3D!robot"]).toMatchObject({
      lichtblickPanelTitle: "Comparison / Robot",
      followMode: "follow-pose",
      followTf: "base_link",
      scene: {
        syncCamera: true,
        transforms: {
          enablePreloading: true,
        },
      },
      cameraState: {
        distance: 5,
        perspective: true,
        phi: 55,
        target: [0, 0, 0],
        targetOffset: [0, 1, 0],
        targetOrientation: [0, 0, 0, 1],
        thetaOffset: -25,
        fovy: 45,
        near: 0.01,
        far: 5000,
      },
      topics: {
        "/robot/dexhand/mesh": { visible: true },
        "/robot/eef/pose": { visible: true },
      },
      layers: {
        "845139cb-26bc-40b3-8161-8ab60af4baf5": {
          visible: true,
          frameLocked: true,
          label: "Grid",
          layerId: "foxglove.Grid",
          size: 10,
          divisions: 10,
          color: "#248eff",
        },
      },
    });
  });

  it("places the human, object, and robot panels in the default comparison layout", () => {
    expect(collectPanelIds(defaultLayout.layout)).toEqual(
      expect.arrayContaining([
        "3D!human",
        "3D!object",
        "3D!robot",
        "Tab!vision",
        "Tab!baseline",
        "Tab!inspection",
      ]),
    );
  });

  it("names the MVP coverage and playback baseline panels for the default demo flow", () => {
    expect(defaultLayout.configById["MvpCoverage!mvpdemo"]).toMatchObject({
      lichtblickPanelTitle: "MVP Topic Coverage",
    });
    expect(defaultLayout.configById["PlaybackPerformance!baseline"]).toMatchObject({
      lichtblickPanelTitle: "Playback Performance",
    });
    expect(defaultLayout.configById["Tab!baseline"]).toMatchObject({
      lichtblickPanelTitle: "Demo Baseline",
    });
  });

  it("switches to an external-sample startup layout when the dev startup marker is present", () => {
    const externalSampleLayout = createDefaultLayout(
      "http://localhost:9981/?devStartupLayout=external-sample-00220",
    );

    expect(externalSampleLayout.configById["ExternalTeleopMonitor!monitorPreview"]).toMatchObject({
      lichtblickPanelTitle: "Teleop Monitor",
      fixedCamera: expect.objectContaining({
        title: "Fixed Camera",
        topicPath: "/mvp/camera/fixed/compressed",
      }),
      egoView: expect.objectContaining({
        title: "EgoView",
        topicPath: "/mvp/camera/egoview/compressed",
      }),
      objectPose: expect.objectContaining({
        title: "Object Pose",
        topicPath: "/object/main/pose",
      }),
      endEffectorPose: expect.objectContaining({
        title: "End-Effector Pose",
        topicPath: "/robot/eef/pose",
      }),
      robot0Status: expect.objectContaining({
        title: "Robot0 Status",
        cards: expect.arrayContaining([
          expect.objectContaining({
            title: "Fixed Camera Calibration",
            topicPath: "/mvp/camera/fixed/camera_info",
          }),
          expect.objectContaining({
            title: "Robot0 IMU",
            topicPath: "/robot0/sensor/imu",
          }),
        ]),
      }),
      robot1Status: expect.objectContaining({
        title: "Robot1 Status",
        cards: expect.arrayContaining([
          expect.objectContaining({
            title: "EgoView Calibration",
            topicPath: "/robot1/sensor/camera0/camera_info",
          }),
          expect.objectContaining({
            title: "Robot1 IMU",
            topicPath: "/robot1/sensor/imu",
          }),
        ]),
      }),
    });

    expect(collectPanelIds(externalSampleLayout.layout)).toEqual(
      expect.arrayContaining(["ExternalTeleopMonitor!monitorPreview"]),
    );
    expect(collectPanelIds(externalSampleLayout.layout)).toHaveLength(1);
  });
});
