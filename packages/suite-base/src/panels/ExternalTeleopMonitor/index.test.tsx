/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import MockPanelContextProvider from "@lichtblick/suite-base/components/MockPanelContextProvider";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";
import { MessageEvent } from "@lichtblick/suite-base/players/types";
import ThemeProvider from "@lichtblick/suite-base/theme/ThemeProvider";

import * as ExternalTeleopMonitorModule from "./index";
import ExternalTeleopMonitorPanel, { defaultConfig } from "./index";
import * as TrajectorySceneModule from "./TrajectoryScene";

jest.mock("./imageUrls", () => ({
  __esModule: true,
  createImageObjectUrl: jest.fn(() => "blob:preview"),
  revokeImageObjectUrl: jest.fn(),
}));

jest.mock("@lichtblick/suite-base/components/Panel", () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
}));

jest.mock("@lichtblick/suite-base/components/PanelToolbar", () => ({
  __esModule: true,
  default: () => <div data-testid="panel-toolbar" />,
}));

function makePoseMessage(topic: string, nsec: number, x: number, y: number, z: number): MessageEvent {
  return {
    topic,
    schemaName: "foxglove.PoseInFrame",
    receiveTime: { sec: 12, nsec },
    sizeInBytes: 128,
    message: {
      frame_id: "world",
      pose: {
        position: { x, y, z },
        orientation: { x: 0, y: 0, z: 0, w: 1 },
      },
    },
  };
}

function makeRobotInfoMessage(topic: string, robotName: string, x: number): MessageEvent {
  return {
    topic,
    schemaName: "foxglove.RobotInfo",
    receiveTime: { sec: 12, nsec: 1 },
    sizeInBytes: 128,
    message: {
      robotName,
      baseLink: {
        name: "base_link",
        transform: {
          position: { x, y: 0, z: 0 },
          orientation: { x: 0, y: 0, z: 0, w: 1 },
        },
      },
    },
  };
}

function makeMagneticEncoderMessage(topic: string, value: number): MessageEvent {
  return {
    topic,
    schemaName: "foxglove.MagneticEncoderMeasurement",
    receiveTime: { sec: 12, nsec: 1 },
    sizeInBytes: 64,
    message: { value },
  };
}

