/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import MockPanelContextProvider from "@lichtblick/suite-base/components/MockPanelContextProvider";
import { useCurrentLayoutActions } from "@lichtblick/suite-base/context/CurrentLayoutContext";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";
import ThemeProvider from "@lichtblick/suite-base/theme/ThemeProvider";

import FixedCameraCalibrationPanel, { defaultConfig } from "./index";

jest.mock("@lichtblick/suite-base/components/Panel", () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
}));

jest.mock("@lichtblick/suite-base/components/PanelToolbar", () => ({
  __esModule: true,
  default: () => <div data-testid="panel-toolbar" />,
}));

function SeedMvpCoverageState({
  sharedState,
}: {
  sharedState: Record<string, unknown>;
}): React.JSX.Element {
  const { updateSharedPanelState } = useCurrentLayoutActions();

  useEffect(() => {
    updateSharedPanelState("MvpCoverage", sharedState);
  }, [sharedState, updateSharedPanelState]);

  return <></>;
}

function renderPanel({
  config = defaultConfig,
  openSiblingPanel = jest.fn(),
  topics = [{ name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" }],
  datatypes = new Map([
    [
      "foxglove.CameraCalibration",
      {
        definitions: [],
      },
    ],
  ]),
  topicStats,
  messages,
  sharedState,
}: {
  config?: React.ComponentProps<typeof FixedCameraCalibrationPanel>["config"];
  openSiblingPanel?: jest.Mock;
  topics?: Array<{ name: string; schemaName?: string }>;
  datatypes?: Map<string, { definitions: readonly unknown[] }>;
  topicStats?: Map<string, { numMessages: number }>;
  sharedState?: Record<string, unknown>;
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
          {sharedState ? <SeedMvpCoverageState sharedState={sharedState} /> : undefined}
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
            <FixedCameraCalibrationPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("FixedCameraCalibrationPanel", () => {
  it("renders a latest-message summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/mvp/camera/fixed/camera_info",
          schemaName: "foxglove.CameraCalibration",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            width: 1928,
            height: 1208,
            frame_id: "camera_frame",
            distortion_model: "rational_polynomial",
            K: [1214.314459, 0, 964.3224501, 0, 1214.314459, 540.9620611, 0, 0, 1],
            P: [1214.314459, 0, 964.3224501, 0, 0, 1214.314459, 540.9620611, 0, 0, 0, 1, 0],
            D: [
              0.023768356069922447,
              -0.31508326530456543,
              -0.000028460506655392237,
              -0.000457515794551,
              -0.01789267733693123,
              0.4375666677951813,
              -0.39708587527275085,
              -0.10816607624292374,
            ],
            R: [1, 0, 0, 0, 1, 0, 0, 0, 1],
          },
        },
      ],
      topicStats: new Map([["/mvp/camera/fixed/camera_info", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Fixed camera calibration summary")).toBeInTheDocument();
    expect(screen.getByText("Frame")).toBeInTheDocument();
    expect(screen.getByText("camera_frame")).toBeInTheDocument();
    expect(screen.getByText("Resolution")).toBeInTheDocument();
    expect(screen.getByText("1928 x 1208")).toBeInTheDocument();
    expect(screen.getByText("Distortion model")).toBeInTheDocument();
    expect(screen.getByText("rational_polynomial")).toBeInTheDocument();
    expect(screen.getByText("Intrinsics")).toBeInTheDocument();
    expect(screen.getByText("fx=1214.314, fy=1214.314, cx=964.322, cy=540.962")).toBeInTheDocument();
    expect(screen.getByText("Distortion coefficients")).toBeInTheDocument();
    expect(screen.getByText("8 coeffs")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Open raw payload" }));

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

  it("shows a schema-mismatch empty state for incorrectly typed calibration topics", async () => {
    renderPanel({
      topics: [{ name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.SceneUpdate" }],
      datatypes: new Map([
        [
          "foxglove.SceneUpdate",
          {
            definitions: [],
          },
        ],
      ]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes(
        "Configured topic /mvp/camera/fixed/camera_info uses schema foxglove.SceneUpdate, expected foxglove.CameraCalibration.",
      ),
    );

    expect(emptyState).toHaveTextContent(
      "Fixed camera and depth views stay blocked until this topic resolves to foxglove.CameraCalibration.",
    );
  });

  it("shows an empty-topic state with calibration impact guidance when camera_info has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/mvp/camera/fixed/camera_info", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /mvp/camera/fixed/camera_info has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Fixed camera and depth views stay blocked until camera calibration messages arrive.",
    );
  });

  it("lists downstream MVP surfaces blocked by missing calibration messages", async () => {
    renderPanel({
      topicStats: new Map([["/mvp/camera/fixed/camera_info", { numMessages: 0 }]]),
      sharedState: {
        blockedSurfaces: [
          {
            label: "Vision / Fixed Camera",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
          {
            label: "Vision / Depth",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
          {
            label: "Inspection / Fixed Camera Calibration",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
          {
            label: "Inspection / Fixed Camera Video",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
        ],
      },
    });

    expect(
      await screen.findByText("Blocked downstream surfaces"),
    ).toBeInTheDocument();
    expect(screen.getByText("Vision / Fixed Camera")).toBeInTheDocument();
    expect(screen.getByText("Vision / Depth")).toBeInTheDocument();
    expect(screen.getByText("Inspection / Fixed Camera Video")).toBeInTheDocument();
    expect(screen.queryByText("Inspection / Fixed Camera Calibration")).not.toBeInTheDocument();
    expect(
      screen.getAllByText("empty /mvp/camera/fixed/camera_info").length,
    ).toBeGreaterThan(0);
  });

  it("reads dedicated vision and inspection blocker channels for missing calibration messages", async () => {
    renderPanel({
      topicStats: new Map([["/mvp/camera/fixed/camera_info", { numMessages: 0 }]]),
      sharedState: {
        blockedVisionSurfaces: [
          {
            label: "Vision / Fixed Camera",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
          {
            label: "Vision / Depth",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
        ],
        blockedInspectionSurfaces: [
          {
            label: "Inspection / Fixed Camera Calibration",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
          {
            label: "Inspection / Fixed Camera Video",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/fixed/camera_info"],
          },
        ],
      },
    });

    expect(await screen.findByText("Blocked downstream surfaces")).toBeInTheDocument();
    expect(screen.getByText("Vision / Fixed Camera")).toBeInTheDocument();
    expect(screen.getByText("Vision / Depth")).toBeInTheDocument();
    expect(screen.getByText("Inspection / Fixed Camera Video")).toBeInTheDocument();
    expect(screen.queryByText("Inspection / Fixed Camera Calibration")).not.toBeInTheDocument();
    expect(screen.getAllByText("empty /mvp/camera/fixed/camera_info").length).toBeGreaterThan(0);
  });

  it("shows a waiting state while the calibration topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map(),
    });

    expect(await screen.findByText("Waiting for fixed camera calibration…")).toBeInTheDocument();
  });

  it("surfaces warnings when calibration payloads are incomplete", async () => {
    renderPanel({
      messages: [
        {
          topic: "/mvp/camera/fixed/camera_info",
          schemaName: "foxglove.CameraCalibration",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            width: 0,
            height: 0,
            frame_id: "",
            distortion_model: "",
            K: [1, 2, 3],
            P: [1, 2, 3, 4],
            D: [],
            R: [1, 0, 0],
          },
        },
      ],
      topicStats: new Map([["/mvp/camera/fixed/camera_info", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Calibration payload is incomplete.")).toBeInTheDocument();
    expect(screen.getByText("missing frame_id, width, height, distortion_model")).toBeInTheDocument();
    expect(screen.getByText("Calibration matrices have unexpected sizes.")).toBeInTheDocument();
    expect(screen.getByText("K=3, P=4, R=3")).toBeInTheDocument();
    expect(screen.getByText("Distortion coefficients are empty.")).toBeInTheDocument();
    expect(screen.getByText("D=[]")).toBeInTheDocument();
  });
});
