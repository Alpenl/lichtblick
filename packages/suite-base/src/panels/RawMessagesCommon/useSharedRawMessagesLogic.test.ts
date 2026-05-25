/** @jest-environment jsdom */
// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { renderHook, act } from "@testing-library/react";

import type { SharedConfig, UseSharedRawMessagesLogicProps } from "./types";
import { useSharedRawMessagesLogic } from "./useSharedRawMessagesLogic";

// Minimal mocks for deps the hook uses
const mockUseDataSourceInfo = jest.fn(() => ({ topics: [], datatypes: new Map() }));
const mockUseMessagePipeline = jest.fn(() => new Map());

jest.mock("@lichtblick/suite-base/PanelAPI", () => ({
  useDataSourceInfo: () => mockUseDataSourceInfo(),
}));
jest.mock("@lichtblick/suite-base/components/PanelContext", () => ({
  usePanelContext: () => ({ setMessagePathDropConfig: jest.fn() }),
}));
jest.mock("@lichtblick/suite-base/components/MessagePathSyntax/useMessageDataItem", () => ({
  useMessageDataItem: () => [],
}));
jest.mock("@lichtblick/suite-base/components/MessagePipeline", () => ({
  useMessagePipeline: (selector: (ctx: { playerState: { activeData?: { topicStats: Map<string, { numMessages: number }> } } }) => unknown) =>
    selector({
      playerState: {
        activeData: {
          topicStats: mockUseMessagePipeline(),
        },
      },
    }),
}));

