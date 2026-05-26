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

import RobotJointStatesPanel, { defaultConfig } from "./index";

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
  topics = [{ name: "/robot/dexhand/joint_states", schemaName: "genrobot.RobotJointState" }],
  datatypes = new Map([
    [
      "genrobot.RobotJointState",
      {
        definitions: [],
      },
    ],
  ]),
  topicStats,
  messages,
  sharedState,
}: {
  config?: React.ComponentProps<typeof RobotJointStatesPanel>["config"];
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
            <RobotJointStatesPanel config={config} saveConfig={saveConfig} />
          </MockMessagePipelineProvider>
        </MockCurrentLayoutProvider>
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { openSiblingPanel, saveConfig };
}

describe("RobotJointStatesPanel", () => {
  it("renders a latest-message summary and can open raw payload debugging", async () => {
    const openSiblingPanel = jest.fn();
    const user = userEvent.setup();

    renderPanel({
      openSiblingPanel,
      messages: [
        {
          topic: "/robot/dexhand/joint_states",
          schemaName: "genrobot.RobotJointState",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            joint_names: ["thumb_abd", "thumb_mcp", "index_mcp", "index_pip"],
            positions: [0.1, 0.2, -0.1, 0.4],
            velocities: [1.5, 1.2, 0.8, 0.4],
            efforts: [0.01, 0.02, 0.03, 0.04],
            mode: "tracking",
          },
        },
      ],
      topicStats: new Map([["/robot/dexhand/joint_states", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Robot joint state summary")).toBeInTheDocument();
    expect(screen.getByText("Joint count")).toBeInTheDocument();
    expect(screen.getByText("4 joints")).toBeInTheDocument();
    expect(screen.getByText("thumb_abd, thumb_mcp, index_mcp")).toBeInTheDocument();
    expect(screen.getByText("Positions")).toBeInTheDocument();
    expect(screen.getByText("0.100, 0.200, -0.100")).toBeInTheDocument();
    expect(screen.getAllByText("4 values").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText("mode")).toBeInTheDocument();
    expect(screen.getByText("tracking")).toBeInTheDocument();
    expect(screen.getByText("Joint preview")).toBeInTheDocument();
    expect(screen.getByText("Position")).toBeInTheDocument();
    expect(screen.getByText("Velocity")).toBeInTheDocument();
    expect(screen.getByText("Effort")).toBeInTheDocument();
    expect(screen.getByText("thumb_abd")).toBeInTheDocument();
    expect(screen.getByText("thumb_mcp")).toBeInTheDocument();
    expect(screen.getAllByText("0.100").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1.500").length).toBeGreaterThan(0);
    expect(screen.getAllByText("0.010").length).toBeGreaterThan(0);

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
      topicPath: "/robot/dexhand/joint_states",
      expectedSchemaName: "genrobot.RobotJointState",
      lichtblickPanelTitle: "Robot Joint States Raw Messages",
    });
  });

  it("shows a schema-mismatch empty state for incorrectly typed robot joint state topics", async () => {
    renderPanel({
      topics: [{ name: "/robot/dexhand/joint_states", schemaName: "foxglove.SceneUpdate" }],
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
        "Configured topic /robot/dexhand/joint_states uses schema foxglove.SceneUpdate, expected genrobot.RobotJointState.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Pipeline C robot joint inspection stays blocked until this topic resolves to genrobot.RobotJointState.",
    );
  });

  it("shows an empty-topic state with inspection impact guidance when the robot joint topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/robot/dexhand/joint_states", { numMessages: 0 }]]),
    });

    const emptyState = await screen.findByText((content) =>
      content.includes("Topic /robot/dexhand/joint_states has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Pipeline C robot joint inspection stays blank until this topic publishes joint arrays.",
    );
  });

  it("lists MVP inspection blockers when the robot joint topic has no messages", async () => {
    renderPanel({
      topicStats: new Map([["/robot/dexhand/joint_states", { numMessages: 0 }]]),
      sharedState: {
        blockedInspectionSurfaces: [
          {
            label: "Inspection / Robot Joint States",
            missingTopics: [],
            invalidTopics: [],
            emptyTopics: ["/robot/dexhand/joint_states"],
          },
        ],
      },
    });

    expect(await screen.findByText("MVP inspection blockers")).toBeInTheDocument();
    expect(screen.getByText("Inspection / Robot Joint States")).toBeInTheDocument();
    expect(screen.getByText("empty /robot/dexhand/joint_states")).toBeInTheDocument();
  });

  it("shows a waiting state while the robot joint state topic is healthy but no message has arrived", async () => {
    renderPanel({
      topicStats: new Map(),
    });

    expect(
      await screen.findByText("Waiting for next robot joint state update…"),
    ).toBeInTheDocument();
  });

  it("surfaces a warning when joint arrays are misaligned", async () => {
    renderPanel({
      messages: [
        {
          topic: "/robot/dexhand/joint_states",
          schemaName: "genrobot.RobotJointState",
          receiveTime: { sec: 12, nsec: 345000000 },
          sizeInBytes: 128,
          message: {
            joint_names: ["thumb_abd", "thumb_mcp"],
            positions: [0.1],
            velocities: [1.5, 1.2],
          },
        },
      ],
      topicStats: new Map([["/robot/dexhand/joint_states", { numMessages: 1 }]]),
    });

    expect(await screen.findByText("Joint arrays are misaligned.")).toBeInTheDocument();
    expect(
      screen.getByText("joint_names=2, positions=1, velocities=2"),
    ).toBeInTheDocument();
  });
});
