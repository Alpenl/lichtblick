/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import "@testing-library/jest-dom";
import { act, render, waitFor } from "@testing-library/react";

import { Topic } from "@lichtblick/suite";
import { BuiltinPanelExtensionContext } from "@lichtblick/suite-base/components/PanelExtensionAdapter";
import { useAnalytics } from "@lichtblick/suite-base/context/AnalyticsContext";
import {
  DEFAULT_FOLLOW_MODE,
  MAX_TRANSFORM_MESSAGES,
} from "@lichtblick/suite-base/panels/ThreeDeeRender/constants";
import type { MessageEvent } from "@lichtblick/suite-base/players/types";
import MessageEventBuilder from "@lichtblick/suite-base/testing/builders/MessageEventBuilder";
import RenderStateBuilder from "@lichtblick/suite-base/testing/builders/RenderStateBuilder";

import { Renderer } from "./Renderer";
import { ThreeDeeRender } from "./ThreeDeeRender";
import { LayerErrors } from "./LayerErrors";
import { DEFAULT_CAMERA_STATE } from "./camera";
import {
  CALIBRATION_TOPIC_EMPTY,
  CALIBRATION_TOPIC_PATH,
} from "./renderables/ImageMode/constants";
import type { InterfaceMode, ThreeDeeRenderProps } from "./types";

// three.js modules
jest.mock("./ModelCache", () => ({
  ModelCache: jest.fn(),
}));

jest.mock("./SceneExtensionConfig", () => ({
  DEFAULT_SCENE_EXTENSION_CONFIG: {},
}));

jest.mock("@lichtblick/suite-base/context/AnalyticsContext", () => ({
  useAnalytics: jest.fn(),
}));

const createMockRenderer = (overrides?: Record<string, any>) => {
  const listeners = new Map<string, Set<(...args: any[]) => void>>();
  const defaultRenderer = {
    dispose: jest.fn(),
    config: {},
    setTopics: jest.fn(),
    setTopicStats: jest.fn(),
    setParameters: jest.fn(),
    setCurrentTime: jest.fn(),
    handleSeek: jest.fn(),
    setColorScheme: jest.fn(),
    handleAllFramesMessages: jest.fn(),
    addMessageEvent: jest.fn(),
    setCameraState: jest.fn(),
    getCameraState: jest.fn().mockReturnValue(undefined),
    animationFrame: jest.fn(),
    addListener: jest.fn((event: string, listener: (...args: any[]) => void) => {
      if (!listeners.has(event)) {
        listeners.set(event, new Set());
      }
      listeners.get(event)!.add(listener);
    }),
    removeListener: jest.fn((event: string, listener: (...args: any[]) => void) => {
      listeners.get(event)?.delete(listener);
    }),
    emit: (event: string, ...args: unknown[]) => {
      listeners.get(event)?.forEach((listener) => {
        listener(...args);
      });
    },
    topicSubscriptions: new Map(),
    schemaSubscriptions: new Map(),
    settings: {
      handleAction: jest.fn(),
      tree: jest.fn().mockReturnValue({}),
      errors: {
        on: jest.fn(),
        off: jest.fn(),
      },
    },
    getDropStatus: jest.fn(),
    handleDrop: jest.fn(),
    setAnalytics: jest.fn(),
    setCustomCameraModels: jest.fn(),
    setCameraSyncError: jest.fn(),
    followFrameId: "base_link",
    ros: false,
    currentTime: undefined,
    measurementTool: {
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      startMeasuring: jest.fn(),
      stopMeasuring: jest.fn(),
    },
    publishClickTool: {
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      start: jest.fn(),
      stop: jest.fn(),
      setPublishClickType: jest.fn(),
      publishClickType: "point",
    },
  };

  return { ...defaultRenderer, ...overrides };
};

jest.mock("./Renderer", () => ({
  Renderer: jest.fn().mockImplementation(() => createMockRenderer()),
}));

