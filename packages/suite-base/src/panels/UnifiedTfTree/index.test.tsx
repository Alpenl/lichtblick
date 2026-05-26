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

import UnifiedTfTreePanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/tf", schemaName: "foxglove.FrameTransform" }],
  datatypes = new Map([
    [
      "foxglove.FrameTransform",
      {
        definitions: [],
      },
    ],
  ]),
  topicStats,
  messages,
  sharedState,
}: {
  config?: React.ComponentProps<typeof UnifiedTfTreePanel>["config"];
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
            <UnifiedTfTreePanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("UnifiedTfTreePanel", () => {
  it("renders a latest-transform summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/tf",
          schemaName: "foxglove.FrameTransform",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            parent_frame_id: "map",
            child_frame_id: "base_link",
            translation: { x: 1.25, y: -0.5, z: 0 },
            rotation: { x: 0, y: 0, z: 0.70710678, w: 0.70710678 },
          },
        },
      ],
      topicStats: new Map([["/tf", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Unified TF tree summary")).toBeInTheDocument();
    expect(screen.getByText("Parent frame")).toBeInTheDocument();
    expect(screen.getByText("map")).toBeInTheDocument();
    expect(screen.getByText("Child frame")).toBeInTheDocument();
    expect(screen.getByText("base_link")).toBeInTheDocument();
    expect(screen.getByText("Timestamp")).toBeInTheDocument();
    expect(screen.getByText("12.300000000")).toBeInTheDocument();
    expect(screen.getByText("Comparison display frame")).toBeInTheDocument();
    expect(screen.getByText("base_link observed")).toBeInTheDocument();
    expect(screen.getByText("Observed frames")).toBeInTheDocument();
    expect(screen.getByText("2 frames in recent TF stream")).toBeInTheDocument();
    expect(screen.getByText("Translation")).toBeInTheDocument();
    expect(screen.getByText("x=1.250, y=-0.500, z=0.000")).toBeInTheDocument();
    expect(screen.getByText("Rotation")).toBeInTheDocument();
    expect(screen.getByText("x=0.000, y=0.000, z=0.707, w=0.707")).toBeInTheDocument();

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
      topicPath: "/tf",
      expectedSchemaName: "foxglove.FrameTransform",
      lichtblickPanelTitle: "Unified TF Tree Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed TF topics", async () => {
    renderPanel({
      topics: [{ name: "/tf", schemaName: "foxglove.SceneUpdate" }],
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
        "Configured topic /tf uses schema foxglove.SceneUpdate, expected foxglove.FrameTransform.",
      ),
    );

    expect(emptyState).toHaveTextContent(
      "Unified TF inspection and comparison frame tracking stay blocked until this topic resolves to foxglove.FrameTransform.",
    );
  });

  it("shows an empty-topic state with TF impact guidance instead of waiting when TF is configured but has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/tf", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /tf has no messages."),
    );

    expect(emptyState).toHaveTextContent(
      "Unified TF inspection stays blank, and comparison frame tracking cannot confirm base_link alignment until TF messages arrive.",
    );
  });

  it("lists downstream MVP surfaces blocked by missing TF messages", async () => {
    renderPanel({
      topicStats: new Map([["/tf", { numMessages: 0 }]]),
      sharedState: {
        blockedSurfaces: [
          {
            label: "Comparison / Human",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/tf"],
          },
          {
            label: "Comparison / Object",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/tf"],
          },
          {
            label: "Comparison / Robot",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/tf"],
          },
        ],
        blockedInspectionSurfaces: [
          {
            label: "Inspection / Unified TF Tree",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/tf"],
          },
        ],
      },
    });

    expect(
      await screen.findByText("Blocked downstream surfaces"),
    ).toBeInTheDocument();
    expect(screen.getByText("Comparison / Human")).toBeInTheDocument();
    expect(screen.getByText("Comparison / Object")).toBeInTheDocument();
    expect(screen.getByText("Comparison / Robot")).toBeInTheDocument();
    expect(screen.queryByText("Inspection / Unified TF Tree")).not.toBeInTheDocument();
    expect(screen.getAllByText("empty /tf").length).toBeGreaterThan(0);
  });

  it("shows a waiting state while the TF topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map([["/tf", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Waiting for next TF transform…")).toBeInTheDocument();
  });

  it("surfaces warnings when transform payloads are incomplete or invalid", async () => {
    renderPanel({
      messages: [
        {
          topic: "/tf",
          schemaName: "foxglove.FrameTransform",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            parent_frame_id: "",
            child_frame_id: "",
            translation: { x: 1, y: Number.NaN, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
          },
        },
      ],
      topicStats: new Map([["/tf", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Transform payload is incomplete.")).toBeInTheDocument();
    expect(screen.getByText("missing parent_frame_id, child_frame_id")).toBeInTheDocument();
    expect(screen.getByText("Transform components are invalid.")).toBeInTheDocument();
    expect(
      screen.getByText("expected finite numbers for translation.y, rotation.w"),
    ).toBeInTheDocument();
  });

  it("surfaces comparison display-frame warnings when base_link is absent from the recent TF stream", async () => {
    renderPanel({
      messages: [
        {
          topic: "/tf",
          schemaName: "foxglove.FrameTransform",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            parent_frame_id: "world",
            child_frame_id: "camera_frame",
            translation: { x: 1.25, y: -0.5, z: 0 },
            rotation: { x: 0, y: 0, z: 0.70710678, w: 0.70710678 },
          },
        },
        {
          topic: "/tf",
          schemaName: "foxglove.FrameTransform",
          receiveTime: { sec: 12, nsec: 200000000 },
          sizeInBytes: 128,
          message: {
            timestamp: { sec: 12, nsec: 100000000 },
            parent_frame_id: "map",
            child_frame_id: "object_frame",
            translation: { x: 0.25, y: 0.5, z: 0.75 },
            rotation: { x: 0, y: 0, z: 0, w: 1 },
          },
        },
      ],
      topicStats: new Map([["/tf", { numMessages: 2 }]]),
    });

    expect(await screen.findByText("Unified TF tree summary")).toBeInTheDocument();
    expect(screen.getByText("Comparison display frame")).toBeInTheDocument();
    expect(screen.getByText("base_link not observed")).toBeInTheDocument();
    expect(screen.getByText("Observed frames")).toBeInTheDocument();
    expect(screen.getByText("4 frames in recent TF stream")).toBeInTheDocument();
    expect(screen.getByText("Comparison display frame is unavailable.")).toBeInTheDocument();
    expect(
      screen.getByText("base_link was not observed in the most recent TF messages"),
    ).toBeInTheDocument();
  });
});
