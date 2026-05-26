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

import ObjectMeshPanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/object/main/mesh", schemaName: "foxglove.SceneUpdate" }],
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
  threeDeeSharedState,
}: {
  config?: React.ComponentProps<typeof ObjectMeshPanel>["config"];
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
            <ObjectMeshPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("ObjectMeshPanel", () => {
  it("renders a latest-message summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/object/main/mesh",
          schemaName: "foxglove.SceneUpdate",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            deletions: [{ type: 0, id: "stale-entity", timestamp: { sec: 11, nsec: 0 } }],
            entities: [
              {
                timestamp: { sec: 12, nsec: 300000000 },
                frame_id: "world",
                id: "object-mesh",
                models: [
                  {
                    url: "package://robot/object.glb",
                    media_type: "model/gltf-binary",
                    data: new Uint8Array(),
                  },
                ],
                cubes: [{ size: { x: 1, y: 2, z: 3 } }],
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/object/main/mesh", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Object mesh summary")).toBeInTheDocument();
    expect(screen.getByText("Entity count")).toBeInTheDocument();
    expect(screen.getByText("1 entities")).toBeInTheDocument();
    expect(screen.getByText("Deletion count")).toBeInTheDocument();
    expect(screen.getByText("1 deletions")).toBeInTheDocument();
    expect(screen.getByText("Frame IDs")).toBeInTheDocument();
    expect(screen.getByText("world")).toBeInTheDocument();
    expect(screen.getByText("Entity IDs")).toBeInTheDocument();
    expect(screen.getAllByText("object-mesh").length).toBeGreaterThan(0);
    expect(screen.getByText("Model primitives")).toBeInTheDocument();
    expect(screen.getByText("1 models")).toBeInTheDocument();
    expect(screen.getByText("Primitive mix")).toBeInTheDocument();
    expect(screen.getByText("models=1, cubes=1")).toBeInTheDocument();
    expect(screen.getByText("Model resource preview")).toBeInTheDocument();
    expect(screen.getByText("model/gltf-binary")).toBeInTheDocument();
    expect(screen.getAllByText("package://robot/object.glb").length).toBeGreaterThan(0);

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
      topicPath: "/object/main/mesh",
      expectedSchemaName: "foxglove.SceneUpdate",
      lichtblickPanelTitle: "Object Mesh Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed object mesh topics", async () => {
    renderPanel({
      topics: [{ name: "/object/main/mesh", schemaName: "foxglove.PoseInFrame" }],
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
        "Configured topic /object/main/mesh uses schema foxglove.PoseInFrame, expected foxglove.SceneUpdate.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Object comparison and object mesh inspection stay blocked until this topic resolves to foxglove.SceneUpdate.",
    );
  });

  it("shows an empty-topic state with object-surface impact guidance when the object mesh topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/object/main/mesh", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /object/main/mesh has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Object comparison and object mesh inspection stay blank until this topic publishes scene entities.",
    );
  });

  it("lists comparison and inspection blockers when the object mesh topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/object/main/mesh", { numMessages: 0 }]]),
      sharedState: {
        blockedSurfaces: [
          {
            label: "Comparison / Object",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/object/main/mesh"],
          },
        ],
        blockedInspectionSurfaces: [
          {
            label: "Inspection / Object Mesh",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/object/main/mesh"],
          },
        ],
      },
    });

    expect(await screen.findByText("Blocked MVP surfaces")).toBeInTheDocument();
    expect(screen.getByText("Comparison / Object")).toBeInTheDocument();
    expect(screen.getByText("MVP inspection blockers")).toBeInTheDocument();
    expect(screen.getByText("Inspection / Object Mesh")).toBeInTheDocument();
    expect(screen.getAllByText("empty /object/main/mesh").length).toBeGreaterThan(0);
  });

  it("shows a waiting state while the object mesh topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map(),
    });

    expect(await screen.findByText("Waiting for next object mesh update…")).toBeInTheDocument();
  });

  it("surfaces 3D runtime warnings when the comparison mesh stays invisible", async () => {
    renderPanel({
      messages: [
        {
          topic: "/object/main/mesh",
          schemaName: "foxglove.SceneUpdate",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            deletions: [],
            entities: [
              {
                frame_id: "world",
                id: "object-mesh",
                models: [
                  {
                    url: "package://robot/object.glb",
                    media_type: "model/gltf-binary",
                    data: new Uint8Array(),
                  },
                ],
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/object/main/mesh", { numMessages: 1 }]]),
      threeDeeSharedState: {
        comparisonSceneRuntimeWarningsByTopic: {
          "/object/main/mesh": ['Error loading model from "package://robot/object.glb": 404 Not Found'],
        },
      },
    });

    expect(await screen.findByText("Object mesh summary")).toBeInTheDocument();
    expect(screen.getByText("3D runtime warnings")).toBeInTheDocument();
    expect(
      screen.getByText('Error loading model from "package://robot/object.glb": 404 Not Found'),
    ).toBeInTheDocument();
  });

  it("surfaces warnings when mesh entities are incomplete", async () => {
    renderPanel({
      messages: [
        {
          topic: "/object/main/mesh",
          schemaName: "foxglove.SceneUpdate",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            deletions: [],
            entities: [
              {
                frame_id: "",
                id: "",
                models: [{ url: "", media_type: "model/gltf-binary", data: new Uint8Array() }],
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/object/main/mesh", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Scene entity metadata is incomplete.")).toBeInTheDocument();
    expect(screen.getByText("missing frame_id, id on 1 entities")).toBeInTheDocument();
    expect(screen.getByText("Mesh model has no embedded data or URL.")).toBeInTheDocument();
    expect(screen.getByText("1 model resources are empty")).toBeInTheDocument();
  });

  it("surfaces shared TF sync risks without hiding the latest object mesh payload", async () => {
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
          topic: "/object/main/mesh",
          schemaName: "foxglove.SceneUpdate",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 256,
          message: {
            deletions: [],
            entities: [
              {
                timestamp: { sec: 12, nsec: 300000000 },
                frame_id: "world",
                id: "object-mesh",
                models: [
                  {
                    url: "package://robot/object.glb",
                    media_type: "model/gltf-binary",
                    data: new Uint8Array(),
                  },
                ],
              },
            ],
          },
        },
      ],
      topicStats: new Map([["/object/main/mesh", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Object mesh summary")).toBeInTheDocument();
    expect(screen.getByText("MVP sync risks")).toBeInTheDocument();
    expect(screen.getByText("Unified TF tree")).toBeInTheDocument();
    expect(
      screen.getByText("empty /tf breaks the shared human/object/robot alignment."),
    ).toBeInTheDocument();
  });
});
