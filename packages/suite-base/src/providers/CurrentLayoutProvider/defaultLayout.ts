// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { LayoutData } from "@lichtblick/suite-base/context/CurrentLayoutContext/actions";
import { defaultPlaybackConfig } from "@lichtblick/suite-base/providers/CurrentLayoutProvider/reducers";

/**
 * Overridden default layout that may have been provided when self-hosting via Docker
 * */
const EXTERNAL_SAMPLE_LAYOUT_PARAM = "devStartupLayout";
const EXTERNAL_SAMPLE_LAYOUT_VALUE = "external-sample-00220";

function getStaticDefaultLayout(): LayoutData | undefined {
  return (globalThis as { LICHTBLICK_SUITE_DEFAULT_LAYOUT?: LayoutData })
    .LICHTBLICK_SUITE_DEFAULT_LAYOUT;
}

function getCurrentUrl(): string | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  return window.location.href;
}

function getRequestedStartupLayoutValue(currentUrl: string | undefined): string | undefined {
  const globalRequest = (
    globalThis as { LICHTBLICK_SUITE_DEV_STARTUP_LAYOUT?: string | undefined }
  ).LICHTBLICK_SUITE_DEV_STARTUP_LAYOUT;
  if (globalRequest) {
    return globalRequest;
  }

  if (currentUrl == undefined) {
    return undefined;
  }

  const url = new URL(currentUrl);
  return url.searchParams.get(EXTERNAL_SAMPLE_LAYOUT_PARAM) ?? undefined;
}

export function isExternalSampleStartupLayoutRequested(
  currentUrl: string | undefined = getCurrentUrl(),
): boolean {
  return getRequestedStartupLayoutValue(currentUrl) === EXTERNAL_SAMPLE_LAYOUT_VALUE;
}

/**
 * This is loaded when the user has no layout selected on application launch
 * to avoid presenting the user with a blank layout.
 */