const setup = (inputOverride?: {
  config?: Partial<SharedConfig>;
  saveConfig?: UseSharedRawMessagesLogicProps<SharedConfig>["saveConfig"];
}) => {
  const defaultConfig: SharedConfig = {
    topicPath: "some/topic",
    diffMethod: "custom",
    diffTopicPath: "some/diff/topic",
    diffEnabled: false,
  };

  const input: UseSharedRawMessagesLogicProps<SharedConfig> = {
    config: {
      ...defaultConfig,
      ...inputOverride?.config,
    },
    saveConfig: inputOverride?.saveConfig ?? jest.fn(),
  };

  return {
    ...renderHook(() => useSharedRawMessagesLogic(input)),
    input,
    saveConfig: input.saveConfig as jest.Mock,
  };
};
describe("given useSharedRawMessagesLogic", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseDataSourceInfo.mockReturnValue({ topics: [], datatypes: new Map() });
    mockUseMessagePipeline.mockReturnValue(new Map());
  });
  describe("when toggling diff", () => {
    it("then enables diff when currently disabled", () => {
      const { result, saveConfig } = setup();

      act(() => {
        result.current.onToggleDiff();
      });

      expect(saveConfig).toHaveBeenCalledWith(expect.objectContaining({ diffEnabled: true }));
    });

    it("then disables diff when currently enabled", () => {
      const { result, saveConfig } = setup({
        config: {
          diffEnabled: true,
        },
      });

      act(() => {
        result.current.onToggleDiff();
      });

      expect(saveConfig).toHaveBeenCalledWith(expect.objectContaining({ diffEnabled: false }));
    });
  });
  describe("when toggling expand-all", () => {
    it("then expands all when starting from 'none'", () => {
      const { result, saveConfig } = setup({
        config: {
          expansion: "none",
        },
      });

      expect(result.current.canExpandAll).toBe(true);

      act(() => {
        result.current.onToggleExpandAll();
      });

      expect(result.current.expansion).toBe("all");
      expect(result.current.canExpandAll).toBe(false);
      expect(saveConfig).toHaveBeenCalledWith(expect.objectContaining({ expansion: "all" }));
    });
    it("then collapses all when starting from 'all'", () => {
      const { result, saveConfig } = setup({
        config: {
          expansion: "all",
        },
      });

      expect(result.current.canExpandAll).toBe(false);

      act(() => {
        result.current.onToggleExpandAll();
      });

      expect(result.current.expansion).toBe("none");
      expect(result.current.canExpandAll).toBe(true);
      expect(saveConfig).toHaveBeenCalledWith(expect.objectContaining({ expansion: "none" }));
    });
  });

  describe("when topic path changes and expansion is 'all'", () => {
    it("then resets expansion to 'none'", () => {
      const { result, saveConfig } = setup({
        config: {
          expansion: "all",
        },
      });

      act(() => {
        result.current.onTopicPathChange("/new/topic");
      });

      expect(saveConfig).toHaveBeenCalledWith(expect.objectContaining({ topicPath: "/new/topic" }));
      expect(result.current.expansion).toBe("none");
    });
  });
  describe("when label is clicked", () => {
    it("then toggles expansion", () => {
      const { result, saveConfig } = setup({
        config: {
          expansion: "none",
        },
      });

      act(() => {
        result.current.onLabelClick(["field1"]);
      });

      // After clicking a label, expansion should become an object state
      expect(typeof result.current.expansion).toBe("object");

      // The hook persists expansion via saveConfig
      expect(saveConfig).toHaveBeenCalledWith({
        expansion: expect.any(Object),
      });
    });
  });

  describe("when the configured topic does not exist", () => {
    it("then exposes a missing-topic issue for the panel to render", () => {
      const { result } = setup({
        config: {
          topicPath: "/human/smplx/parameters",
        },
      });

      expect(result.current.topicHealthIssue).toEqual({
        status: "missing",
        topicName: "/human/smplx/parameters",
        message: "Configured topic /human/smplx/parameters does not exist.",
      });
    });
  });

  describe("when the configured topic exists but has zero messages", () => {
    it("then exposes an empty-topic issue for the panel to render", () => {
      mockUseDataSourceInfo.mockReturnValue({
        topics: [{ name: "/robot/dexhand/joint_states", schemaName: "genrobot.RobotJointState" }],
        datatypes: new Map([
          [
            "genrobot.RobotJointState",
            {
              definitions: [],
            },
          ],
        ]),
      });
      mockUseMessagePipeline.mockReturnValue(
        new Map([["/robot/dexhand/joint_states", { numMessages: 0 }]]),
      );

      const { result } = setup({
        config: {
          topicPath: "/robot/dexhand/joint_states",
        },
      });

      expect(result.current.topicHealthIssue).toEqual({
        status: "empty",
        topicName: "/robot/dexhand/joint_states",
        message: "Topic /robot/dexhand/joint_states has no messages.",
      });
    });
  });

  describe("when the configured topic exists but its schema is not available to RawMessages", () => {
    it("then exposes an unsupported-schema issue for the panel to render", () => {
      mockUseDataSourceInfo.mockReturnValue({
        topics: [{ name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" }],
        datatypes: new Map([
          [
            "foxglove.FrameTransform",
            {
              definitions: [],
            },
          ],
        ]),
      });

      const { result } = setup({
        config: {
          topicPath: "/human/smplx/parameters",
        },
      });

      expect(result.current.topicHealthIssue).toEqual({
        status: "unsupported",
        topicName: "/human/smplx/parameters",
        message:
          "Configured topic /human/smplx/parameters uses unsupported schema genrobot.SmplxParameters.",
      });
    });
  });

  describe("when the configured inspection topic uses a schema different from the MVP expectation", () => {
    it("then exposes a schema-mismatch issue for the panel to render", () => {
      mockUseDataSourceInfo.mockReturnValue({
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

      const { result } = setup({
        config: {
          topicPath: "/human/smplx/parameters",
          expectedSchemaName: "genrobot.SmplxParameters",
        },
      });

      expect(result.current.topicHealthIssue).toEqual({
        status: "schema-mismatch",
        topicName: "/human/smplx/parameters",
        message:
          "Configured topic /human/smplx/parameters uses schema foxglove.SceneUpdate, expected genrobot.SmplxParameters.",
      });
    });
  });
});
