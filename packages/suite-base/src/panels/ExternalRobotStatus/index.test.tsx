/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import MockPanelContextProvider from "@lichtblick/suite-base/components/MockPanelContextProvider";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";
import ThemeProvider from "@lichtblick/suite-base/theme/ThemeProvider";

import ExternalRobotStatusPanel, { defaultConfig } from "./index";

jest.mock("@lichtblick/suite-base/components/Panel", () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
}));

jest.mock("@lichtblick/suite-base/components/PanelToolbar", () => ({
  __esModule: true,
  default: () => <div data-testid="panel-toolbar" />,
}));

function renderPanel({
  config = defaultConfig,
  openSiblingPanel = jest.fn(),
  topics = [
    { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
    { name: "/robot0/sensor/imu", schemaName: "foxglove.IMUMeasurement" },
    {
      name: "/robot0/sensor/magnetic_encoder",
      schemaName: "foxglove.MagneticEncoderMeasurement",
    },
    { name: "/robot0/sim/robot_info", schemaName: "foxglove.RobotInfo" },
    { name: "/robot0/system_info", schemaName: "foxglove.SystemInfo" },
  ],
  datatypes = new Map([
    ["foxglove.CameraCalibration", { definitions: [] }],
    ["foxglove.IMUMeasurement", { definitions: [] }],
    ["foxglove.MagneticEncoderMeasurement", { definitions: [] }],
    ["foxglove.RobotInfo", { definitions: [] }],
    ["foxglove.SystemInfo", { definitions: [] }],
  ]),
  topicStats,
  messages,
}: {
  config?: React.ComponentProps<typeof ExternalRobotStatusPanel>["config"];
  openSiblingPanel?: jest.Mock;
  topics?: Array<{ name: string; schemaName?: string }>;
  datatypes?: Map<string, { definitions: readonly unknown[] }>;
  topicStats?: Map<string, { numMessages: number }>;
  messages?: Array<{
    topic: string;
    schemaName: string;
    receiveTime: { sec: number; nsec: number };
    message: Record<string, unknown>;
    sizeInBytes: number;
  }>;
}) {
  const saveConfig = jest.fn();

  render(
    <ThemeProvider isDark>
      <MockPanelContextProvider openSiblingPanel={openSiblingPanel}>
        <MockCurrentLayoutProvider>
          <MockMessagePipelineProvider
            topics={topics}
            datatypes={datatypes}
            topicStats={topicStats}
            messages={messages}
            activeData={{
              startTime: { sec: 10, nsec: 0 },
              currentTime: { sec: 12, nsec: 0 },
              endTime: { sec: 20, nsec: 0 },
            }}
          >
            <ExternalRobotStatusPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("ExternalRobotStatusPanel", () => {
  it("renders grouped summary cards for the configured topics and opens raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      config: {
        lichtblickPanelTitle: "Robot0 Status",
        cards: [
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
        ],
      },
      topicStats: new Map([
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
        ["/robot0/sensor/imu", { numMessages: 1 }],
        ["/robot0/sensor/magnetic_encoder", { numMessages: 1 }],
        ["/robot0/sim/robot_info", { numMessages: 1 }],
        ["/robot0/system_info", { numMessages: 1 }],
      ]),
      messages: [
        {
          topic: "/mvp/camera/fixed/camera_info",
          schemaName: "foxglove.CameraCalibration",
          receiveTime: { sec: 12, nsec: 1 },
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
          receiveTime: { sec: 12, nsec: 2 },
          sizeInBytes: 128,
          message: {
            angular_velocity: { x: 0.1, y: 0.2, z: 0.3 },
            linear_acceleration: { x: 0.4, y: 0.5, z: 0.6 },
          },
        },
        {
          topic: "/robot0/sensor/magnetic_encoder",
          schemaName: "foxglove.MagneticEncoderMeasurement",
          receiveTime: { sec: 12, nsec: 3 },
          sizeInBytes: 64,
          message: {
            header: { sequence_num: 3531 },
            value: 0.10300199687480927,
          },
        },
        {
          topic: "/robot0/sim/robot_info",
          schemaName: "foxglove.RobotInfo",
          receiveTime: { sec: 12, nsec: 4 },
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
          receiveTime: { sec: 12, nsec: 5 },
          sizeInBytes: 64,
          message: {
            pid: "1096",
            cpu_percent: 0.175,
            memory_percent: 0.10874551,
            rss_kb: "221900",
          },
        },
      ],
    });

    expect(await screen.findByText("Fixed Camera Calibration")).toBeInTheDocument();
    expect(screen.getByText("640 x 480")).toBeInTheDocument();
    expect(screen.getByText("equidistant")).toBeInTheDocument();
    expect(screen.getByText("Robot0 IMU")).toBeInTheDocument();
    expect(screen.getByText("0.100, 0.200, 0.300")).toBeInTheDocument();
    expect(screen.getByText("0.400, 0.500, 0.600")).toBeInTheDocument();
    expect(screen.getByText("Robot0 Magnetic Encoder")).toBeInTheDocument();
    expect(screen.getByText("0.103002")).toBeInTheDocument();
    expect(screen.getByText("3531")).toBeInTheDocument();
    expect(screen.getByText("Robot0 Robot Info")).toBeInTheDocument();
    expect(screen.getByText("das_gripper")).toBeInTheDocument();
    expect(screen.getByText("0.074, -0.033, 0.005")).toBeInTheDocument();
    expect(screen.getByText("Robot0 System Info")).toBeInTheDocument();
    expect(screen.getByText("1096")).toBeInTheDocument();
    expect(screen.getByText("0.175%")).toBeInTheDocument();
    expect(screen.getByText("221900 KB")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Open raw payload" })[0]!);

    expect(openSiblingPanel).toHaveBeenCalledTimes(1);
    const params = openSiblingPanel.mock.calls[0]![0] as {
      panelType: string;
      updateIfExists: boolean;
      siblingConfigCreator: (config: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(params.panelType).toBe("RawMessages");
    expect(params.updateIfExists).toBe(true);
    expect(params.siblingConfigCreator({})).toMatchObject({
      topicPath: "/mvp/camera/fixed/camera_info",
      expectedSchemaName: "foxglove.CameraCalibration",
      lichtblickPanelTitle: "Fixed Camera Calibration Raw Messages",
    });
  });
});