describe("ExternalTeleopMonitorPanel", () => {
  it("renders a teleop console layout with workspace tracking and robot stations", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();
    const saveConfig = jest.fn();
    const sceneSpy = jest.spyOn(TrajectorySceneModule, "TrajectoryScene");

    render(
      <ThemeProvider isDark>
        <MockPanelContextProvider openSiblingPanel={openSiblingPanel}>
          <MockCurrentLayoutProvider>
            <MockMessagePipelineProvider
              topics={[
                { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
                { name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" },
                { name: "/object/main/pose", schemaName: "foxglove.PoseInFrame" },
                { name: "/robot/eef/pose", schemaName: "foxglove.PoseInFrame" },
                { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
                { name: "/robot0/sensor/imu", schemaName: "foxglove.IMUMeasurement" },
                {
                  name: "/robot0/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                },
                { name: "/robot0/sim/robot_info", schemaName: "foxglove.RobotInfo" },
                { name: "/robot0/system_info", schemaName: "foxglove.SystemInfo" },
                {
                  name: "/robot1/sensor/camera0/camera_info",
                  schemaName: "foxglove.CameraCalibration",
                },
                { name: "/robot1/sensor/imu", schemaName: "foxglove.IMUMeasurement" },
                {
                  name: "/robot1/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                },
                { name: "/robot1/sim/robot_info", schemaName: "foxglove.RobotInfo" },
                { name: "/robot1/system_info", schemaName: "foxglove.SystemInfo" },
              ]}
              datatypes={
                new Map([
                  ["foxglove.CompressedImage", { definitions: [] }],
                  ["foxglove.PoseInFrame", { definitions: [] }],
                  ["foxglove.CameraCalibration", { definitions: [] }],
                  ["foxglove.IMUMeasurement", { definitions: [] }],
                  ["foxglove.MagneticEncoderMeasurement", { definitions: [] }],
                  ["foxglove.RobotInfo", { definitions: [] }],
                  ["foxglove.SystemInfo", { definitions: [] }],
                ])
              }
              topicStats={
                new Map([
                  ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
                  ["/mvp/camera/egoview/compressed", { numMessages: 1 }],
                  ["/object/main/pose", { numMessages: 1 }],
                  ["/robot/eef/pose", { numMessages: 1 }],
                  ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
                  ["/robot0/sensor/imu", { numMessages: 1 }],
                  ["/robot0/sensor/magnetic_encoder", { numMessages: 1 }],
                  ["/robot0/sim/robot_info", { numMessages: 1 }],
                  ["/robot0/system_info", { numMessages: 1 }],
                  ["/robot1/sensor/camera0/camera_info", { numMessages: 1 }],
                  ["/robot1/sensor/imu", { numMessages: 1 }],
                  ["/robot1/sensor/magnetic_encoder", { numMessages: 1 }],
                  ["/robot1/sim/robot_info", { numMessages: 1 }],
                  ["/robot1/system_info", { numMessages: 1 }],
                ])
              }
              messages={[
                {
                  topic: "/mvp/camera/fixed/compressed",
                  schemaName: "foxglove.CompressedImage",
                  receiveTime: { sec: 12, nsec: 1 },
                  sizeInBytes: 512,
                  message: {
                    frame_id: "das_center_optical_frame",
                    format: "jpeg",
                    data: new Uint8Array([0xff, 0xd8, 0xff]),
                  },
                },
                {
                  topic: "/mvp/camera/egoview/compressed",
                  schemaName: "foxglove.CompressedImage",
                  receiveTime: { sec: 12, nsec: 2 },
                  sizeInBytes: 512,
                  message: {
                    frame_id: "ego_center_optical_frame",
                    format: "jpeg",
                    data: new Uint8Array([0xff, 0xd8, 0xff]),
                  },
                },
                {
                  topic: "/object/main/pose",
                  schemaName: "foxglove.PoseInFrame",
                  receiveTime: { sec: 12, nsec: 3 },
                  sizeInBytes: 128,
                  message: {
                    frame_id: "world",
                    pose: {
                      position: { x: 0.074284, y: -0.033081, z: 0.00496 },
                      orientation: { x: 0.021, y: 0, z: 0, w: 1 },
                    },
                  },
                },
                {
                  topic: "/object/main/pose",
                  schemaName: "foxglove.PoseInFrame",
                  receiveTime: { sec: 12, nsec: 4 },
                  sizeInBytes: 128,
                  message: {
                    frame_id: "world",
                    pose: {
                      position: { x: 0.084284, y: -0.023081, z: 0.00896 },
                      orientation: { x: 0.021, y: 0, z: 0, w: 1 },
                    },
                  },
                },
                {
                  topic: "/robot/eef/pose",
                  schemaName: "foxglove.PoseInFrame",
                  receiveTime: { sec: 12, nsec: 5 },
                  sizeInBytes: 128,
                  message: {
                    frame_id: "world",
                    pose: {
                      position: { x: 0.052, y: -0.213, z: 0.001 },
                      orientation: { x: 0.041, y: 0, z: 0, w: 0.999 },
                    },
                  },
                },
                {
                  topic: "/robot/eef/pose",
                  schemaName: "foxglove.PoseInFrame",
                  receiveTime: { sec: 12, nsec: 6 },
                  sizeInBytes: 128,
                  message: {
                    frame_id: "world",
                    pose: {
                      position: { x: 0.062, y: -0.203, z: 0.004 },
                      orientation: { x: 0.041, y: 0, z: 0, w: 0.999 },
                    },
                  },
                },
                {
                  topic: "/mvp/camera/fixed/camera_info",
                  schemaName: "foxglove.CameraCalibration",
                  receiveTime: { sec: 12, nsec: 5 },
                  sizeInBytes: 256,
                  message: {
                    width: 640,
                    height: 480,
                    distortion_model: "equidistant",
                    K: [299.6, 0, 330.6, 0, 276.6, 239.0, 0, 0, 1],
                  },
                },
                {
                  topic: "/robot0/sensor/imu",
                  schemaName: "foxglove.IMUMeasurement",
                  receiveTime: { sec: 12, nsec: 6 },
                  sizeInBytes: 128,
                  message: {
                    angular_velocity: { x: 0.1, y: 0.2, z: 0.3 },
                    linear_acceleration: { x: 0.4, y: 0.5, z: 0.6 },
                  },
                },
                {
                  topic: "/robot0/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                  receiveTime: { sec: 12, nsec: 7 },
                  sizeInBytes: 64,
                  message: {
                    header: { sequence_num: 3531 },
                    value: 0.10300199687480927,
                  },
                },
                {
                  topic: "/robot0/sim/robot_info",
                  schemaName: "foxglove.RobotInfo",
                  receiveTime: { sec: 12, nsec: 8 },
                  sizeInBytes: 256,
                  message: {
                    robot_name: "das_gripper",
                    base_link: {
                      name: "base_link",
                      transform: {
                        position: { x: 0.074284, y: -0.033081, z: 0.00496 },
                      },
                    },
                  },
                },
                {
                  topic: "/robot0/system_info",
                  schemaName: "foxglove.SystemInfo",
                  receiveTime: { sec: 12, nsec: 9 },
                  sizeInBytes: 64,
                  message: {
                    pid: "1096",
                    cpu_percent: 0.175,
                    memory_percent: 0.10874551,
                    rss_kb: "221900",
                  },
                },
                {
                  topic: "/robot1/sensor/camera0/camera_info",
                  schemaName: "foxglove.CameraCalibration",
                  receiveTime: { sec: 12, nsec: 10 },
                  sizeInBytes: 256,
                  message: {
                    width: 640,
                    height: 480,
                    distortion_model: "equidistant",
                    K: [299.6, 0, 330.6, 0, 276.6, 239.0, 0, 0, 1],
                  },
                },
                {
                  topic: "/robot1/sensor/imu",
                  schemaName: "foxglove.IMUMeasurement",
                  receiveTime: { sec: 12, nsec: 11 },
                  sizeInBytes: 128,
                  message: {
                    angular_velocity: { x: -0.1, y: -0.2, z: -0.3 },
                    linear_acceleration: { x: 0.6, y: 0.5, z: 0.4 },
                  },
                },
                {
                  topic: "/robot1/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                  receiveTime: { sec: 12, nsec: 12 },
                  sizeInBytes: 64,
                  message: {
                    header: { sequence_num: 3532 },
                    value: 0.204,
                  },
                },
                {
                  topic: "/robot1/sim/robot_info",
                  schemaName: "foxglove.RobotInfo",
                  receiveTime: { sec: 12, nsec: 13 },
                  sizeInBytes: 256,
                  message: {
                    robot_name: "ego_gripper",
                    base_link: {
                      name: "ego_link",
                      transform: {
                        position: { x: 0.011, y: 0.022, z: 0.033 },
                      },
                    },
                  },
                },
                {
                  topic: "/robot1/system_info",
                  schemaName: "foxglove.SystemInfo",
                  receiveTime: { sec: 12, nsec: 14 },
                  sizeInBytes: 64,
                  message: {
                    pid: "2096",
                    cpu_percent: 0.275,
                    memory_percent: 0.20874551,
                    rss_kb: "321900",
                  },
                },
              ]}
              activeData={{
                startTime: { sec: 10, nsec: 0 },
                currentTime: { sec: 12, nsec: 0 },
                endTime: { sec: 20, nsec: 0 },
              }}
            >
              <ExternalTeleopMonitorPanel config={defaultConfig} saveConfig={saveConfig} />
            </MockMessagePipelineProvider>
          </MockCurrentLayoutProvider>
        </MockPanelContextProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByAltText("Fixed Camera preview")).toHaveAttribute("src", "blob:preview");
    expect(screen.getByAltText("EgoView preview")).toHaveAttribute("src", "blob:preview");
    expect(screen.getByText("Remote Camera Feeds")).toBeInTheDocument();
    expect(screen.getByText("0.103002")).toBeInTheDocument();
    expect(document.querySelector(".arco-split.arco-split-horizontal")).not.toBeNull();
    expect(document.querySelector(".pane-3d")).not.toBeNull();
    expect(screen.getByTestId("teleop-trajectory-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("teleop-model-assets")).toHaveTextContent("das_gripper_v2_1");
    expect(screen.getByTestId("teleop-model-assets")).not.toHaveTextContent("DAS_Gripper_V4");
    expect(screen.getByTestId("teleop-trajectory-stats")).toHaveTextContent("4 samples");
    const sceneProps = sceneSpy.mock.calls
      .map(([props]) => props)
      .find((props) => props.robots != undefined && props.robots.length >= 2);
    expect(sceneProps?.robots?.[0]?.topic).toBe("/object/main/pose");
    expect(sceneProps?.robots?.[0]?.points.at(-1)).toEqual(
      expect.objectContaining({ x: 0.084284, y: -0.023081, z: 0.00896 }),
    );
    expect(sceneProps?.robots?.[1]?.topic).toBe("/robot/eef/pose");
    expect(sceneProps?.robots?.[1]?.points.at(-1)).toEqual(
      expect.objectContaining({ x: 0.062, y: -0.203, z: 0.004 }),
    );
    const statsCanvases = document.querySelectorAll(".info-panel canvas");
    expect(statsCanvases).toHaveLength(3);
    expect(statsCanvases[0]).toHaveAttribute("title", "FPS");
    expect(statsCanvases[1]).toHaveAttribute("title", "MS");
    expect(statsCanvases[2]).toHaveAttribute("title", "MB");
    expect(screen.getByText("/robot0/sensor/magnetic_encoder")).toBeInTheDocument();
    expect(screen.getByText("/robot0/sensor/imu")).toBeInTheDocument();
    expect(screen.getAllByText(/angular_velocity/i)).not.toHaveLength(0);
    expect(screen.getByTestId("teleop-icon-cube")).toBeInTheDocument();
    expect(screen.getByTestId("teleop-icon-ruler")).toBeInTheDocument();
    expect(screen.getByTestId("teleop-icon-crosshairs")).toBeInTheDocument();
    expect(screen.getByTitle("Hand tracking topics")).toBeInTheDocument();
    expect(screen.getByTitle("跟随设备")).toBeInTheDocument();
    expect(
      screen.getByTitle("叠加坐标系：开启时同时显示模型与三轴+名称；关闭时仅显示模型"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Open Fixed Camera raw payload" }));

    expect(openSiblingPanel).toHaveBeenCalledTimes(1);
    expect(openSiblingPanel.mock.calls[0]?.[0]).toMatchObject({
      panelType: "RawMessages",
      updateIfExists: true,
    });
  });

  it("renders trajectory history from preloaded mcap blocks before playback advances", async () => {
    render(
      <ThemeProvider isDark>
        <MockPanelContextProvider openSiblingPanel={jest.fn()}>
          <MockCurrentLayoutProvider>
            <MockMessagePipelineProvider
              topics={[
                { name: "/object/main/pose", schemaName: "foxglove.PoseInFrame" },
                { name: "/robot/eef/pose", schemaName: "foxglove.PoseInFrame" },
              ]}
              datatypes={new Map([["foxglove.PoseInFrame", { definitions: [] }]])}
              topicStats={
                new Map([
                  ["/object/main/pose", { numMessages: 3 }],
                  ["/robot/eef/pose", { numMessages: 3 }],
                ])
              }
              messages={[
                makePoseMessage("/object/main/pose", 7, 0.11, -0.03, 0.02),
                makePoseMessage("/robot/eef/pose", 8, 0.07, -0.21, 0.01),
              ]}
              progress={{
                messageCache: {
                  startTime: { sec: 12, nsec: 0 },
                  blocks: [
                    {
                      sizeInBytes: 256,
                      messagesByTopic: {
                        "/object/main/pose": [
                          makePoseMessage("/object/main/pose", 1, 0.01, -0.01, 0.001),
                          makePoseMessage("/object/main/pose", 2, 0.02, -0.015, 0.002),
                        ],
                        "/robot/eef/pose": [
                          makePoseMessage("/robot/eef/pose", 3, 0.03, -0.2, 0.003),
                        ],
                      },
                    },
                    {
                      sizeInBytes: 256,
                      messagesByTopic: {
                        "/object/main/pose": [
                          makePoseMessage("/object/main/pose", 4, 0.03, -0.02, 0.003),
                        ],
                        "/robot/eef/pose": [
                          makePoseMessage("/robot/eef/pose", 5, 0.04, -0.205, 0.004),
                          makePoseMessage("/robot/eef/pose", 6, 0.05, -0.21, 0.005),
                        ],
                      },
                    },
                  ],
                },
              }}
            >
              <ExternalTeleopMonitorPanel config={defaultConfig} saveConfig={jest.fn()} />
            </MockMessagePipelineProvider>
          </MockCurrentLayoutProvider>
        </MockPanelContextProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByTestId("teleop-trajectory-stats")).toHaveTextContent("6 samples");
  });

  it("renders text panes when payloads contain bigint fields", () => {
    render(
      <ThemeProvider isDark>
        <MockPanelContextProvider openSiblingPanel={jest.fn()}>
          <MockCurrentLayoutProvider>
            <MockMessagePipelineProvider
              topics={[
                {
                  name: "/robot0/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                },
                { name: "/robot0/sensor/imu", schemaName: "foxglove.IMUMeasurement" },
              ]}
              datatypes={
                new Map([
                  ["foxglove.MagneticEncoderMeasurement", { definitions: [] }],
                  ["foxglove.IMUMeasurement", { definitions: [] }],
                ])
              }
              topicStats={
                new Map([
                  ["/robot0/sensor/magnetic_encoder", { numMessages: 1 }],
                  ["/robot0/sensor/imu", { numMessages: 1 }],
                ])
              }
              messages={[
                {
                  topic: "/robot0/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                  receiveTime: { sec: 12, nsec: 7 },
                  sizeInBytes: 64,
                  message: {
                    header: { sequence_num: 3531n },
                    value: 0.10300199687480927,
                  },
                },
                {
                  topic: "/robot0/sensor/imu",
                  schemaName: "foxglove.IMUMeasurement",
                  receiveTime: { sec: 12, nsec: 6 },
                  sizeInBytes: 128,
                  message: {
                    angular_velocity: { x: 0.1, y: 0.2, z: 0.3 },
                    linear_acceleration: { x: 0.4, y: 0.5, z: 0.6 },
                  },
                },
              ]}
            >
              <ExternalTeleopMonitorPanel config={defaultConfig} saveConfig={jest.fn()} />
            </MockMessagePipelineProvider>
          </MockCurrentLayoutProvider>
        </MockPanelContextProvider>
      </ThemeProvider>,
    );

    expect(screen.getByText("/robot0/sensor/magnetic_encoder")).toBeInTheDocument();
    expect(screen.getByText(/"sequence_num": "3531"/)).toBeInTheDocument();
  });

  it("keeps the lower three.js area at the GenRobot monitor split height", async () => {
    render(
      <ThemeProvider isDark>
        <MockPanelContextProvider openSiblingPanel={jest.fn()}>
          <MockCurrentLayoutProvider>
            <MockMessagePipelineProvider
              topics={[
                { name: "/object/main/pose", schemaName: "foxglove.PoseInFrame" },
                { name: "/robot/eef/pose", schemaName: "foxglove.PoseInFrame" },
                {
                  name: "/robot0/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                },
                { name: "/robot0/sensor/imu", schemaName: "foxglove.IMUMeasurement" },
              ]}
              datatypes={
                new Map([
                  ["foxglove.PoseInFrame", { definitions: [] }],
                  ["foxglove.MagneticEncoderMeasurement", { definitions: [] }],
                  ["foxglove.IMUMeasurement", { definitions: [] }],
                ])
              }
              topicStats={
                new Map([
                  ["/object/main/pose", { numMessages: 1 }],
                  ["/robot/eef/pose", { numMessages: 1 }],
                  ["/robot0/sensor/magnetic_encoder", { numMessages: 1 }],
                  ["/robot0/sensor/imu", { numMessages: 1 }],
                ])
              }
              messages={[
                {
                  topic: "/object/main/pose",
                  schemaName: "foxglove.PoseInFrame",
                  receiveTime: { sec: 12, nsec: 3 },
                  sizeInBytes: 128,
                  message: {
                    frame_id: "world",
                    pose: {
                      position: { x: 0.074284, y: -0.033081, z: 0.00496 },
                      orientation: { x: 0.021, y: 0, z: 0, w: 1 },
                    },
                  },
                },
                {
                  topic: "/robot/eef/pose",
                  schemaName: "foxglove.PoseInFrame",
                  receiveTime: { sec: 12, nsec: 4 },
                  sizeInBytes: 128,
                  message: {
                    frame_id: "world",
                    pose: {
                      position: { x: 0.052, y: -0.213, z: 0.001 },
                      orientation: { x: 0.041, y: 0, z: 0, w: 0.999 },
                    },
                  },
                },
                {
                  topic: "/robot0/sensor/magnetic_encoder",
                  schemaName: "foxglove.MagneticEncoderMeasurement",
                  receiveTime: { sec: 12, nsec: 7 },
                  sizeInBytes: 64,
                  message: {
                    header: { sequence_num: 3531 },
                    value: 0.10300199687480927,
                  },
                },
                {
                  topic: "/robot0/sensor/imu",
                  schemaName: "foxglove.IMUMeasurement",
                  receiveTime: { sec: 12, nsec: 6 },
                  sizeInBytes: 128,
                  message: {
                    angular_velocity: { x: 0.1, y: 0.2, z: 0.3 },
                    linear_acceleration: { x: 0.4, y: 0.5, z: 0.6 },
                  },
                },
              ]}
            >
              <ExternalTeleopMonitorPanel config={defaultConfig} saveConfig={jest.fn()} />
            </MockMessagePipelineProvider>
          </MockCurrentLayoutProvider>
        </MockPanelContextProvider>
      </ThemeProvider>,
    );

    const lowerSurface = document.querySelector(".arco-split.arco-split-horizontal")?.parentElement;
    expect(lowerSurface).not.toBeNull();
    expect(lowerSurface).toHaveStyle({ flexShrink: "0" });
    const referenceSplit = document.querySelector(".arco-split.arco-split-horizontal");
    expect(lowerSurface).toHaveStyle({ minHeight: "calc(308px + 16px)" });
    expect(referenceSplit).toHaveStyle({ flex: "0 0 308px" });
    expect(referenceSplit).toHaveStyle({ height: "308px" });
    expect(await screen.findByTestId("teleop-trajectory-canvas")).toBeInTheDocument();
  });

  it("pairs robot_info models with magnetic encoders by robot id instead of card order", () => {
    const internals = (ExternalTeleopMonitorModule as unknown as {
      __testInternals?: {
        buildRobotModelSeries: (args: {
          magneticEncoderConfigs: unknown[];
          messagesByTopic: Record<string, readonly MessageEvent[]>;
          poseConfigs?: unknown[];
          robotInfoConfigs: unknown[];
        }) => { magneticEncoderValue?: number; points: unknown[]; robotId: string }[];
      };
    }).__testInternals;

    const series = internals?.buildRobotModelSeries({
      robotInfoConfigs: [
        {
          title: "Robot0 Robot Info",
          topicPath: "/robot0/sim/robot_info",
          summaryKind: "robotInfo",
        },
        {
          title: "Robot1 Robot Info",
          topicPath: "/robot1/sim/robot_info",
          summaryKind: "robotInfo",
        },
      ],
      magneticEncoderConfigs: [
        {
          title: "Robot1 Magnetic Encoder",
          topicPath: "/robot1/sensor/magnetic_encoder",
          summaryKind: "magneticEncoder",
        },
        {
          title: "Robot0 Magnetic Encoder",
          topicPath: "/robot0/sensor/magnetic_encoder",
          summaryKind: "magneticEncoder",
        },
      ],
      poseConfigs: [
        {
          title: "End-Effector Pose",
          topicPath: "/robot/eef/pose",
        },
      ],
      messagesByTopic: {
        "/robot0/sim/robot_info": [makeRobotInfoMessage("/robot0/sim/robot_info", "das_gripper", 0)],
        "/robot1/sim/robot_info": [makeRobotInfoMessage("/robot1/sim/robot_info", "das_gripper", 1)],
        "/robot/eef/pose": [
          makePoseMessage("/robot/eef/pose", 1, 0.4, 0.5, 0.6),
          makePoseMessage("/robot/eef/pose", 2, 0.7, 0.8, 0.9),
        ],
        "/robot0/sensor/magnetic_encoder": [
          makeMagneticEncoderMessage("/robot0/sensor/magnetic_encoder", 0.11),
        ],
        "/robot1/sensor/magnetic_encoder": [
          makeMagneticEncoderMessage("/robot1/sensor/magnetic_encoder", 0.22),
        ],
      },
    });

    expect(series).toEqual([
      expect.objectContaining({ robotId: "robot0_sim", magneticEncoderValue: 0.11 }),
      expect.objectContaining({ robotId: "robot1_sim", magneticEncoderValue: 0.22 }),
    ]);
    expect(series?.[0]?.points).toEqual([
      expect.objectContaining({ x: 0.4, y: 0.5, z: 0.6 }),
      expect.objectContaining({ x: 0.7, y: 0.8, z: 0.9 }),
    ]);
    expect(series?.[1]?.points).toEqual([expect.objectContaining({ x: 1, y: 0, z: 0 })]);
  });

  it("applies target URDF joint values to the joint object when links share the same name", async () => {
    const THREE = await import("three");
    const internals = (TrajectorySceneModule as unknown as {
      __testInternals?: {
        applyJointValue: (root: THREE.Object3D, name: string, value: number) => boolean;
        attachJointSetters: (root: THREE.Object3D) => void;
      };
    }).__testInternals;
    const root = new THREE.Group();
    const linkWithSameName = new THREE.Group();
    linkWithSameName.name = "Left1_Left";
    const jointWithSameName = new THREE.Group();
    jointWithSameName.name = "Left1_Left";
    jointWithSameName.userData.urdfJoint = {
      axis: [1, 0, 0],
      originQuaternion: [0, 0, 0, 1],
    };
    root.add(linkWithSameName);
    root.add(jointWithSameName);

    internals?.attachJointSetters(root);
    const applied = internals?.applyJointValue(root, "Left1_Left", 0.42);

    expect(applied).toBe(true);
    expect(jointWithSameName.quaternion.x).not.toBe(0);
    expect(linkWithSameName.quaternion.x).toBe(0);
  });

  it("normalizes robot_info.joints for the same fallback path used by the target monitor", () => {
    const internals = (TrajectorySceneModule as unknown as {
      __testInternals?: {
        getRobotInfoJointCommands: (
          message: Record<string, unknown> | undefined,
        ) => { name: string; value: number }[];
      };
    }).__testInternals;

    expect(
      internals?.getRobotInfoJointCommands({
        joints: [
          { name: "joint_a", value: 1.25 },
          { name: "joint_b" },
          { name: "", value: 9 },
          { value: 4 },
        ],
      }),
    ).toEqual([
      { name: "joint_a", value: 1.25 },
      { name: "joint_b", value: 0 },
    ]);
  });

  it("uses pose-in-frame payloads and playback time to place the target gripper on the trajectory", () => {
    const internals = (TrajectorySceneModule as unknown as {
      __testInternals?: {
        getCurrentTrajectoryPoint: (
          points: { timestampSec?: number; x: number; y: number; z: number }[],
          currentTimeSec: number | undefined,
        ) => { x: number; y: number; z: number } | undefined;
        getRobotPose: (message: Record<string, unknown> | undefined) =>
          | {
              orientation?: import("three").Quaternion;
              position: import("three").Vector3;
            }
          | undefined;
      };
    }).__testInternals;

    expect(
      internals?.getCurrentTrajectoryPoint(
        [
          { timestampSec: 12.0, x: 0, y: 0, z: 0 },
          { timestampSec: 12.2, x: 1, y: 2, z: 3 },
          { timestampSec: 12.4, x: 9, y: 9, z: 9 },
        ],
        12.21,
      ),
    ).toEqual(expect.objectContaining({ x: 1, y: 2, z: 3 }));

    const pose = internals?.getRobotPose({
      pose: {
        position: { x: 4, y: 5, z: 6 },
        orientation: { x: 0, y: 0, z: 0, w: 1 },
      },
    });

    expect(pose?.position.toArray()).toEqual([4, 5, 6]);
  });
});
