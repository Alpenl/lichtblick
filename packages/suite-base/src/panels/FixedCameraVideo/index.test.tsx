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

import FixedCameraVideoPanel, { defaultConfig } from "./index";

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

function SeedThreeDeeState({
  sharedState,
}: {
  sharedState: Record<string, unknown>;
}): React.JSX.Element {
  const { updateSharedPanelState } = useCurrentLayoutActions();

  useEffect(() => {
    updateSharedPanelState("3D", sharedState);
  }, [sharedState, updateSharedPanelState]);

  return <></>;
}

function renderPanel({
  config = defaultConfig,
  openSiblingPanel = jest.fn(),
  topics = [
    { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
    { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
  ],
  datatypes = new Map([
    [
      "foxglove.CompressedImage",
      {
        definitions: [],
      },
    ],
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
  threeDeeSharedState,
}: {
  config?: React.ComponentProps<typeof FixedCameraVideoPanel>["config"];
  openSiblingPanel?: jest.Mock;
  topics?: Array<{ name: string; schemaName?: string }>;
  datatypes?: Map<string, { definitions: readonly unknown[] }>;
  topicStats?: Map<string, { numMessages: number }>;
  sharedState?: Record<string, unknown>;
  threeDeeSharedState?: Record<string, unknown>;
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
          {threeDeeSharedState ? <SeedThreeDeeState sharedState={threeDeeSharedState} /> : undefined}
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
            <FixedCameraVideoPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("FixedCameraVideoPanel", () => {
  it("renders a latest-video summary and can open raw debugging for both video and calibration", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/mvp/camera/fixed/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "camera_frame",
            format: "png",
            data: new Uint8Array(2048),
          },
        },
        {
          topic: "/mvp/camera/fixed/camera_info",
          schemaName: "foxglove.CameraCalibration",
          receiveTime: { sec: 12, nsec: 320000000 },
          sizeInBytes: 200,
          message: {
            timestamp: { sec: 12, nsec: 200000000 },
            width: 640,
            height: 480,
            frame_id: "camera_frame",
            distortion_model: "rational_polynomial",
            K: [500, 0, 320, 0, 500, 240, 0, 0, 1],
            P: [500, 0, 320, 0, 0, 500, 240, 0, 0, 0, 1, 0],
            D: [0.1, 0.2, 0, 0],
            R: [1, 0, 0, 0, 1, 0, 0, 0, 1],
          },
        },
      ],
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
      ]),
    });

    expect(await screen.findByText("Fixed camera video summary")).toBeInTheDocument();
    expect(screen.getByText("Frame")).toBeInTheDocument();
    expect(screen.getByText("camera_frame")).toBeInTheDocument();
    expect(screen.getByText("Format")).toBeInTheDocument();
    expect(screen.getByText("png")).toBeInTheDocument();
    expect(screen.getByText("Payload")).toBeInTheDocument();
    expect(screen.getByText("2048 bytes")).toBeInTheDocument();
    expect(screen.getByText("Calibration topic")).toBeInTheDocument();
    expect(screen.getByText("/mvp/camera/fixed/camera_info")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Open raw video payload" }));
    await user.click(screen.getByRole("button", { name: "Open raw calibration payload" }));

    expect(openSiblingPanel).toHaveBeenCalledTimes(2);

    const videoParams = openSiblingPanel.mock.calls[0]![0] as {
      panelType: string;
      updateIfExists: boolean;
      siblingConfigCreator: (config: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(videoParams.panelType).toBe("RawMessages");
    expect(videoParams.updateIfExists).toBe(true);
    expect(videoParams.siblingConfigCreator({})).toMatchObject({
      topicPath: "/mvp/camera/fixed/compressed",
      expectedSchemaName: "foxglove.CompressedImage",
      lichtblickPanelTitle: "Fixed Camera Video Raw Messages",
    });

    const calibrationParams = openSiblingPanel.mock.calls[1]![0] as {
      panelType: string;
      updateIfExists: boolean;
      siblingConfigCreator: (config: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(calibrationParams.panelType).toBe("RawMessages");
    expect(calibrationParams.updateIfExists).toBe(true);
    expect(calibrationParams.siblingConfigCreator({})).toMatchObject({
      topicPath: "/mvp/camera/fixed/camera_info",
      expectedSchemaName: "foxglove.CameraCalibration",
      lichtblickPanelTitle: "Fixed Camera Video Calibration Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed video topics", async () => {
    renderPanel({
      topics: [
        { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.SceneUpdate" },
        { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
      ],
      datatypes: new Map([
        [
          "foxglove.SceneUpdate",
          {
            definitions: [],
          },
        ],
        [
          "foxglove.CameraCalibration",
          {
            definitions: [],
          },
        ],
      ]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes(
        "Configured topic /mvp/camera/fixed/compressed uses schema foxglove.SceneUpdate, expected foxglove.CompressedImage.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Fixed camera inspection and the default fixed-camera surface stay blocked until this topic resolves to foxglove.CompressedImage.",
    );
  });

  it("shows an empty-topic state with fixed-camera impact guidance when the video topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 0 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
      ]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /mvp/camera/fixed/compressed has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Fixed camera inspection stays blank, and the fixed-camera vision demo cannot render frames until this topic publishes image messages.",
    );
  });

  it("shows a waiting state while the video topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
      ]),
    });

    expect(await screen.findByText("Waiting for next fixed camera video…")).toBeInTheDocument();
  });

  it("stays in the waiting state while datatypes are still loading for a healthy video topic", async () => {
    renderPanel({
      datatypes: new Map(),
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
      ]),
    });

    expect(await screen.findByText("Waiting for next fixed camera video…")).toBeInTheDocument();
    expect(
      screen.queryByText(/uses unsupported schema foxglove\.CompressedImage\./),
    ).not.toBeInTheDocument();
  });

  it("surfaces calibration dependency issues without hiding the latest video payload", async () => {
    renderPanel({
      messages: [
        {
          topic: "/mvp/camera/fixed/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "camera_frame",
            format: "png",
            data: new Uint8Array(2048),
          },
        },
      ],
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 0 }],
      ]),
    });

    expect(await screen.findByText("Fixed camera video summary")).toBeInTheDocument();
    expect(screen.getByText("Calibration dependency issue.")).toBeInTheDocument();
    expect(screen.getByText(/Topic \/mvp\/camera\/fixed\/camera_info has no messages\./)).toBeInTheDocument();
    expect(
      screen.getByText(/Fixed camera and depth vision surfaces stay blocked until calibration messages are healthy\./),
    ).toBeInTheDocument();
  });

  it("lists downstream MVP surfaces blocked by unhealthy calibration messages", async () => {
    renderPanel({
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
      messages: [
        {
          topic: "/mvp/camera/fixed/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "camera_frame",
            format: "png",
            data: new Uint8Array(2048),
          },
        },
      ],
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 0 }],
      ]),
    });

    expect(await screen.findByText("Blocked downstream surfaces")).toBeInTheDocument();
    expect(screen.getByText("Vision / Fixed Camera")).toBeInTheDocument();
    expect(screen.getByText("Vision / Depth")).toBeInTheDocument();
    expect(screen.getByText("Inspection / Fixed Camera Calibration")).toBeInTheDocument();
    expect(screen.queryByText("Inspection / Fixed Camera Video")).not.toBeInTheDocument();
    expect(screen.getAllByText("empty /mvp/camera/fixed/camera_info").length).toBeGreaterThan(0);
  });

  it("reads dedicated vision and inspection blocker channels for unhealthy calibration messages", async () => {
    renderPanel({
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
      messages: [
        {
          topic: "/mvp/camera/fixed/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "camera_frame",
            format: "png",
            data: new Uint8Array(2048),
          },
        },
      ],
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 0 }],
      ]),
    });

    expect(await screen.findByText("Blocked downstream surfaces")).toBeInTheDocument();
    expect(screen.getByText("Vision / Fixed Camera")).toBeInTheDocument();
    expect(screen.getByText("Vision / Depth")).toBeInTheDocument();
    expect(screen.getByText("Inspection / Fixed Camera Calibration")).toBeInTheDocument();
    expect(screen.queryByText("Inspection / Fixed Camera Video")).not.toBeInTheDocument();
    expect(screen.getAllByText("empty /mvp/camera/fixed/camera_info").length).toBeGreaterThan(0);
  });

  it("surfaces shared TF sync risks without hiding the latest video payload", async () => {
    renderPanel({
      sharedState: {
        criticalWarnings: [
          {
            label: "Unified TF tree",
            reason: "empty /tf breaks the shared human/object/robot alignment.",
            topics: ["/tf"],
          },
        ],
      },
      messages: [
        {
          topic: "/mvp/camera/fixed/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "camera_frame",
            format: "png",
            data: new Uint8Array(2048),
          },
        },
        {
          topic: "/mvp/camera/fixed/camera_info",
          schemaName: "foxglove.CameraCalibration",
          receiveTime: { sec: 12, nsec: 320000000 },
          sizeInBytes: 200,
          message: {
            timestamp: { sec: 12, nsec: 200000000 },
            width: 640,
            height: 480,
            frame_id: "camera_frame",
          },
        },
      ],
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
      ]),
    });

    expect(await screen.findByText("Fixed camera video summary")).toBeInTheDocument();
    expect(screen.getByText("MVP sync risks")).toBeInTheDocument();
    expect(screen.getByText("Unified TF tree")).toBeInTheDocument();
    expect(
      screen.getByText("empty /tf breaks the shared human/object/robot alignment."),
    ).toBeInTheDocument();
  });

  it("surfaces image-mode runtime warnings from shared 3D state", async () => {
    renderPanel({
      threeDeeSharedState: {
        visionRuntimeWarningsByTopic: {
          "/mvp/camera/fixed/compressed": [
            "Image topic's frame id (camera_video_frame) does not match camera info's frame id (camera_frame)",
          ],
          "/mvp/camera/fixed/camera_info": ["Missing camera info for topic"],
        },
      },
      messages: [
        {
          topic: "/mvp/camera/fixed/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "camera_video_frame",
            format: "png",
            data: new Uint8Array(2048),
          },
        },
        {
          topic: "/mvp/camera/fixed/camera_info",
          schemaName: "foxglove.CameraCalibration",
          receiveTime: { sec: 12, nsec: 320000000 },
          sizeInBytes: 200,
          message: {
            timestamp: { sec: 12, nsec: 200000000 },
            width: 640,
            height: 480,
            frame_id: "camera_frame",
          },
        },
      ],
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
      ]),
    });

    expect(await screen.findByText("Vision runtime warnings")).toBeInTheDocument();
    expect(screen.getByText("/mvp/camera/fixed/compressed")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Image topic's frame id (camera_video_frame) does not match camera info's frame id (camera_frame)",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("/mvp/camera/fixed/camera_info")).toBeInTheDocument();
    expect(screen.getByText("Missing camera info for topic")).toBeInTheDocument();
  });

  it("surfaces frame mismatches between video and calibration", async () => {
    renderPanel({
      messages: [
        {
          topic: "/mvp/camera/fixed/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "camera_video_frame",
            format: "png",
            data: new Uint8Array(2048),
          },
        },
        {
          topic: "/mvp/camera/fixed/camera_info",
          schemaName: "foxglove.CameraCalibration",
          receiveTime: { sec: 12, nsec: 320000000 },
          sizeInBytes: 200,
          message: {
            timestamp: { sec: 12, nsec: 200000000 },
            width: 640,
            height: 480,
            frame_id: "camera_frame",
            distortion_model: "rational_polynomial",
            K: [500, 0, 320, 0, 500, 240, 0, 0, 1],
            P: [500, 0, 320, 0, 0, 500, 240, 0, 0, 0, 1, 0],
            D: [0.1, 0.2, 0, 0],
            R: [1, 0, 0, 0, 1, 0, 0, 0, 1],
          },
        },
      ],
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 1 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 1 }],
      ]),
    });

    expect(await screen.findByText("Fixed camera video summary")).toBeInTheDocument();
    expect(screen.getByText("Calibration frame_id does not match fixed camera video.")).toBeInTheDocument();
    expect(
      screen.getByText("video frame_id=camera_video_frame, calibration frame_id=camera_frame"),
    ).toBeInTheDocument();
  });
});