function buildMvpDefaultLayout(): LayoutData {
  return {
    configById: {
      "3D!human": {
        lichtblickPanelTitle: "Comparison / Human",
        followMode: "follow-pose",
        followTf: "base_link",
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
        scene: {
          syncCamera: true,
          transforms: {
            enablePreloading: true,
          },
        },
        topics: {
          "/human/smplx/mesh": {
            visible: true,
          },
          "/human/smplx/keypoints": {
            visible: true,
          },
          "/human/mano/left/mesh": {
            visible: true,
          },
          "/human/mano/right/mesh": {
            visible: true,
          },
        },
        layers: {
          "845139cb-26bc-40b3-8161-8ab60af4baf5": {
            visible: true,
            frameLocked: true,
            label: "Grid",
            instanceId: "845139cb-26bc-40b3-8161-8ab60af4baf5",
            layerId: "foxglove.Grid",
            size: 10,
            divisions: 10,
            lineWidth: 1,
            color: "#248eff",
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            order: 1,
          },
        },
      },
      "3D!object": {
        lichtblickPanelTitle: "Comparison / Object",
        followMode: "follow-pose",
        followTf: "base_link",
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
        scene: {
          syncCamera: true,
          transforms: {
            enablePreloading: true,
          },
        },
        topics: {
          "/object/main/pose": {
            visible: true,
          },
          "/object/main/mesh": {
            visible: true,
          },
        },
        layers: {
          "845139cb-26bc-40b3-8161-8ab60af4baf5": {
            visible: true,
            frameLocked: true,
            label: "Grid",
            instanceId: "845139cb-26bc-40b3-8161-8ab60af4baf5",
            layerId: "foxglove.Grid",
            size: 10,
            divisions: 10,
            lineWidth: 1,
            color: "#248eff",
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            order: 1,
          },
        },
      },
      "3D!robot": {
        lichtblickPanelTitle: "Comparison / Robot",
        followMode: "follow-pose",
        followTf: "base_link",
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
        scene: {
          syncCamera: true,
          transforms: {
            enablePreloading: true,
          },
        },
        topics: {
          "/robot/dexhand/mesh": {
            visible: true,
          },
          "/robot/eef/pose": {
            visible: true,
          },
        },
        layers: {
          "845139cb-26bc-40b3-8161-8ab60af4baf5": {
            visible: true,
            frameLocked: true,
            label: "Grid",
            instanceId: "845139cb-26bc-40b3-8161-8ab60af4baf5",
            layerId: "foxglove.Grid",
            size: 10,
            divisions: 10,
            lineWidth: 1,
            color: "#248eff",
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            order: 1,
          },
        },
      },
      "FixedCameraCalibration!fixed": {
        topicPath: "/mvp/camera/fixed/camera_info",
        expectedSchemaName: "foxglove.CameraCalibration",
        lichtblickPanelTitle: "Fixed Camera Calibration",
      },
      "Image!fixed": {
        lichtblickPanelTitle: "Fixed Camera",
        imageMode: {
          imageTopic: "/mvp/camera/fixed/compressed",
          calibrationTopic: "/mvp/camera/fixed/camera_info",
        },
      },
      "FixedCameraVideo!fixed": {
        topicPath: "/mvp/camera/fixed/compressed",
        expectedSchemaName: "foxglove.CompressedImage",
        calibrationTopicPath: "/mvp/camera/fixed/camera_info",
        calibrationExpectedSchemaName: "foxglove.CameraCalibration",
        lichtblickPanelTitle: "Fixed Camera Video",
      },
      "Image!egoview": {
        lichtblickPanelTitle: "EgoView",
        imageMode: {
          imageTopic: "/mvp/camera/egoview/compressed",
        },
      },
      "EgoViewVideo!egoview": {
        topicPath: "/mvp/camera/egoview/compressed",
        expectedSchemaName: "foxglove.CompressedImage",
        lichtblickPanelTitle: "EgoView Video",
      },
      "Image!depth": {
        lichtblickPanelTitle: "Depth",
        imageMode: {
          imageTopic: "/mvp/camera/fixed/depth",
          calibrationTopic: "/mvp/camera/fixed/camera_info",
        },
      },
      "DepthImage!depth": {
        topicPath: "/mvp/camera/fixed/depth",
        expectedSchemaName: "foxglove.RawImage",
        calibrationTopicPath: "/mvp/camera/fixed/camera_info",
        calibrationExpectedSchemaName: "foxglove.CameraCalibration",
        lichtblickPanelTitle: "Depth Image",
      },
      "UnifiedTfTree!tf": {
        topicPath: "/tf",
        expectedSchemaName: "foxglove.FrameTransform",
        requiredFrameId: "base_link",
        lichtblickPanelTitle: "Unified TF Tree",
      },
      "SmplxParameters!smplx": {
        topicPath: "/human/smplx/parameters",
        expectedSchemaName: "genrobot.SmplxParameters",
        lichtblickPanelTitle: "SMPL-X Parameters",
      },
      "SmplxMesh!mesh": {
        topicPath: "/human/smplx/mesh",
        expectedSchemaName: "foxglove.SceneUpdate",
        lichtblickPanelTitle: "SMPL-X Mesh",
      },
      "SmplxKeypoints!keypoints": {
        topicPath: "/human/smplx/keypoints",
        expectedSchemaName: "foxglove.PosesInFrame",
        lichtblickPanelTitle: "SMPL-X Keypoints",
      },
      "LeftManoMesh!left": {
        topicPath: "/human/mano/left/mesh",
        expectedSchemaName: "foxglove.SceneUpdate",
        lichtblickPanelTitle: "Left MANO Mesh",
      },
      "RightManoMesh!right": {
        topicPath: "/human/mano/right/mesh",
        expectedSchemaName: "foxglove.SceneUpdate",
        lichtblickPanelTitle: "Right MANO Mesh",
      },
      "ObjectPose!object": {
        topicPath: "/object/main/pose",
        expectedSchemaName: "foxglove.PoseInFrame",
        lichtblickPanelTitle: "Object Pose",
      },
      "ObjectMesh!mesh": {
        topicPath: "/object/main/mesh",
        expectedSchemaName: "foxglove.SceneUpdate",
        lichtblickPanelTitle: "Object Mesh",
      },
      "RobotMesh!mesh": {
        topicPath: "/robot/dexhand/mesh",
        expectedSchemaName: "foxglove.SceneUpdate",
        lichtblickPanelTitle: "Robot Mesh",
      },
      "RobotJointStates!robot": {
        topicPath: "/robot/dexhand/joint_states",
        expectedSchemaName: "genrobot.RobotJointState",
        lichtblickPanelTitle: "Robot Joint States",
      },
      "EndEffectorPose!eef": {
        topicPath: "/robot/eef/pose",
        expectedSchemaName: "foxglove.PoseInFrame",
        lichtblickPanelTitle: "End-Effector Pose",
      },
      "PlaybackPerformance!baseline": {
        lichtblickPanelTitle: "Playback Performance",
      },
      "Tab!baseline": {
        lichtblickPanelTitle: "Demo Baseline",
        activeTabIdx: 0,
        tabs: [
          {
            title: "MVP Coverage",
            layout: "MvpCoverage!mvpdemo",
          },
          {
            title: "Playback Performance",
            layout: "PlaybackPerformance!baseline",
          },
        ],
      },
      "Tab!inspection": {
        lichtblickPanelTitle: "Inspection",
        activeTabIdx: 0,
        tabs: [
          {
            title: "Fixed Camera Calibration",
            layout: "FixedCameraCalibration!fixed",
          },
          {
            title: "Fixed Camera Video",
            layout: "FixedCameraVideo!fixed",
          },
          {
            title: "EgoView Video",
            layout: "EgoViewVideo!egoview",
          },
          {
            title: "Depth Image",
            layout: "DepthImage!depth",
          },
          {
            title: "Unified TF Tree",
            layout: "UnifiedTfTree!tf",
          },
          {
            title: "SMPL-X Parameters",
            layout: "SmplxParameters!smplx",
          },
          {
            title: "SMPL-X Mesh",
            layout: "SmplxMesh!mesh",
          },
          {
            title: "SMPL-X Keypoints",
            layout: "SmplxKeypoints!keypoints",
          },
          {
            title: "Left MANO Mesh",
            layout: "LeftManoMesh!left",
          },
          {
            title: "Right MANO Mesh",
            layout: "RightManoMesh!right",
          },
          {
            title: "Object Pose",
            layout: "ObjectPose!object",
          },
          {
            title: "Object Mesh",
            layout: "ObjectMesh!mesh",
          },
          {
            title: "Robot Mesh",
            layout: "RobotMesh!mesh",
          },
          {
            title: "Robot Joint States",
            layout: "RobotJointStates!robot",
          },
          {
            title: "End-Effector Pose",
            layout: "EndEffectorPose!eef",
          },
        ],
      },
      "Tab!vision": {
        lichtblickPanelTitle: "Vision Demo",
        activeTabIdx: 0,
        tabs: [
          {
            title: "Fixed Camera",
            layout: "Image!fixed",
          },
          {
            title: "EgoView",
            layout: "Image!egoview",
          },
          {
            title: "Depth",
            layout: "Image!depth",
          },
        ],
      },
      "MvpCoverage!mvpdemo": {
        lichtblickPanelTitle: "MVP Topic Coverage",
      },
    },
    globalVariables: {},
    userNodes: {},
    playbackConfig: { ...defaultPlaybackConfig },
    layout: {
      first: {
        first: {
          first: "3D!human",
          second: {
            first: "3D!object",
            second: "3D!robot",
            direction: "row",
            splitPercentage: 50,
          },
          direction: "row",
          splitPercentage: 40,
        },
        second: "Tab!vision",
        direction: "row",
        splitPercentage: 72,
      },
      second: {
        first: "Tab!baseline",
        second: "Tab!inspection",
        direction: "column",
        splitPercentage: 48,
      },
      direction: "row",
      splitPercentage: 68,
    },
  };
}

