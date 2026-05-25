/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import MockPanelContextProvider from "@lichtblick/suite-base/components/MockPanelContextProvider";
import ThemeProvider from "@lichtblick/suite-base/theme/ThemeProvider";

import type {
  RawMessagesPanelConfig,
  UseSharedRawMessagesLogicResult,
} from "@lichtblick/suite-base/panels/RawMessagesCommon/types";
import RawMessages from "./index";

const mockUseSharedRawMessagesLogic = jest.fn();

jest.mock("@lichtblick/suite-base/components/Panel", () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
}));

jest.mock("@lichtblick/suite-base/components/PanelToolbar", () => ({
  __esModule: true,
  default: () => <div data-testid="panel-toolbar" />,
}));

jest.mock("@lichtblick/suite-base/PanelAPI", () => ({
  useDataSourceInfo: () => ({ datatypes: new Map() }),
}));

jest.mock("@lichtblick/suite-base/components/JsonTree/useGetItemStringWithTimezone", () => ({
  __esModule: true,
  default: () => () => "",
}));

jest.mock("@lichtblick/suite-base/panels/RawMessagesCommon/Toolbar", () => ({
  Toolbar: () => <div data-testid="raw-messages-toolbar" />,
}));

jest.mock("@lichtblick/suite-base/panels/RawMessagesCommon/useSharedRawMessagesLogic", () => ({
  useSharedRawMessagesLogic: jest.fn((args) => mockUseSharedRawMessagesLogic(args)),
}));

jest.mock("@lichtblick/suite-base/panels/RawMessagesCommon/useRawMessagesPanelSettings", () => ({
  useRawMessagesPanelSettings: jest.fn(),
}));

type RenderOptions = {
  configOverrides?: Partial<RawMessagesPanelConfig>;
  sharedLogicOverrides?: Partial<UseSharedRawMessagesLogicResult>;
};

function createMockSharedLogic(
  overrides: Partial<UseSharedRawMessagesLogicResult> = {},
): UseSharedRawMessagesLogicResult {
  return {
    topicRosPath: undefined,
    topic: overrides.topic,
    topicHealthIssue: overrides.topicHealthIssue,
    rootStructureItem: overrides.rootStructureItem,
    baseItem: overrides.baseItem,
    diffItem: overrides.diffItem,
    expansion: overrides.expansion ?? "none",
    setExpansion: jest.fn(),
    nodes: overrides.nodes ?? new Set<string>(),
    canExpandAll: overrides.canExpandAll ?? false,
    onTopicPathChange: jest.fn(),
    onDiffTopicPathChange: jest.fn(),
    onToggleDiff: jest.fn(),
    onToggleExpandAll: jest.fn(),
    onLabelClick: jest.fn(),
    ...overrides,
  };
}

function renderComponent(options: RenderOptions = {}) {
  const config: RawMessagesPanelConfig = {
    topicPath: "/test/topic",
    diffEnabled: false,
    diffMethod: "custom",
    diffTopicPath: "",
    showFullMessageForDiff: false,
    fontSize: undefined,
    ...options.configOverrides,
  };
  const saveConfig = jest.fn();

  mockUseSharedRawMessagesLogic.mockReturnValue(
    createMockSharedLogic(options.sharedLogicOverrides),
  );

  render(
    <ThemeProvider isDark>
      <MockPanelContextProvider>
        <RawMessages config={config} saveConfig={saveConfig} />
      </MockPanelContextProvider>
    </ThemeProvider>,
  );

  return { saveConfig };
}

describe("RawMessages", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows a missing-topic empty state instead of waiting forever", () => {
    renderComponent({
      configOverrides: {
        topicPath: "/human/smplx/parameters",
      },
      sharedLogicOverrides: {
        topicHealthIssue: {
          status: "missing",
          topicName: "/human/smplx/parameters",
          message: "Configured topic /human/smplx/parameters does not exist.",
        },
      },
    });

    const emptyState = screen.getByText((content) =>
      content.includes("Configured topic /human/smplx/parameters does not exist."),
    );
    expect(emptyState).toHaveTextContent(
      "Raw payload inspection stays blocked until this topic becomes available.",
    );
    expect(screen.queryByText("Waiting for next message…")).not.toBeInTheDocument();
  });

  it("shows an empty-topic empty state for configured inspection topics", () => {
    renderComponent({
      configOverrides: {
        topicPath: "/robot/dexhand/joint_states",
      },
      sharedLogicOverrides: {
        topicHealthIssue: {
          status: "empty",
          topicName: "/robot/dexhand/joint_states",
          message: "Topic /robot/dexhand/joint_states has no messages.",
        },
      },
    });

    const emptyState = screen.getByText((content) =>
      content.includes("Topic /robot/dexhand/joint_states has no messages."),
    );
    expect(emptyState).toHaveTextContent(
      "Raw payload inspection stays blank until this topic publishes messages.",
    );
    expect(screen.queryByText("Waiting for next message…")).not.toBeInTheDocument();
  });

  it("shows an unsupported-schema empty state for configured inspection topics", () => {
    renderComponent({
      configOverrides: {
        topicPath: "/human/smplx/parameters",
      },
      sharedLogicOverrides: {
        topicHealthIssue: {
          status: "unsupported",
          topicName: "/human/smplx/parameters",
          message:
            "Configured topic /human/smplx/parameters uses unsupported schema genrobot.SmplxParameters.",
        },
      },
    });

    const emptyState = screen.getByText((content) =>
      content.includes(
        "Configured topic /human/smplx/parameters uses unsupported schema genrobot.SmplxParameters.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Raw payload inspection stays blocked until this topic resolves to a supported schema.",
    );
    expect(screen.queryByText("Waiting for next message…")).not.toBeInTheDocument();
  });

  it("shows a schema-mismatch empty state for configured MVP inspection topics", () => {
    renderComponent({
      configOverrides: {
        topicPath: "/human/smplx/parameters",
        expectedSchemaName: "genrobot.SmplxParameters",
      },
      sharedLogicOverrides: {
        topicHealthIssue: {
          status: "schema-mismatch",
          topicName: "/human/smplx/parameters",
          message:
            "Configured topic /human/smplx/parameters uses schema foxglove.SceneUpdate, expected genrobot.SmplxParameters.",
        },
      },
    });

    const emptyState = screen.getByText((content) =>
      content.includes(
        "Configured topic /human/smplx/parameters uses schema foxglove.SceneUpdate, expected genrobot.SmplxParameters.",
      ),
    );
    expect(emptyState).toHaveTextContent(
      "Raw payload inspection stays blocked until this topic resolves to genrobot.SmplxParameters.",
    );
    expect(screen.queryByText("Waiting for next message…")).not.toBeInTheDocument();
  });
});
