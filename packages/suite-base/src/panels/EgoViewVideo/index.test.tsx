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

import EgoViewVideoPanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" }],
  datatypes = new Map([
    [
      "foxglove.CompressedImage",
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
  config?: React.ComponentProps<typeof EgoViewVideoPanel>["config"];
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
            <EgoViewVideoPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("EgoViewVideoPanel", () => {
  it("renders a latest-video summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/mvp/camera/egoview/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "egoview_camera_frame",
            format: "png",
            data: new Uint8Array(1024),
          },
        },
      ],
      topicStats: new Map([["/mvp/camera/egoview/compressed", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("EgoView video summary")).toBeInTheDocument();
    expect(screen.getByText("Frame")).toBeInTheDocument();
    expect(screen.getByText("egoview_camera_frame")).toBeInTheDocument();
    expect(screen.getByText("Format")).toBeInTheDocument();
    expect(screen.getByText("png")).toBeInTheDocument();
    expect(screen.getByText("Payload")).toBeInTheDocument();
    expect(screen.getByText("1024 bytes")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Open raw video payload" }));

    expect(openSiblingPanel).toHaveBeenCalledTimes(1);
    const params = openSiblingPanel.mock.calls[0]![0] as {
      panelType: string;
      updateIfExists: boolean;
      siblingConfigCreator: (config: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(params.panelType).toBe("RawMessages");
    expect(params.updateIfExists).toBe(true);
    expect(params.siblingConfigCreator({})).toMatchObject({
      topicPath: "/mvp/camera/egoview/compressed",
      expectedSchemaName: "foxglove.CompressedImage",
      lichtblickPanelTitle: "EgoView Video Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed EgoView topics", async () => {
    renderPanel({
      topics: [{ name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.SceneUpdate" }],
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
        "Configured topic /mvp/camera/egoview/compressed uses schema foxglove.SceneUpdate, expected foxglove.CompressedImage.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "EgoView inspection and the default vision demo stay blocked until this topic resolves to foxglove.CompressedImage.",
    );
  });

  it("shows an empty-topic state instead of waiting when EgoView is configured but has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/mvp/camera/egoview/compressed", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /mvp/camera/egoview/compressed has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "EgoView inspection stays blank, and the default vision demo loses the egocentric stream until this topic publishes image messages.",
    );
  });

  it("lists blocked MVP surfaces when the EgoView topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/mvp/camera/egoview/compressed", { numMessages: 0 }]]),
      sharedState: {
        blockedSurfaces: [
          {
            label: "Vision / EgoView",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/egoview/compressed"],
          },
          {
            label: "Inspection / EgoView Video",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/egoview/compressed"],
          },
        ],
      },
    });

    expect(await screen.findByText("Blocked downstream surfaces")).toBeInTheDocument();
    expect(screen.getByText("Vision / EgoView")).toBeInTheDocument();
    expect(screen.getByText("Inspection / EgoView Video")).toBeInTheDocument();
    expect(
      screen.getAllByText("empty /mvp/camera/egoview/compressed").length,
    ).toBeGreaterThan(0);
  });

  it("reads dedicated vision and inspection blocker channels when the EgoView topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/mvp/camera/egoview/compressed", { numMessages: 0 }]]),
      sharedState: {
        blockedVisionSurfaces: [
          {
            label: "Vision / EgoView",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/egoview/compressed"],
          },
        ],
        blockedInspectionSurfaces: [
          {
            label: "Inspection / EgoView Video",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/mvp/camera/egoview/compressed"],
          },
        ],
      },
    });

    expect(await screen.findByText("Blocked downstream surfaces")).toBeInTheDocument();
    expect(screen.getByText("Vision / EgoView")).toBeInTheDocument();
    expect(screen.getByText("Inspection / EgoView Video")).toBeInTheDocument();
    expect(screen.getAllByText("empty /mvp/camera/egoview/compressed").length).toBeGreaterThan(0);
  });

  it("shows a waiting state while the EgoView topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map([["/mvp/camera/egoview/compressed", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Waiting for next EgoView video…")).toBeInTheDocument();
  });

  it("surfaces shared TF sync risks without hiding the latest EgoView payload", async () => {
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
          topic: "/mvp/camera/egoview/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "egoview_camera_frame",
            format: "png",
            data: new Uint8Array(1024),
          },
        },
      ],
      topicStats: new Map([["/mvp/camera/egoview/compressed", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("EgoView video summary")).toBeInTheDocument();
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
          "/mvp/camera/egoview/compressed": [
            "Image topic's frame id (egoview_camera_frame) does not match camera info's frame id (base_link)",
          ],
        },
      },
      messages: [
        {
          topic: "/mvp/camera/egoview/compressed",
          schemaName: "foxglove.CompressedImage",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "egoview_camera_frame",
            format: "png",
            data: new Uint8Array(1024),
          },
        },
      ],
      topicStats: new Map([["/mvp/camera/egoview/compressed", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Vision runtime warnings")).toBeInTheDocument();
    expect(screen.getByText("/mvp/camera/egoview/compressed")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Image topic's frame id (egoview_camera_frame) does not match camera info's frame id (base_link)",
      ),
    ).toBeInTheDocument();
  });
});