function buildExternalSampleStartupLayout(): LayoutData {
  const layout = buildMvpDefaultLayout();
  const robot0StatusCards = [
    {
      title: "Fixed Camera Calibration",
      topicPath: "/mvp/camera/fixed/camera_info",
      expectedSchemaName: "foxglove.CameraCalibration",
      rawMessagesTitle: "Fixed Camera Calibration Raw Messages",
      summaryKind: "cameraCalibration",
    },
    {
      title: "Robot0 IMU",
      topicPath: "/robot0/sensor/imu",
      expectedSchemaName: "foxglove.IMUMeasurement",
      rawMessagesTitle: "Robot0 IMU Raw Messages",
      summaryKind: "imu",
    },
    {
      title: "Robot0 Magnetic Encoder",
      topicPath: "/robot0/sensor/magnetic_encoder",
      expectedSchemaName: "foxglove.MagneticEncoderMeasurement",
      rawMessagesTitle: "Robot0 Magnetic Encoder Raw Messages",
      summaryKind: "magneticEncoder",
    },
    {
      title: "Robot0 Robot Info",
      topicPath: "/robot0/sim/robot_info",
      expectedSchemaName: "foxglove.RobotInfo",
      rawMessagesTitle: "Robot0 Robot Info Raw Messages",
      summaryKind: "robotInfo",
    },
    {
      title: "Robot0 System Info",
      topicPath: "/robot0/system_info",
      expectedSchemaName: "foxglove.SystemInfo",
      rawMessagesTitle: "Robot0 System Info Raw Messages",
      summaryKind: "systemInfo",
    },
  ] as const;
  const robot1StatusCards = [
    {
      title: "EgoView Calibration",
      topicPath: "/robot1/sensor/camera0/camera_info",
      expectedSchemaName: "foxglove.CameraCalibration",
      rawMessagesTitle: "EgoView Calibration Raw Messages",
      summaryKind: "cameraCalibration",
    },
    {
      title: "Robot1 IMU",
      topicPath: "/robot1/sensor/imu",
      expectedSchemaName: "foxglove.IMUMeasurement",
      rawMessagesTitle: "Robot1 IMU Raw Messages",
      summaryKind: "imu",
    },
    {
      title: "Robot1 Magnetic Encoder",
      topicPath: "/robot1/sensor/magnetic_encoder",
      expectedSchemaName: "foxglove.MagneticEncoderMeasurement",
      rawMessagesTitle: "Robot1 Magnetic Encoder Raw Messages",
      summaryKind: "magneticEncoder",
    },
    {
      title: "Robot1 Robot Info",
      topicPath: "/robot1/sim/robot_info",
      expectedSchemaName: "foxglove.RobotInfo",
      rawMessagesTitle: "Robot1 Robot Info Raw Messages",
      summaryKind: "robotInfo",
    },
    {
      title: "Robot1 System Info",
      topicPath: "/robot1/system_info",
      expectedSchemaName: "foxglove.SystemInfo",
      rawMessagesTitle: "Robot1 System Info Raw Messages",
      summaryKind: "systemInfo",
    },
  ] as const;

  layout.configById["ExternalTeleopMonitor!monitorPreview"] = {
    lichtblickPanelTitle: "Teleop Monitor",
    fixedCamera: {
      title: "Fixed Camera",
      topicPath: "/mvp/camera/fixed/compressed",
      expectedSchemaName: "foxglove.CompressedImage",
      rawMessagesTitle: "Fixed Camera Raw Messages",
    },
    egoView: {
      title: "EgoView",
      topicPath: "/mvp/camera/egoview/compressed",
      expectedSchemaName: "foxglove.CompressedImage",
      rawMessagesTitle: "EgoView Raw Messages",
    },
    objectPose: {
      title: "Object Pose",
      topicPath: "/object/main/pose",
      expectedSchemaName: "foxglove.PoseInFrame",
      rawMessagesTitle: "Object Pose Raw Messages",
    },
    endEffectorPose: {
      title: "End-Effector Pose",
      topicPath: "/robot/eef/pose",
      expectedSchemaName: "foxglove.PoseInFrame",
      rawMessagesTitle: "End-Effector Pose Raw Messages",
    },
    robot0Status: {
      title: "Robot0 Status",
      cards: robot0StatusCards,
    },
    robot1Status: {
      title: "Robot1 Status",
      cards: robot1StatusCards,
    },
  };
  layout.layout = "ExternalTeleopMonitor!monitorPreview";

  return layout;
}

export function createDefaultLayout(currentUrl: string | undefined = getCurrentUrl()): LayoutData {
  return (
    getStaticDefaultLayout() ??
    (isExternalSampleStartupLayoutRequested(currentUrl)
      ? buildExternalSampleStartupLayout()
      : buildMvpDefaultLayout())
  );
}

export const defaultLayout: LayoutData = createDefaultLayout();
