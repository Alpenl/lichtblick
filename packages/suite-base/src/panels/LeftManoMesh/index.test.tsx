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

import LeftManoMeshPanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/human/mano/left/mesh", schemaName: "foxglove.SceneUpdate" }],
  datatypes = new Map([
    [
      "foxglove.SceneUpdate",
      {
        definitions: [],
      },
    ],
  ]),
  topicStats,
  messages,
  sharedState,
}: {
  config?: React.ComponentProps<typeof LeftManoMeshPanel>["config"];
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
            <LeftManoMeshPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("LeftManoMeshPanel", () => {
  it("renders a latest-message summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/human/mano/left/mesh",
          schemaName: "foxglove.SceneUpdate",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            deletions: [],
            entities: [
              {
                timestamp: { sec: 12, nsec: 300000000 },
                frame_id: "left_wrist",
                id: "mano-left",
                models: [
                  {
                    url: "",
                    media_type: "model/stl",
                    data: new Uint8Array([1, 2, 3, 4]),
                  },
                ],
                triangles: [{ points: [{ x: 0, y: 0, z: 0 }] }],
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/human/mano/left/mesh", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Left MANO mesh summary")).toBeInTheDocument();
    expect(screen.getByText("Entity count")).toBeInTheDocument();
    expect(screen.getByText("1 entities")).toBeInTheDocument();
    expect(screen.getByText("Frame IDs")).toBeInTheDocument();
    expect(screen.getByText("left_wrist")).toBeInTheDocument();
    expect(screen.getByText("Entity IDs")).toBeInTheDocument();
    expect(screen.getAllByText("mano-left").length).toBeGreaterThan(0);
    expect(screen.getByText("Model primitives")).toBeInTheDocument();
    expect(screen.getByText("1 models")).toBeInTheDocument();
    expect(screen.getByText("Primitive mix")).toBeInTheDocument();
    expect(screen.getByText("models=1, triangles=1")).toBeInTheDocument();
    expect(screen.getByText("Model resource preview")).toBeInTheDocument();
    expect(screen.getByText("model/stl")).toBeInTheDocument();
    expect(screen.getAllByText("embedded 4 bytes").length).toBeGreaterThan(0);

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
      topicPath: "/human/mano/left/mesh",
      expectedSchemaName: "foxglove.SceneUpdate",
      lichtblickPanelTitle: "Left MANO Mesh Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed left MANO mesh topics", async () => {
    renderPanel({
      topics: [{ name: "/human/mano/left/mesh", schemaName: "foxglove.PoseInFrame" }],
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
        "Configured topic /human/mano/left/mesh uses schema foxglove.PoseInFrame, expected foxglove.SceneUpdate.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Human comparison and left MANO inspection stay blocked until this topic resolves to foxglove.SceneUpdate.",
    );
  });

  it("shows an empty-topic state with left-hand impact guidance when the left MANO mesh topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/human/mano/left/mesh", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /human/mano/left/mesh has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Human comparison and left MANO inspection stay blank until this topic publishes scene entities.",
    );
  });

  it("lists comparison and inspection blockers when the left MANO mesh topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/human/mano/left/mesh", { numMessages: 0 }]]),
      sharedState: {
        blockedSurfaces: [
          {
            label: "Comparison / Human",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/human/mano/left/mesh"],
          },
        ],
        blockedInspectionSurfaces: [
          {
            label: "Inspection / Left MANO Mesh",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/human/mano/left/mesh"],
          },
        ],
      },
    });

    expect(await screen.findByText("Blocked MVP surfaces")).toBeInTheDocument();
    expect(screen.getByText("Comparison / Human")).toBeInTheDocument();
    expect(screen.getByText("MVP inspection blockers")).toBeInTheDocument();
    expect(screen.getByText("Inspection / Left MANO Mesh")).toBeInTheDocument();
    expect(screen.getAllByText("empty /human/mano/left/mesh").length).toBeGreaterThan(0);
  });

  it("shows a waiting state while the left MANO mesh topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map(),
    });

    expect(await screen.findByText("Waiting for next left MANO mesh update…")).toBeInTheDocument();
  });

  it("surfaces warnings when mesh entities are incomplete", async () => {
    renderPanel({
      messages: [
        {
          topic: "/human/mano/left/mesh",
          schemaName: "foxglove.SceneUpdate",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            deletions: [],
            entities: [
              {
                frame_id: "",
                id: "",
                models: [{ url: "", media_type: "model/stl", data: new Uint8Array() }],
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/human/mano/left/mesh", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Scene entity metadata is incomplete.")).toBeInTheDocument();
    expect(screen.getByText("missing frame_id, id on 1 entities")).toBeInTheDocument();
    expect(screen.getByText("Mesh model has no embedded data or URL.")).toBeInTheDocument();
    expect(screen.getByText("1 model resources are empty")).toBeInTheDocument();
  });
});
