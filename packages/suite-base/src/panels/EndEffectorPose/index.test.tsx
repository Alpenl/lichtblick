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

import EndEffectorPosePanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/robot/eef/pose", schemaName: "foxglove.PoseInFrame" }],
  datatypes = new Map([
    [
      "foxglove.PoseInFrame",
      {
        definitions: [],
      },
    ],
  ]),
  topicStats,
  messages,
  sharedState,
}: {
  config?: React.ComponentProps<typeof EndEffectorPosePanel>["config"];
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
            <EndEffectorPosePanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("EndEffectorPosePanel", () => {
  it("renders a latest-message summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/robot/eef/pose",
          schemaName: "foxglove.PoseInFrame",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "base_link",
            pose: {
              position: { x: 0.1, y: -0.2, z: 0.35 },
              orientation: { x: 0, y: 0, z: 0.7071068, w: 0.7071068 },
            },
          },
        },
      ],
      topicStats: new Map([["/robot/eef/pose", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("End-effector pose summary")).toBeInTheDocument();
    expect(screen.getByText("Frame")).toBeInTheDocument();
    expect(screen.getByText("base_link")).toBeInTheDocument();
    expect(screen.getByText("Position")).toBeInTheDocument();
    expect(screen.getByText("0.100, -0.200, 0.350")).toBeInTheDocument();
    expect(screen.getByText("Orientation")).toBeInTheDocument();
    expect(screen.getByText("0.000, 0.000, 0.707, 0.707")).toBeInTheDocument();
    expect(screen.getByText("Quaternion norm")).toBeInTheDocument();
    expect(screen.getByText("1.000")).toBeInTheDocument();
    expect(screen.getByText("Pose timestamp")).toBeInTheDocument();
    expect(screen.getByText("12.300000000")).toBeInTheDocument();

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
      topicPath: "/robot/eef/pose",
      expectedSchemaName: "foxglove.PoseInFrame",
      lichtblickPanelTitle: "End-Effector Pose Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed end-effector pose topics", async () => {
    renderPanel({
      topics: [{ name: "/robot/eef/pose", schemaName: "foxglove.SceneUpdate" }],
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
        "Configured topic /robot/eef/pose uses schema foxglove.SceneUpdate, expected foxglove.PoseInFrame.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Robot comparison and end-effector inspection stay blocked until this topic resolves to foxglove.PoseInFrame.",
    );
  });

  it("shows an empty-topic state with pose impact guidance when the end-effector topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/robot/eef/pose", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /robot/eef/pose has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Robot comparison and end-effector inspection stay blank until this topic publishes pose messages.",
    );
  });

  it("lists MVP inspection blockers when the end-effector topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/robot/eef/pose", { numMessages: 0 }]]),
      sharedState: {
        blockedInspectionSurfaces: [
          {
            label: "Inspection / End-Effector Pose",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/robot/eef/pose"],
          },
        ],
      },
    });

    expect(await screen.findByText("MVP inspection blockers")).toBeInTheDocument();
    expect(screen.getByText("Inspection / End-Effector Pose")).toBeInTheDocument();
    expect(screen.getByText("empty /robot/eef/pose")).toBeInTheDocument();
  });

  it("lists comparison and inspection blockers when the end-effector topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/robot/eef/pose", { numMessages: 0 }]]),
      sharedState: {
        blockedSurfaces: [
          {
            label: "Comparison / Robot",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/robot/eef/pose"],
          },
        ],
        blockedInspectionSurfaces: [
          {
            label: "Inspection / End-Effector Pose",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/robot/eef/pose"],
          },
        ],
      },
    });

    expect(await screen.findByText("Blocked MVP surfaces")).toBeInTheDocument();
    expect(screen.getByText("Comparison / Robot")).toBeInTheDocument();
    expect(screen.getByText("MVP inspection blockers")).toBeInTheDocument();
    expect(screen.getByText("Inspection / End-Effector Pose")).toBeInTheDocument();
    expect(screen.getAllByText("empty /robot/eef/pose").length).toBeGreaterThan(0);
  });

  it("shows a waiting state while the end-effector pose topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map(),
    });

    expect(await screen.findByText("Waiting for next end-effector pose message…")).toBeInTheDocument();
  });

  it("surfaces a warning when the pose payload is incomplete", async () => {
    renderPanel({
      messages: [
        {
          topic: "/robot/eef/pose",
          schemaName: "foxglove.PoseInFrame",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            frame_id: "",
            pose: {
              position: { x: 0.1, y: -0.2 },
              orientation: { x: 0, y: 0, z: 0.2, w: 0.2 },
            },
          },
        },
      ],
      topicStats: new Map([["/robot/eef/pose", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Pose payload is incomplete.")).toBeInTheDocument();
    expect(
      screen.getByText("missing frame_id, position.z"),
    ).toBeInTheDocument();
    expect(screen.getByText("Orientation quaternion is not normalized.")).toBeInTheDocument();
    expect(screen.getByText("norm=0.283")).toBeInTheDocument();
  });
});
