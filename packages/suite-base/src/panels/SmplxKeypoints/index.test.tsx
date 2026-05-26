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

import SmplxKeypointsPanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/human/smplx/keypoints", schemaName: "foxglove.PosesInFrame" }],
  datatypes = new Map([
    [
      "foxglove.PosesInFrame",
      {
        definitions: [],
      },
    ],
  ]),
  topicStats,
  messages,
  sharedState,
}: {
  config?: React.ComponentProps<typeof SmplxKeypointsPanel>["config"];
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
            <SmplxKeypointsPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("SmplxKeypointsPanel", () => {
  it("renders a latest-message summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/human/smplx/keypoints",
          schemaName: "foxglove.PosesInFrame",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "base_link",
            poses: [
              {
                position: { x: 0, y: 1, z: 2 },
                orientation: { x: 0, y: 0, z: 0, w: 1 },
              },
              {
                position: { x: 1, y: 2, z: 3 },
                orientation: { x: 0, y: 0, z: 0.70710678, w: 0.70710678 },
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/human/smplx/keypoints", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("SMPL-X keypoints summary")).toBeInTheDocument();
    expect(screen.getByText("Frame")).toBeInTheDocument();
    expect(screen.getByText("base_link")).toBeInTheDocument();
    expect(screen.getByText("Pose count")).toBeInTheDocument();
    expect(screen.getByText("2 poses")).toBeInTheDocument();
    expect(screen.getByText("Position bounds")).toBeInTheDocument();
    expect(screen.getByText("x=0.000..1.000, y=1.000..2.000, z=2.000..3.000")).toBeInTheDocument();
    expect(screen.getByText("Pose preview")).toBeInTheDocument();
    expect(screen.getByText("0.000, 1.000, 2.000")).toBeInTheDocument();
    expect(screen.getByText("1.000, 2.000, 3.000")).toBeInTheDocument();
    expect(screen.getAllByText("1.000").length).toBeGreaterThan(0);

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
      topicPath: "/human/smplx/keypoints",
      expectedSchemaName: "foxglove.PosesInFrame",
      lichtblickPanelTitle: "SMPL-X Keypoints Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed keypoint topics", async () => {
    renderPanel({
      topics: [{ name: "/human/smplx/keypoints", schemaName: "foxglove.PoseInFrame" }],
      datatypes: new Map([
        [
          "foxglove.PoseInFrame",
          {
            definitions: [],
          },
        ],
      ]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes(
        "Configured topic /human/smplx/keypoints uses schema foxglove.PoseInFrame, expected foxglove.PosesInFrame.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Human comparison and SMPL-X keypoint inspection stay blocked until this topic resolves to foxglove.PosesInFrame.",
    );
  });

  it("shows an empty-topic state with overlay impact guidance when the keypoint topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/human/smplx/keypoints", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /human/smplx/keypoints has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Human comparison and SMPL-X keypoint inspection stay blank until this topic publishes pose arrays.",
    );
  });

  it("lists blocked MVP surfaces when the keypoint topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/human/smplx/keypoints", { numMessages: 0 }]]),
      sharedState: {
        blockedSurfaces: [
          {
            label: "Comparison / Human",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/human/smplx/keypoints"],
          },
        ],
      },
    });

    expect(await screen.findByText("Blocked MVP surfaces")).toBeInTheDocument();
    expect(screen.getByText("Comparison / Human")).toBeInTheDocument();
    expect(screen.getByText("empty /human/smplx/keypoints")).toBeInTheDocument();
  });

  it("lists MVP inspection blockers when the keypoint topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/human/smplx/keypoints", { numMessages: 0 }]]),
      sharedState: {
        blockedInspectionSurfaces: [
          {
            label: "Inspection / SMPL-X Keypoints",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/human/smplx/keypoints"],
          },
        ],
      },
    });

    expect(await screen.findByText("MVP inspection blockers")).toBeInTheDocument();
    expect(screen.getByText("Inspection / SMPL-X Keypoints")).toBeInTheDocument();
    expect(screen.getByText("empty /human/smplx/keypoints")).toBeInTheDocument();
  });

  it("shows a waiting state while the keypoint topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map(),
    });

    expect(await screen.findByText("Waiting for next SMPL-X keypoints update…")).toBeInTheDocument();
  });

  it("surfaces warnings when keypoint poses are incomplete or invalid", async () => {
    renderPanel({
      messages: [
        {
          topic: "/human/smplx/keypoints",
          schemaName: "foxglove.PosesInFrame",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "",
            poses: [
              {
                position: { x: 0, y: 1 },
                orientation: { x: 0, y: 0, z: 0, w: 0.5 },
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/human/smplx/keypoints", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Keypoint payload is incomplete.")).toBeInTheDocument();
    expect(screen.getByText("missing frame_id, poses[0].position.z")).toBeInTheDocument();
    expect(screen.getByText("Keypoint orientations are not normalized.")).toBeInTheDocument();
    expect(screen.getByText("poses[0] norm=0.500")).toBeInTheDocument();
  });

  it("surfaces MVP sync risks from shared coverage state while showing the latest keypoint payload", async () => {
    renderPanel({
      messages: [
        {
          topic: "/human/smplx/keypoints",
          schemaName: "foxglove.PosesInFrame",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            timestamp: { sec: 12, nsec: 300000000 },
            frame_id: "base_link",
            poses: [
              {
                position: { x: 0, y: 1, z: 2 },
                orientation: { x: 0, y: 0, z: 0, w: 1 },
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/human/smplx/keypoints", { numMessages: 1 }]]),
      sharedState: {
        criticalWarnings: [
          {
            label: "Critical sync risk / TF",
            reason: "Missing base_link transform near the recommended demo window.",
            topics: ["/tf"],
          },
        ],
      },
    });

    expect(await screen.findByText("SMPL-X keypoints summary")).toBeInTheDocument();
    expect(screen.getByText("MVP sync risks")).toBeInTheDocument();
    expect(screen.getByText("Critical sync risk / TF")).toBeInTheDocument();
    expect(
      screen.getByText("Missing base_link transform near the recommended demo window."),
    ).toBeInTheDocument();
  });
});