jest.mock("@lichtblick/suite-base/theme/ThemeProvider", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

jest.mock("./RendererOverlay", () => ({
  RendererOverlay: () => <div data-testid="renderer-overlay">Renderer Overlay</div>,
}));

const createMockContext = (
  overrides: Partial<BuiltinPanelExtensionContext> = {},
): BuiltinPanelExtensionContext => {
  return {
    initialState: {},
    saveState: jest.fn(),
    watch: jest.fn(),
    onRender: undefined,
    subscribe: jest.fn(),
    unsubscribeAll: jest.fn(),
    updatePanelSettingsEditor: jest.fn(),
    setDefaultPanelTitle: jest.fn(),
    unstable_fetchAsset: jest.fn(),
    unstable_setMessagePathDropConfig: jest.fn(),
    unstable_subscribeMessageRange: jest.fn(),
    dataSourceProfile: "ros1",
    layout: {
      addPanel: jest.fn(),
    },
    setVariable: jest.fn(),
    setSharedPanelState: jest.fn(),
    advertise: jest.fn(),
    unadvertise: jest.fn(),
    publish: jest.fn(),
    subscribeAppSettings: jest.fn(),
    ...overrides,
  } as BuiltinPanelExtensionContext;
};

function buildTfMessages({
  topic = "/tf",
  count,
  startSec = 100,
  startNsec = 0,
  schemaName = "tf2_msgs/TFMessage",
  sizeInBytes = 100,
}: {
  count: number;
  topic?: string;
  startSec?: number;
  startNsec?: number;
  schemaName?: string;
  sizeInBytes?: number;
}): MessageEvent[] {
  return Array.from({ length: count }, (_, i) =>
    MessageEventBuilder.messageEvent({
      topic,
      message: { transforms: [] },
      schemaName,
      sizeInBytes,
      receiveTime: {
        sec: startSec,
        nsec: startNsec + i,
      },
    }),
  );
}

describe("ThreeDeeRender", () => {
  const mockAnalytics = { logEvent: jest.fn() };
  const mockedRenderer = jest.mocked(Renderer);

  const setup = (
    propsOverrides?: Partial<Omit<ThreeDeeRenderProps, "context">>,
    contextOrOverrides?: BuiltinPanelExtensionContext | Partial<BuiltinPanelExtensionContext>,
  ): ThreeDeeRenderProps => {
    // If contextOrOverrides has 'onRender' property (even if undefined), treat it as a full context
    const context =
      contextOrOverrides && "watch" in contextOrOverrides && "subscribe" in contextOrOverrides
        ? (contextOrOverrides as BuiltinPanelExtensionContext)
        : createMockContext(contextOrOverrides);
    return {
      context,
      interfaceMode: "3d",
      testOptions: {},
      customCameraModels: new Map(),
      ...propsOverrides,
    };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useAnalytics as jest.Mock).mockReturnValue(mockAnalytics);

    // WebGL context
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue({
      canvas: document.createElement("canvas"),
      drawArrays: jest.fn(),
      clearColor: jest.fn(),
      clear: jest.fn(),
      viewport: jest.fn(),
    });
  });

  it("renders without crashing", () => {
    // Given
    const props = setup();

    // When
    const { container } = render(<ThreeDeeRender {...props} />);

    // Then
    expect(container).toBeInTheDocument();
  });

  it("renders a canvas element", () => {
    // Given
    const props = setup();

    // When
    const { container } = render(<ThreeDeeRender {...props} />);

    // Then
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeInTheDocument();
  });

  it("renders the RendererOverlay component", () => {
    const props = setup();

    const { getByTestId } = render(<ThreeDeeRender {...props} />);
    expect(getByTestId("renderer-overlay")).toBeInTheDocument();
  });

  it("initializes with default camera state when no initial state is provided", () => {
    // Given
    const props = setup();

    // When
    const { container } = render(<ThreeDeeRender {...props} />);
    expect(container).toBeInTheDocument();

    // Then
    expect(mockedRenderer).toHaveBeenCalled();
    const rendererConfig = mockedRenderer.mock.calls[0]?.[0]?.config;
    expect(rendererConfig?.cameraState).toMatchObject(DEFAULT_CAMERA_STATE);
    expect(rendererConfig?.followMode).toBe(DEFAULT_FOLLOW_MODE);
    expect(rendererConfig?.followTf).toBeUndefined();
  });

  it("initializes with custom camera state when an initial state is provided", () => {
    // Given
    const customCameraState = {
      cameraState: {
        perspective: true,
        distance: 10,
        far: 1000,
        fovy: 50,
        near: 0.5,
        phi: 45,
        thetaOffset: 90,
        target: [0, 0, 0],
        targetOffset: [0, 0, 0],
        targetOrientation: [0, 0, 0, 1],
      },
      followMode: "follow-position" as const,
      followTf: "base_link",
    };
    const props = setup({}, { initialState: customCameraState });

    // When
    const { container } = render(<ThreeDeeRender {...props} />);

    // Then
    expect(container).toBeInTheDocument();

    expect(mockedRenderer).toHaveBeenCalled();
    const rendererConfig = mockedRenderer.mock.calls[0]?.[0]?.config;
    expect(rendererConfig?.cameraState).toEqual(customCameraState.cameraState);
    expect(rendererConfig?.followMode).toBe(customCameraState.followMode);
    expect(rendererConfig?.followTf).toBe(customCameraState.followTf);
  });

  it("initializes with image interface mode", () => {
    // Given
    const initialState = {
      interfaceMode: "image" as InterfaceMode,
    };
    const props = setup({ ...initialState });

    // When
    const { container } = render(<ThreeDeeRender {...props} />);

    // Then
    expect(container).toBeInTheDocument();
    expect(mockedRenderer).toHaveBeenCalled();
    const rendererCall = mockedRenderer.mock.calls[0]?.[0];
    expect(rendererCall?.interfaceMode).toBe(initialState.interfaceMode);
  });

  it("passes custom scene extensions to renderer", () => {
    const customSceneExtensions = {
      extensionsById: {
        "foxglove.SceneSettings": {
          init: (renderer: any) => renderer,
          supportedInterfaceModes: ["3d" as const],
        },
      },
    };
    const props = setup({ customSceneExtensions });

    const { container } = render(<ThreeDeeRender {...props} />);
    expect(container).toBeInTheDocument();

    expect(mockedRenderer).toHaveBeenCalled();
    const rendererCall = mockedRenderer.mock.calls[0]?.[0];
    expect(rendererCall?.sceneExtensionConfig).toMatchObject(customSceneExtensions);
  });

  it("renders with custom camera models", () => {
    const mockCameraModelBuilder = (info: any) => ({
      width: info.width,
      height: info.height,
      fx: 100,
      fy: 100,
      cx: 50,
      cy: 50,
      projectPixelTo3dPlane: jest.fn(),
      projectPixelTo3dRay: jest.fn(),
    });

    const customCameraModels = new Map([
      [
        "custom_test_model",
        { extensionId: "test-extension", modelBuilder: mockCameraModelBuilder },
      ],
    ]);

    const props = setup({ customCameraModels });

    const { container } = render(<ThreeDeeRender {...props} />);
    expect(container).toBeInTheDocument();
    expect(mockedRenderer).toHaveBeenCalled();
    const rendererCall = mockedRenderer.mock.calls[0]?.[0];
    expect(rendererCall?.customCameraModels).toBe(customCameraModels);
  });

  it("passes topic stats from render state into the renderer", async () => {
    const topicStats = new Map([["/mvp/camera/fixed/compressed", { numMessages: 0 }]]);
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext();
    const props = setup({}, mockContext);

    render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!({ topicStats }, jest.fn());
    });

    await waitFor(() => {
      expect(customRendererInstance.setTopicStats).toHaveBeenCalledWith(topicStats);
    });
  });

  it("renders a critical sync risk banner for MVP runtime blockers", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext();
    const props = setup({}, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    expect(queryByTestId("critical-sync-risk-banner")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          sharedPanelState: {
            MvpCoverage: {
              criticalWarnings: [
                {
                  label: "Unified TF tree",
                  reason: "empty /tf breaks the shared human/object/robot alignment.",
                  topics: ["/tf"],
                },
                {
                  label: "Fixed camera calibration",
                  reason:
                    "empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces.",
                  topics: ["/mvp/camera/fixed/camera_info"],
                },
              ],
            },
          },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(getByTestId("critical-sync-risk-banner")).toHaveTextContent("Unified TF tree");
      expect(getByTestId("critical-sync-risk-banner")).toHaveTextContent(
        "empty /tf breaks the shared human/object/robot alignment.",
      );
      expect(getByTestId("critical-sync-risk-banner")).toHaveTextContent(
        "Fixed camera calibration",
      );
    });
  });

  it("prioritizes critical sync risk banners over blocked comparison banners", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/human/smplx/mesh": { visible: true },
          "/human/smplx/keypoints": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          sharedPanelState: {
            MvpCoverage: {
              criticalWarnings: [
                {
                  label: "Unified TF tree",
                  reason: "empty /tf breaks the shared human/object/robot alignment.",
                  topics: ["/tf"],
                },
              ],
              blockedSurfaces: [
                {
                  label: "Comparison / Human",
                  missingTopics: ["/human/smplx/mesh"],
                  invalidTopics: [],
                  emptyTopics: ["/tf"],
                },
              ],
            },
          },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(getByTestId("critical-sync-risk-banner")).toHaveTextContent("Unified TF tree");
    });

    expect(queryByTestId("comparison-readiness-banner")).not.toBeInTheDocument();
  });

  it("prioritizes critical sync risk banners over blocked vision banners", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        imageMode: {
          imageTopic: "/mvp/camera/fixed/compressed",
          calibrationTopic: "/mvp/camera/fixed/camera_info",
        },
      },
    });
    const props = setup({ interfaceMode: "image" }, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          sharedPanelState: {
            MvpCoverage: {
              criticalWarnings: [
                {
                  label: "Fixed camera calibration",
                  reason:
                    "empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces.",
                  topics: ["/mvp/camera/fixed/camera_info"],
                },
              ],
              blockedVisionSurfaces: [
                {
                  label: "Vision / Fixed Camera",
                  missingTopics: [],
                  invalidTopics: [],
                  emptyTopics: ["/mvp/camera/fixed/camera_info"],
                },
              ],
            },
          },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(getByTestId("critical-sync-risk-banner")).toHaveTextContent(
        "Fixed camera calibration",
      );
    });

    expect(queryByTestId("vision-readiness-banner")).not.toBeInTheDocument();
  });

  it("renders a comparison readiness banner for blocked MVP comparison surfaces", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/human/smplx/mesh": { visible: true },
          "/human/smplx/keypoints": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    expect(queryByTestId("comparison-readiness-banner")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          sharedPanelState: {
            MvpCoverage: {
              blockedSurfaces: [
                {
                  label: "Comparison / Human",
                  missingTopics: ["/human/smplx/mesh", "/human/smplx/keypoints"],
                  invalidTopics: [],
                  emptyTopics: ["/tf"],
                },
              ],
            },
          },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(getByTestId("comparison-readiness-banner")).toHaveTextContent("Comparison / Human");
      expect(getByTestId("comparison-readiness-banner")).toHaveTextContent(
        "missing /human/smplx/mesh, /human/smplx/keypoints · empty /tf",
      );
    });
  });

  it("does not render a comparison readiness banner for non-MVP 3D scenes", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/custom/debug": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    const { queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          sharedPanelState: {
            MvpCoverage: {
              blockedSurfaces: [
                {
                  label: "Comparison / Human",
                  missingTopics: ["/human/smplx/mesh"],
                  invalidTopics: [],
                  emptyTopics: ["/tf"],
                },
              ],
            },
          },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(queryByTestId("comparison-readiness-banner")).not.toBeInTheDocument();
    });
  });

  it("renders a comparison runtime warning banner when a visible mesh update has no scene entities", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/human/smplx/mesh": { visible: true },
          "/human/smplx/keypoints": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    expect(queryByTestId("comparison-runtime-warning-banner")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          currentFrame: [
            MessageEventBuilder.messageEvent({
              topic: "/human/smplx/mesh",
              schemaName: "foxglove.SceneUpdate",
              receiveTime: { sec: 12, nsec: 0 },
              sizeInBytes: 128,
              message: {
                deletions: [],
                entities: [],
              },
            }),
          ],
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(getByTestId("comparison-runtime-warning-banner")).toHaveTextContent(
        "Comparison / Human runtime warnings",
      );
      expect(getByTestId("comparison-runtime-warning-banner")).toHaveTextContent(
        "/human/smplx/mesh: no scene entities in latest update",
      );
    });
  });

  it("publishes comparison runtime warnings to shared 3D panel state", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/human/smplx/mesh": { visible: true },
          "/human/smplx/keypoints": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          currentFrame: [
            MessageEventBuilder.messageEvent({
              topic: "/human/smplx/mesh",
              schemaName: "foxglove.SceneUpdate",
              receiveTime: { sec: 12, nsec: 0 },
              sizeInBytes: 128,
              message: {
                deletions: [],
                entities: [],
              },
            }),
          ],
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          comparisonSceneRuntimeWarningsByTopic: {
            "/human/smplx/mesh": ["no scene entities in latest update"],
          },
        }),
      );
    });
  });

  it("surfaces visible topic loader errors in comparison runtime banners and shared state", async () => {
    const customRendererInstance = createMockRenderer();
    customRendererInstance.settings.errors = new LayerErrors();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/object/main/mesh": { visible: true },
          "/object/main/pose": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    expect(queryByTestId("comparison-runtime-warning-banner")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenCalled();
    });

    act(() => {
      customRendererInstance.settings.errors.add(
        ["topics", "/object/main/mesh"],
        "MODEL_FETCH_FAILED",
        'Error loading model from "package://robot/object.glb": 404 Not Found',
      );
    });
    (console.warn as jest.Mock).mockClear();

    await waitFor(() => {
      expect(getByTestId("comparison-runtime-warning-banner")).toHaveTextContent(
        "Comparison / Object runtime warnings",
      );
      expect(getByTestId("comparison-runtime-warning-banner")).toHaveTextContent(
        '/object/main/mesh: Error loading model from "package://robot/object.glb": 404 Not Found',
      );
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          comparisonSceneRuntimeWarningsByTopic: {
            "/object/main/mesh": ['Error loading model from "package://robot/object.glb": 404 Not Found'],
          },
        }),
      );
    });
  });

  it("clears visible topic loader errors from shared state when the runtime error is removed", async () => {
    const customRendererInstance = createMockRenderer();
    customRendererInstance.settings.errors = new LayerErrors();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/robot/dexhand/mesh": { visible: true },
          "/robot/eef/pose": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenCalled();
    });

    act(() => {
      customRendererInstance.settings.errors.add(
        ["topics", "/robot/dexhand/mesh"],
        "MODEL_FETCH_FAILED",
        'Error loading model from "package://robot/dexhand.glb": timeout',
      );
    });
    (console.warn as jest.Mock).mockClear();

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          comparisonSceneRuntimeWarningsByTopic: {
            "/robot/dexhand/mesh": ['Error loading model from "package://robot/dexhand.glb": timeout'],
          },
        }),
      );
    });

    act(() => {
      customRendererInstance.settings.errors.remove(
        ["topics", "/robot/dexhand/mesh"],
        "MODEL_FETCH_FAILED",
      );
    });

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith({});
    });
  });

  it("clears comparison runtime warning banners after a healthy mesh update arrives", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/human/smplx/mesh": { visible: true },
          "/human/smplx/keypoints": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    const { queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          currentFrame: [
            MessageEventBuilder.messageEvent({
              topic: "/human/smplx/mesh",
              schemaName: "foxglove.SceneUpdate",
              receiveTime: { sec: 12, nsec: 0 },
              sizeInBytes: 128,
              message: {
                deletions: [],
                entities: [],
              },
            }),
          ],
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(queryByTestId("comparison-runtime-warning-banner")).toBeInTheDocument();
    });

    act(() => {
      mockContext.onRender!(
        {
          currentFrame: [
            MessageEventBuilder.messageEvent({
              topic: "/human/smplx/mesh",
              schemaName: "foxglove.SceneUpdate",
              receiveTime: { sec: 13, nsec: 0 },
              sizeInBytes: 256,
              message: {
                deletions: [],
                entities: [
                  {
                    frame_id: "world",
                    id: "human-mesh",
                    models: [
                      {
                        url: "package://demo/human.glb",
                        media_type: "model/gltf-binary",
                        data: new Uint8Array(),
                      },
                    ],
                  },
                ],
              },
            }),
          ],
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(queryByTestId("comparison-runtime-warning-banner")).not.toBeInTheDocument();
    });
  });

  it("clears comparison runtime warning banners when playback seeks to a different time", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        topics: {
          "/human/smplx/mesh": { visible: true },
          "/human/smplx/keypoints": { visible: true },
        },
      },
    });
    const props = setup({}, mockContext);

    const { queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          currentFrame: [
            MessageEventBuilder.messageEvent({
              topic: "/human/smplx/mesh",
              schemaName: "foxglove.SceneUpdate",
              receiveTime: { sec: 12, nsec: 0 },
              sizeInBytes: 128,
              message: {
                deletions: [],
                entities: [],
              },
            }),
          ],
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(queryByTestId("comparison-runtime-warning-banner")).toBeInTheDocument();
    });

    act(() => {
      mockContext.onRender!(
        {
          didSeek: true,
          currentFrame: [],
          currentTime: { sec: 5, nsec: 0 },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(queryByTestId("comparison-runtime-warning-banner")).not.toBeInTheDocument();
    });
  });

  it("renders a vision readiness banner for blocked MVP vision surfaces", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        imageMode: {
          imageTopic: "/mvp/camera/fixed/compressed",
          calibrationTopic: "/mvp/camera/fixed/camera_info",
        },
      },
    });
    const props = setup({ interfaceMode: "image" }, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    expect(queryByTestId("vision-readiness-banner")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          sharedPanelState: {
            MvpCoverage: {
              blockedVisionSurfaces: [
                {
                  label: "Vision / Fixed Camera",
                  missingTopics: [],
                  invalidTopics: [],
                  emptyTopics: ["/mvp/camera/fixed/camera_info"],
                },
              ],
            },
          },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(getByTestId("vision-readiness-banner")).toHaveTextContent("Vision / Fixed Camera");
      expect(getByTestId("vision-readiness-banner")).toHaveTextContent(
        "empty /mvp/camera/fixed/camera_info",
      );
    });
  });

  it("does not render a vision readiness banner when the blocked surface does not match the current image panel", async () => {
    const customRendererInstance = createMockRenderer();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        imageMode: {
          imageTopic: "/custom/debug",
        },
      },
    });
    const props = setup({ interfaceMode: "image" }, mockContext);

    const { queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.onRender).toBeDefined();
    });

    act(() => {
      mockContext.onRender!(
        {
          sharedPanelState: {
            MvpCoverage: {
              blockedVisionSurfaces: [
                {
                  label: "Vision / Depth",
                  missingTopics: [],
                  invalidTopics: [],
                  emptyTopics: ["/mvp/camera/fixed/camera_info"],
                },
              ],
            },
          },
        },
        jest.fn(),
      );
    });

    await waitFor(() => {
      expect(queryByTestId("vision-readiness-banner")).not.toBeInTheDocument();
    });
  });

  it("surfaces image runtime errors in vision runtime banners and shared state", async () => {
    const customRendererInstance = createMockRenderer();
    customRendererInstance.settings.errors = new LayerErrors();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        imageMode: {
          imageTopic: "/mvp/camera/fixed/compressed",
          calibrationTopic: "/mvp/camera/fixed/camera_info",
        },
      },
    });
    const props = setup({ interfaceMode: "image" }, mockContext);

    const { getByTestId, queryByTestId } = render(<ThreeDeeRender {...props} />);

    expect(queryByTestId("vision-runtime-warning-banner")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenCalled();
    });

    act(() => {
      customRendererInstance.settings.errors.add(
        CALIBRATION_TOPIC_PATH,
        "MISSING_CAMERA_INFO",
        "Missing camera info for topic",
      );
    });
    (console.warn as jest.Mock).mockClear();

    await waitFor(() => {
      expect(getByTestId("vision-runtime-warning-banner")).toHaveTextContent(
        "Vision / Fixed Camera runtime warnings",
      );
      expect(getByTestId("vision-runtime-warning-banner")).toHaveTextContent(
        "/mvp/camera/fixed/camera_info: Missing camera info for topic",
      );
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          visionRuntimeWarningsByTopic: {
            "/mvp/camera/fixed/camera_info": ["Missing camera info for topic"],
          },
        }),
      );
    });
  });

  it("does not publish image health errors as runtime warnings", async () => {
    const customRendererInstance = createMockRenderer();
    customRendererInstance.settings.errors = new LayerErrors();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        imageMode: {
          imageTopic: "/mvp/camera/fixed/compressed",
          calibrationTopic: "/mvp/camera/fixed/camera_info",
        },
      },
    });
    const props = setup({ interfaceMode: "image" }, mockContext);

    const { queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenCalled();
    });

    act(() => {
      customRendererInstance.settings.errors.add(
        CALIBRATION_TOPIC_PATH,
        CALIBRATION_TOPIC_EMPTY,
        "Calibration topic /mvp/camera/fixed/camera_info has no messages",
      );
    });
    (console.warn as jest.Mock).mockClear();

    await waitFor(() => {
      expect(queryByTestId("vision-runtime-warning-banner")).not.toBeInTheDocument();
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith({});
    });
  });

  it("clears image runtime warnings from shared state when the runtime error is removed", async () => {
    const customRendererInstance = createMockRenderer();
    customRendererInstance.settings.errors = new LayerErrors();
    jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);
    const mockContext = createMockContext({
      initialState: {
        imageMode: {
          imageTopic: "/mvp/camera/fixed/compressed",
          calibrationTopic: "/mvp/camera/fixed/camera_info",
        },
      },
    });
    const props = setup({ interfaceMode: "image" }, mockContext);

    const { queryByTestId } = render(<ThreeDeeRender {...props} />);

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenCalled();
    });

    act(() => {
      customRendererInstance.settings.errors.add(
        CALIBRATION_TOPIC_PATH,
        "MISSING_CAMERA_INFO",
        "Missing camera info for topic",
      );
    });
    (console.warn as jest.Mock).mockClear();

    await waitFor(() => {
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          visionRuntimeWarningsByTopic: {
            "/mvp/camera/fixed/camera_info": ["Missing camera info for topic"],
          },
        }),
      );
    });

    act(() => {
      customRendererInstance.settings.errors.remove(CALIBRATION_TOPIC_PATH, "MISSING_CAMERA_INFO");
    });

    await waitFor(() => {
      expect(queryByTestId("vision-runtime-warning-banner")).not.toBeInTheDocument();
      expect(mockContext.setSharedPanelState).toHaveBeenLastCalledWith({});
    });
  });

  describe("transfom topic preloading", () => {
    const mockUnsubscribe = jest.fn();
    const createPreloadingContext = (overrides?: {
      onSubscribe?: (args: any) => (() => void) | void;
      initialState?: any;
    }) => {
      return createMockContext({
        initialState: {
          scene: {
            transforms: {
              enablePreloading: true,
            },
          },
          topics: {
            "/tf": { visible: true },
            "/tf_static": { visible: true },
            "/new_topic": { visible: true },
          },
          ...overrides?.initialState,
        },
        unstable_subscribeMessageRange: jest.fn((args: any) => {
          const customUnsubscribe = overrides?.onSubscribe?.(args);
          return customUnsubscribe ?? mockUnsubscribe;
        }),
      });
    };

    it("does not trigger if transform preloading is disabled", async () => {
      // Given
      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([
          [
            "tf2_msgs/TFMessage",
            [
              {
                preload: false,
              },
            ],
          ],
        ]),
      });
      const topics = [
        RenderStateBuilder.topic({ name: "/tf", schemaName: "tf2_msgs/TFMessage" }),
        RenderStateBuilder.topic({ name: "/other", schemaName: "std_msgs/String" }),
      ];
      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        onSubscribe: () => mockUnsubscribe,
      });

      const props = setup({}, mockContext);

      // When
      render(<ThreeDeeRender {...props} />);

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!(
          {
            topics,
          },
          jest.fn(),
        );
      });

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toHaveBeenCalledWith(topics);
      });

      // Then
      expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalledTimes(0);
      expect(mockUnsubscribe).not.toHaveBeenCalled();
    });

    it("triggers re-subscription when preload topics change", async () => {
      // Given
      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        onSubscribe: () => mockUnsubscribe,
      });

      const props = setup({}, mockContext);
      const topics = [
        RenderStateBuilder.topic({ name: "/tf", schemaName: "tf2_msgs/TFMessage" }),
        RenderStateBuilder.topic({ name: "/other", schemaName: "std_msgs/String" }),
      ];
      const { rerender } = render(<ThreeDeeRender {...props} />);
      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!({ topics }, jest.fn());
      });

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toHaveBeenCalledWith(topics);
      });

      expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalledTimes(1);
      expect(mockUnsubscribe).not.toHaveBeenCalled();

      // When
      const newTopics = [
        ...topics,
        RenderStateBuilder.topic(
          RenderStateBuilder.topic({ name: "/new_topic", schemaName: "tf2_msgs/TFMessage" }),
        ),
      ];

      act(() => {
        mockContext.onRender!({ topics: newTopics }, jest.fn());
      });

      rerender(<ThreeDeeRender {...props} />);

      // Then
      // subscribeMessageRange was called 3 times:
      // 1 call for /tf, After adding /new_topic: 2 more calls (for both /tf and /new_topic)
      expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalledTimes(3);
      expect(mockUnsubscribe).toHaveBeenCalled();
    });

    it("does not trigger re-subscription when non-preload topics change", async () => {
      // Given
      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        onSubscribe: () => mockUnsubscribe,
      });

      const props = setup({}, mockContext);
      const topics = [
        RenderStateBuilder.topic({ name: "/tf", schemaName: "tf2_msgs/TFMessage" }),
        RenderStateBuilder.topic({ name: "/other", schemaName: "std_msgs/String" }),
      ];
      const { rerender } = render(<ThreeDeeRender {...props} />);
      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      // Set initial topics to trigger subscription
      act(() => {
        mockContext.onRender!({ topics }, jest.fn());
      });

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toHaveBeenCalledWith(topics);
      });

      expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalledTimes(1);
      expect(mockUnsubscribe).not.toHaveBeenCalled();

      // When
      // Add a non-preload topic (this shouldn't trigger the useLayoutEffect to re-run)
      const newTopics: Topic[] = [
        ...topics,
        RenderStateBuilder.topic(
          RenderStateBuilder.topic({ name: "/new_topic", schemaName: "std_msgs/String" }),
        ),
      ];

      act(() => {
        mockContext.onRender!({ topics: newTopics }, jest.fn());
      });

      rerender(<ThreeDeeRender {...props} />);

      // Then
      // subscribeMessageRange was not called again
      expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalledTimes(1);
      expect(mockUnsubscribe).not.toHaveBeenCalled();
    });

    describe("cleans up subscriptions", () => {
      it("on preload setting disabled", async () => {
        // Given
        const customRendererInstance = createMockRenderer({
          schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
        });

        jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

        const mockContext = createPreloadingContext({
          onSubscribe: () => mockUnsubscribe,
        });

        const props = setup({}, mockContext);
        const topics = [
          RenderStateBuilder.topic({ name: "/tf", schemaName: "tf2_msgs/TFMessage" }),
        ];
        render(<ThreeDeeRender {...props} />);
        await waitFor(() => {
          expect(customRendererInstance.setTopics).toBeDefined();
          expect(mockContext.onRender).toBeDefined();
        });

        act(() => {
          mockContext.onRender!({ topics }, jest.fn());
        });

        await waitFor(() => {
          expect(customRendererInstance.setTopics).toHaveBeenCalledWith(topics);
        });

        expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalledTimes(1);
        expect(mockUnsubscribe).not.toHaveBeenCalled();

        // When
        const newTopics = [RenderStateBuilder.topic({ schemaName: "std_msgs/String" })];

        act(() => {
          mockContext.onRender!({ topics: newTopics }, jest.fn());
        });

        // Then
        expect(mockUnsubscribe).toHaveBeenCalled();
      });

      it("on unmount", async () => {
        // Given
        const customRendererInstance = createMockRenderer({
          schemaSubscriptions: new Map([
            [
              "tf2_msgs/TFMessage",
              [
                {
                  preload: true,
                },
              ],
            ],
          ]),
        });

        jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

        const mockContext = createPreloadingContext({
          onSubscribe: () => mockUnsubscribe,
        });

        const props = setup({}, mockContext);
        const topics = [
          RenderStateBuilder.topic({ name: "/tf", schemaName: "tf2_msgs/TFMessage" }),
        ];
        const { unmount } = render(<ThreeDeeRender {...props} />);
        await waitFor(() => {
          expect(customRendererInstance.setTopics).toBeDefined();
          expect(mockContext.onRender).toBeDefined();
        });

        // When
        act(() => {
          mockContext.onRender!(
            {
              topics,
            },
            jest.fn(),
          );
        });

        await waitFor(() => {
          expect(customRendererInstance.setTopics).toHaveBeenCalledWith(topics);
        });

        expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalledTimes(1);
        expect(mockUnsubscribe).not.toHaveBeenCalled();

        // When
        unmount();

        // Then
        expect(mockUnsubscribe).toHaveBeenCalled();
      });
    });

    it("trims messages to MAX_TRANSFORM_MESSAGES and keeps oldest", async () => {
      // Given
      const topicName = "/tf";
      const totalMessages = MAX_TRANSFORM_MESSAGES + 5;
      const messages = buildTfMessages({
        topic: topicName,
        count: totalMessages,
      });

      const topics = [
        RenderStateBuilder.topic({ name: topicName, schemaName: "tf2_msgs/TFMessage" }),
      ];

      const mockBatchIterator = {
        async *[Symbol.asyncIterator]() {
          yield messages;
        },
      };

      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        onSubscribe: (args: any) => {
          void args.onNewRangeIterator?.(mockBatchIterator);
        },
      });

      const props = setup({}, mockContext);

      // When
      render(<ThreeDeeRender {...props} />);

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!(
          {
            topics,
            currentFrame: [],
            currentTime: { sec: 100, nsec: 0 },
          },
          jest.fn(),
        );
      });

      await waitFor(
        () => {
          expect(customRendererInstance.handleAllFramesMessages).toHaveBeenCalled();
          const handleAllFrames = customRendererInstance.handleAllFramesMessages.mock.calls;
          // Get the last call which should have the actual messages
          const lastCall = handleAllFrames[handleAllFrames.length - 1];
          const trimmedMessages = lastCall?.[0];
          expect(trimmedMessages).toBeDefined();
          expect(trimmedMessages.length).toBeGreaterThan(0);
        },
        { timeout: 2000 },
      );

      const handleAllFrames = customRendererInstance.handleAllFramesMessages.mock.calls;
      const lastCall = handleAllFrames[handleAllFrames.length - 1];
      const trimmedMessages = lastCall?.[0];

      // Then
      expect(trimmedMessages).toHaveLength(MAX_TRANSFORM_MESSAGES);

      // Verify the FIRST (oldest) messages were kept
      expect(trimmedMessages[0].receiveTime).toEqual({ sec: 100, nsec: 0 });
      expect(trimmedMessages[MAX_TRANSFORM_MESSAGES - 1].receiveTime).toEqual({
        sec: 100,
        nsec: MAX_TRANSFORM_MESSAGES - 1,
      });
    });

    it("respects custom maxPreloadMessages configuration", async () => {
      // Given
      const customMaxMessages = 10;
      const totalMessages = customMaxMessages + 5;
      const topicName = "/tf";
      const messages = buildTfMessages({
        topic: topicName,
        count: totalMessages,
      });

      const topics = [
        RenderStateBuilder.topic({ name: topicName, schemaName: "tf2_msgs/TFMessage" }),
      ];

      const mockBatchIterator = {
        async *[Symbol.asyncIterator]() {
          yield messages;
        },
      };

      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        initialState: {
          scene: {
            transforms: {
              enablePreloading: true,
              maxPreloadMessages: customMaxMessages,
            },
          },
          topics: {
            "/tf": { visible: true },
          },
        },
        onSubscribe: (args: any) => {
          void args.onNewRangeIterator?.(mockBatchIterator);
        },
      });

      const props = setup({}, mockContext);

      // When
      render(<ThreeDeeRender {...props} />);

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!(
          {
            topics,
            currentFrame: [],
            currentTime: { sec: 100, nsec: 0 },
          },
          jest.fn(),
        );
      });

      await waitFor(
        () => {
          expect(customRendererInstance.handleAllFramesMessages).toHaveBeenCalled();
          const handleAllFrames = customRendererInstance.handleAllFramesMessages.mock.calls;
          const lastCall = handleAllFrames[handleAllFrames.length - 1];
          const trimmedMessages = lastCall?.[0];
          expect(trimmedMessages).toBeDefined();
          expect(trimmedMessages.length).toBeGreaterThan(0);
        },
        { timeout: 2000 },
      );

      const handleAllFrames = customRendererInstance.handleAllFramesMessages.mock.calls;
      const lastCall = handleAllFrames[handleAllFrames.length - 1];
      const trimmedMessages = lastCall?.[0];

      // Then
      expect(trimmedMessages).toHaveLength(customMaxMessages);
    });

    it("updates loading indicator during progressive loading", async () => {
      // Given
      const topicName = "/tf";

      const messages1 = buildTfMessages({
        topic: topicName,
        count: 5,
      });

      const messages2 = buildTfMessages({
        topic: topicName,
        count: 5,
        startNsec: 100,
      });

      const topics = [
        RenderStateBuilder.topic({ name: topicName, schemaName: "tf2_msgs/TFMessage" }),
      ];

      const mockBatchIterator = {
        async *[Symbol.asyncIterator]() {
          yield messages1;
          await new Promise((resolve) => setTimeout(resolve, 60)); // Wait for debounce
          yield messages2;
        },
      };

      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        initialState: {
          scene: {
            transforms: { enablePreloading: true },
            enableStats: true, // Enable stats to show loading indicator
          },
          topics: {
            [topicName]: { visible: true },
          },
        },
        onSubscribe: (args: any) => {
          void args.onNewRangeIterator?.(mockBatchIterator);
        },
      });

      const props = setup({}, mockContext);

      // When
      const { container } = render(<ThreeDeeRender {...props} />);

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!(
          {
            topics,
            currentFrame: [],
            currentTime: { sec: 100, nsec: 0 },
          },
          jest.fn(),
        );
      });

      // Then - Loading indicator should appear
      await waitFor(
        () => {
          const loadingElement = container.querySelector('[class*="loadingTransforms"]');
          expect(loadingElement).toBeInTheDocument();
        },
        { timeout: 2000 },
      );
    });

    it("clears allFrames when clearPreloadBuffer event is emitted", async () => {
      // Given
      const topicName = "/tf";
      const messages = buildTfMessages({
        topic: topicName,
        count: 100,
      });

      const topics = [
        RenderStateBuilder.topic({ name: topicName, schemaName: "tf2_msgs/TFMessage" }),
      ];

      const mockBatchIterator = {
        async *[Symbol.asyncIterator]() {
          yield messages;
        },
      };

      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        onSubscribe: (args: any) => {
          void args.onNewRangeIterator?.(mockBatchIterator);
        },
      });

      const props = setup({}, mockContext);

      // When
      render(<ThreeDeeRender {...props} />);

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!(
          {
            topics,
            currentFrame: [],
            currentTime: { sec: 100, nsec: 0 },
          },
          jest.fn(),
        );
      });

      // Wait for initial load
      await waitFor(
        () => {
          expect(customRendererInstance.handleAllFramesMessages).toHaveBeenCalled();
        },
        { timeout: 2000 },
      );

      // Reset the mock to track new calls
      customRendererInstance.handleAllFramesMessages.mockClear();
      (mockContext.unstable_subscribeMessageRange as jest.Mock).mockClear();

      // When - Emit clearPreloadBuffer event
      act(() => {
        customRendererInstance.emit("clearPreloadBuffer");
      });

      // Then - Should trigger reload
      await waitFor(
        () => {
          expect(mockContext.unstable_subscribeMessageRange).toHaveBeenCalled();
        },
        { timeout: 2000 },
      );
    });

    it("does not show loading indicator when render stats is disabled", async () => {
      // Given
      const topicName = "/tf";
      const messages = buildTfMessages({
        topic: topicName,
        count: 100,
      });

      const topics = [
        RenderStateBuilder.topic({ name: topicName, schemaName: "tf2_msgs/TFMessage" }),
      ];

      const mockBatchIterator = {
        async *[Symbol.asyncIterator]() {
          yield messages;
        },
      };

      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        initialState: {
          scene: {
            transforms: {
              enablePreloading: true,
            },
            enableStats: false, // Stats disabled
          },
          topics: {
            [topicName]: { visible: true },
          },
        },
        onSubscribe: (args: any) => {
          void args.onNewRangeIterator?.(mockBatchIterator);
        },
      });

      const props = setup({}, mockContext);

      // When
      const { container } = render(<ThreeDeeRender {...props} />);

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!(
          {
            topics,
            currentFrame: [],
            currentTime: { sec: 100, nsec: 0 },
          },
          jest.fn(),
        );
      });

      // Wait for preloading to complete
      await waitFor(
        () => {
          expect(customRendererInstance.handleAllFramesMessages).toHaveBeenCalled();
        },
        { timeout: 2000 },
      );

      // Then - Loading indicator should NOT appear (stats disabled)
      const loadingElement = container.querySelector('[class*="loadingTransforms"]');
      expect(loadingElement).not.toBeInTheDocument();
    });

    it("passes allFrames to handleSeek when seeking", async () => {
      // Given
      const topicName = "/tf";
      const messages = buildTfMessages({
        topic: topicName,
        count: 50,
      });

      const topics = [
        RenderStateBuilder.topic({ name: topicName, schemaName: "tf2_msgs/TFMessage" }),
      ];

      const mockBatchIterator = {
        async *[Symbol.asyncIterator]() {
          yield messages;
        },
      };

      const customRendererInstance = createMockRenderer({
        schemaSubscriptions: new Map([["tf2_msgs/TFMessage", [{ preload: true }]]]),
        currentTime: 0n,
      });

      jest.mocked(Renderer).mockImplementationOnce(() => customRendererInstance as any);

      const mockContext = createPreloadingContext({
        onSubscribe: (args: any) => {
          void args.onNewRangeIterator?.(mockBatchIterator);
        },
      });

      const props = setup({}, mockContext);

      // When
      render(<ThreeDeeRender {...props} />);

      await waitFor(() => {
        expect(customRendererInstance.setTopics).toBeDefined();
        expect(mockContext.onRender).toBeDefined();
      });

      act(() => {
        mockContext.onRender!(
          {
            topics,
            currentFrame: [],
            currentTime: { sec: 100, nsec: 0 },
          },
          jest.fn(),
        );
      });

      // Wait for initial load
      await waitFor(
        () => {
          expect(customRendererInstance.handleAllFramesMessages).toHaveBeenCalled();
        },
        { timeout: 2000 },
      );

      // When - Trigger seek
      act(() => {
        mockContext.onRender!(
          {
            topics,
            currentFrame: [],
            currentTime: { sec: 50, nsec: 0 },
            didSeek: true,
          },
          jest.fn(),
        );
      });

      // Then - handleSeek should be called with allFrames
      await waitFor(() => {
        expect(customRendererInstance.handleSeek).toHaveBeenCalledWith(
          expect.any(BigInt),
          expect.any(Array),
        );
        const seekCall = customRendererInstance.handleSeek.mock.calls[0];
        expect(seekCall?.[1]).toHaveLength(50);
      });
    });
  });
});
