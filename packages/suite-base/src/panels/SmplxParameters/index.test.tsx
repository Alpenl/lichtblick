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

import SmplxParametersPanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" }],
  datatypes = new Map([
    [
      "genrobot.SmplxParameters",
      {
        definitions: [],
      },
    ],
  ]),
  topicStats,
  messages,
  sharedState,
}: {
  config?: React.ComponentProps<typeof SmplxParametersPanel>["config"];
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
            <SmplxParametersPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("SmplxParametersPanel", () => {
  it("renders a latest-message summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/human/smplx/parameters",
          schemaName: "genrobot.SmplxParameters",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            transl: [0.1, 0.2, 0.3],
            global_orient: [0.01, 0.02, 0.03],
            body_pose: [0, 1, 2, 3, 4, 5],
            betas: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
            expression: [0.5, 0.6],
            model_type: "smplx",
          },
        },
      ],
      topicStats: new Map([["/human/smplx/parameters", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("SMPL-X parameter summary")).toBeInTheDocument();
    expect(screen.getAllByText("Translation").length).toBeGreaterThan(0);
    expect(screen.getAllByText("0.100, 0.200, 0.300").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Shape betas").length).toBeGreaterThan(0);
    expect(screen.getByText("10 values")).toBeInTheDocument();
    expect(screen.getAllByText("Expression").length).toBeGreaterThan(0);
    expect(screen.getByText("2 values")).toBeInTheDocument();
    expect(screen.getByText("model_type")).toBeInTheDocument();
    expect(screen.getByText("smplx")).toBeInTheDocument();
    expect(screen.getByText("Parameter block preview")).toBeInTheDocument();
    expect(screen.getByText("Block")).toBeInTheDocument();
    expect(screen.getByText("Count")).toBeInTheDocument();
    expect(screen.getByText("Values")).toBeInTheDocument();
    expect(screen.getAllByText("Translation").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Global orientation").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Body pose").length).toBeGreaterThan(0);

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
      topicPath: "/human/smplx/parameters",
      expectedSchemaName: "genrobot.SmplxParameters",
      lichtblickPanelTitle: "SMPL-X Parameters Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed SMPL-X topics", async () => {
    renderPanel({
      topics: [{ name: "/human/smplx/parameters", schemaName: "foxglove.SceneUpdate" }],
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
        "Configured topic /human/smplx/parameters uses schema foxglove.SceneUpdate, expected genrobot.SmplxParameters.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Pipeline B human parameter inspection stays blocked until this topic resolves to genrobot.SmplxParameters.",
    );
  });

  it("shows an empty-topic state with inspection impact guidance when the SMPL-X topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/human/smplx/parameters", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /human/smplx/parameters has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Pipeline B human parameter inspection stays blank until this topic publishes parameter vectors.",
    );
  });

  it("lists MVP inspection blockers when the SMPL-X topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/human/smplx/parameters", { numMessages: 0 }]]),
      sharedState: {
        blockedInspectionSurfaces: [
          {
            label: "Inspection / SMPL-X Parameters",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/human/smplx/parameters"],
          },
        ],
      },
    });

    expect(await screen.findByText("MVP inspection blockers")).toBeInTheDocument();
    expect(screen.getByText("Inspection / SMPL-X Parameters")).toBeInTheDocument();
    expect(screen.getByText("empty /human/smplx/parameters")).toBeInTheDocument();
  });

  it("shows a waiting state while the SMPL-X topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map(),
    });

    expect(await screen.findByText("Waiting for next SMPL-X parameter update…")).toBeInTheDocument();
  });

  it("surfaces a warning when key SMPL-X vectors use unexpected sizes", async () => {
    renderPanel({
      messages: [
        {
          topic: "/human/smplx/parameters",
          schemaName: "genrobot.SmplxParameters",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            transl: [0.1, 0.2],
            global_orient: [0.01, 0.02, 0.03, 0.04],
            left_hand_pose: [0, 1, 2, 3, 4, 5],
            right_hand_pose: [0, 1, 2],
          },
        },
      ],
      topicStats: new Map([["/human/smplx/parameters", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("SMPL-X vectors use unexpected sizes.")).toBeInTheDocument();
    expect(
      screen.getByText("transl=2, global_orient=4, left_hand_pose=6, right_hand_pose=3"),
    ).toBeInTheDocument();
  });
});
