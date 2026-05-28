// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import * as _ from "lodash-es";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLatest } from "react-use";
import { DeepPartial } from "ts-essentials";
import { useDebouncedCallback } from "use-debounce";

import Logger from "@lichtblick/log";
import { Time, toNanoSec, compare } from "@lichtblick/rostime";
import {
  Immutable,
  LayoutActions,
  MessageEvent,
  ParameterValue,
  RenderState,
  SettingsTreeAction,
  SettingsTreeNodes,
  Subscription,
  Topic,
  TopicStats,
} from "@lichtblick/suite";
import { AppSetting } from "@lichtblick/suite-base/AppSetting";
import {
  MVP_COVERAGE_PANEL_TYPE,
  MvpCoverageBlockedSurface,
  MvpCoverageSharedState,
} from "@lichtblick/suite-base/panels/MvpCoverage/sharedState";
import { useAnalytics } from "@lichtblick/suite-base/context/AnalyticsContext";
import { DEFAULT_SCENE_EXTENSION_CONFIG } from "@lichtblick/suite-base/panels/ThreeDeeRender/SceneExtensionConfig";
import {
  DEFAULT_FOLLOW_MODE,
  PANEL_STYLE,
  MAX_TRANSFORM_MESSAGES,
} from "@lichtblick/suite-base/panels/ThreeDeeRender/constants";
import ThemeProvider from "@lichtblick/suite-base/theme/ThemeProvider";

import type { IRenderer, ImageModeConfig, RendererConfig, RendererSubscription } from "./IRenderer";
import type { Path } from "./LayerErrors";
import type { PickedRenderable } from "./Picker";
import { SELECTED_ID_VARIABLE } from "./Renderable";
import { Renderer } from "./Renderer";
import { RendererContext, useRendererEvent, useRendererProperty } from "./RendererContext";
import { RendererOverlay } from "./RendererOverlay";
import { useStyles } from "./ThreeDeeRender.style";
import { CameraState, DEFAULT_CAMERA_STATE } from "./camera";
import {
  PublishRos1Datatypes,
  PublishRos2Datatypes,
  makePointMessage,
  makePoseEstimateMessage,
  makePoseMessage,
} from "./publish";
import type { LayerSettingsTransform } from "./renderables/FrameAxes";
import { PublishClickEventMap } from "./renderables/PublishClickTool";
import { DEFAULT_PUBLISH_SETTINGS } from "./renderables/PublishSettings";
import { Shared3DPanelState, ThreeDeeRenderProps } from "./types";

const log = Logger.getLogger(__filename);

type MvpComparisonSurface = {
  label: string;
  topics: readonly string[];
};

type MvpVisionSurfaceConfig = {
  label: string;
  imageTopic: string;
  calibrationTopic?: string;
};

const MVP_COMPARISON_SURFACE_TOPICS: readonly MvpComparisonSurface[] = [
  {
    label: "Comparison / Human",
    topics: [
      "/human/smplx/mesh",
      "/human/smplx/keypoints",
      "/human/mano/left/mesh",
      "/human/mano/right/mesh",
    ],
  },
  {
    label: "Comparison / Object",
    topics: ["/object/main/pose", "/object/main/mesh"],
  },
  {
    label: "Comparison / Robot",
    topics: ["/robot/dexhand/mesh", "/robot/eef/pose"],
  },
] as const;

const MVP_VISION_SURFACE_CONFIGS: readonly MvpVisionSurfaceConfig[] = [
  {
    label: "Vision / Fixed Camera",
    imageTopic: "/mvp/camera/fixed/compressed",
    calibrationTopic: "/mvp/camera/fixed/camera_info",
  },
  {
    label: "Vision / EgoView",
    imageTopic: "/mvp/camera/egoview/compressed",
  },
  {
    label: "Vision / Depth",
    imageTopic: "/mvp/camera/fixed/depth",
    calibrationTopic: "/mvp/camera/fixed/camera_info",
  },
] as const;

const SCENE_UPDATE_PRIMITIVE_KEYS = [
  "models",
  "cubes",
  "spheres",
  "cylinders",
  "lines",
  "triangles",
  "texts",
  "arrows",
] as const;

const MVP_COMPARISON_SCENE_UPDATE_TOPICS = new Set<string>([
  "/human/smplx/mesh",
  "/human/mano/left/mesh",
  "/human/mano/right/mesh",
  "/object/main/mesh",
  "/robot/dexhand/mesh",
]);

function describeBlockedSurface(surface: MvpCoverageBlockedSurface): string {
  const details: string[] = [];

  if (surface.missingTopics.length > 0) {
    details.push(`missing ${surface.missingTopics.join(", ")}`);
  }
  if (surface.invalidTopics.length > 0) {
    details.push(`invalid ${surface.invalidTopics.join(", ")}`);
  }
  if (surface.emptyTopics.length > 0) {
    details.push(`empty ${surface.emptyTopics.join(", ")}`);
  }

  return details.join(" · ");
}

function describeCriticalWarning(args: { label: string; reason: string }): string {
  return `${args.label}: ${args.reason}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != undefined && typeof value === "object" && !Array.isArray(value);
}

function getRecordArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isRecord);
}

function getByteLength(value: unknown): number {
  if (value instanceof Uint8Array) {
    return value.length;
  }
  if (Array.isArray(value)) {
    return value.length;
  }
  return 0;
}

function isComparisonSceneUpdateTopic(topicName: string): boolean {
  return MVP_COMPARISON_SCENE_UPDATE_TOPICS.has(topicName);
}

function getSceneUpdateRuntimeWarnings(message: Record<string, unknown>): string[] {
  const entities = getRecordArray(message.entities);
  if (entities.length === 0) {
    return ["no scene entities in latest update"];
  }

  let emptyGeometryCount = 0;
  let emptyModelResourceCount = 0;

  for (const entity of entities) {
    let entityPrimitiveCount = 0;

    for (const key of SCENE_UPDATE_PRIMITIVE_KEYS) {
      const values = getRecordArray(entity[key]);
      entityPrimitiveCount += values.length;

      if (key === "models") {
        for (const model of values) {
          const url = typeof model.url === "string" ? model.url : "";
          const dataLength = getByteLength(model.data);
          if (url.length === 0 && dataLength === 0) {
            emptyModelResourceCount += 1;
          }
        }
      }
    }

    if (entityPrimitiveCount === 0) {
      emptyGeometryCount += 1;
    }
  }

  const warnings: string[] = [];
  if (emptyGeometryCount > 0) {
    warnings.push(
      emptyGeometryCount === entities.length
        ? "no geometry primitives in latest update"
        : `${emptyGeometryCount} entities have no geometry primitives`,
    );
  }
  if (emptyModelResourceCount > 0) {
    warnings.push(`${emptyModelResourceCount} model resources are empty`);
  }
  return warnings;
}

function getComparisonSurfaceLabel(
  configTopics: Readonly<Record<string, { visible?: boolean } | undefined>>,
): string | undefined {
  const visibleTopics = Object.entries(configTopics)
    .filter(([, topicConfig]) => topicConfig?.visible === true)
    .map(([topic]) => topic);

  if (visibleTopics.length === 0) {
    return undefined;
  }

  for (const surface of MVP_COMPARISON_SURFACE_TOPICS) {
    if (
      visibleTopics.some((topic) => surface.topics.includes(topic)) &&
      visibleTopics.every((topic) => surface.topics.includes(topic))
    ) {
      return surface.label;
    }
  }

  return undefined;
}

function getVisionSurfaceLabel(args: {
  imageTopic?: string;
  calibrationTopic?: string;
}): string | undefined {
  for (const surface of MVP_VISION_SURFACE_CONFIGS) {
    if (surface.imageTopic !== args.imageTopic) {
      continue;
    }
    if (surface.calibrationTopic && surface.calibrationTopic !== args.calibrationTopic) {
      continue;
    }
    return surface.label;
  }

  return undefined;
}

function getThreeDeeSharedState(
  sharedPanelState: Record<string, unknown> | undefined,
): Shared3DPanelState | undefined {
  if (!sharedPanelState) {
    return undefined;
  }

  if (
    "syncedCamera" in sharedPanelState ||
    "comparisonSceneRuntimeWarningsByTopic" in sharedPanelState
  ) {
    return sharedPanelState as Shared3DPanelState;
  }

  return sharedPanelState["3D"] as Shared3DPanelState | undefined;
}

function getSharedMvpCoverageState(
  sharedPanelState: Record<string, unknown> | undefined,
): MvpCoverageSharedState | undefined {
  return sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;
}

/**
 * A panel that renders a 3D scene. This is a thin wrapper around a `Renderer` instance.
 */
export function ThreeDeeRender(props: Readonly<ThreeDeeRenderProps>): React.JSX.Element {
  const {
    context,
    interfaceMode,
    testOptions,
    customSceneExtensions,
    customCameraModels,
    enqueueSnackbarFromParent,
    logError,
  } = props;
  const {
    initialState,
    saveState,
    unstable_fetchAsset: fetchAsset,
    unstable_setMessagePathDropConfig: setMessagePathDropConfig,
  } = context;
  const analytics = useAnalytics();
  const { classes } = useStyles();

  // Load and save the persisted panel configuration
  const [config, setConfig] = useState<Immutable<RendererConfig>>(() => {
    const partialConfig = initialState as DeepPartial<RendererConfig> | undefined;

    // Initialize the camera from default settings overlaid with persisted settings
    const cameraState: CameraState = _.merge(
      _.cloneDeep(DEFAULT_CAMERA_STATE),
      partialConfig?.cameraState,
    );
    const publish = _.merge(_.cloneDeep(DEFAULT_PUBLISH_SETTINGS), partialConfig?.publish);

    const transforms = (partialConfig?.transforms ?? {}) as Record<
      string,
      Partial<LayerSettingsTransform>
    >;

    return {
      cameraState,
      followMode: partialConfig?.followMode ?? DEFAULT_FOLLOW_MODE,
      followTf: partialConfig?.followTf,
      scene: partialConfig?.scene ?? {},
      transforms,
      topics: partialConfig?.topics ?? {},
      layers: partialConfig?.layers ?? {},
      publish,
      // deep partial on config, makes gradient tuple type [string | undefined, string | undefined]
      // which is incompatible with `Partial<ColorModeSettings>`
      imageMode: (partialConfig?.imageMode ?? {}) as Partial<ImageModeConfig>,
    };
  });
  const configRef = useLatest(config);
  const { cameraState } = config;
  const backgroundColor = config.scene.backgroundColor;

  const [canvas, setCanvas] = useState<HTMLCanvasElement | ReactNull>(ReactNull);
  const [renderer, setRenderer] = useState<IRenderer | undefined>(undefined);
  const rendererRef = useRef<IRenderer | undefined>(undefined);

  const displayTemporaryError = useCallback(
    (errorString: string) => {
      if (enqueueSnackbarFromParent) {
        enqueueSnackbarFromParent(errorString, "error");
      }
    },
    [enqueueSnackbarFromParent],
  );

  useEffect(() => {
    const newRenderer = canvas
      ? new Renderer({
          canvas,
          config: configRef.current,
          interfaceMode,
          fetchAsset,
          sceneExtensionConfig: _.merge(
            {},
            DEFAULT_SCENE_EXTENSION_CONFIG,
            customSceneExtensions ?? {},
          ),
          displayTemporaryError,
          testOptions,
          customCameraModels,
        })
      : undefined;
    setRenderer(newRenderer);
    rendererRef.current = newRenderer;
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = undefined;
    };
  }, [
    canvas,
    configRef,
    config.scene.transforms?.enablePreloading,
    customSceneExtensions,
    customCameraModels,
    interfaceMode,
    fetchAsset,
    testOptions,
    displayTemporaryError,
  ]);

  useEffect(() => {
    renderer?.setCustomCameraModels(customCameraModels);
  }, [renderer, customCameraModels]);

  useEffect(() => {
    if (renderer) {
      renderer.setAnalytics(analytics);
    }
  }, [renderer, analytics]);

  useEffect(() => {
    setMessagePathDropConfig(
      renderer
        ? {
            getDropStatus: renderer.getDropStatus,
            handleDrop: renderer.handleDrop,
          }
        : undefined,
    );
  }, [setMessagePathDropConfig, renderer]);

  const [colorScheme, setColorScheme] = useState<"dark" | "light" | undefined>();
  const [timezone, setTimezone] = useState<string | undefined>();
  const [topics, setTopics] = useState<ReadonlyArray<Topic> | undefined>();
  const [topicStats, setTopicStats] = useState<ReadonlyMap<string, TopicStats> | undefined>();
  const [parameters, setParameters] = useState<
    Immutable<Map<string, ParameterValue>> | undefined
  >();
  const [currentFrameMessages, setCurrentFrameMessages] = useState<
    ReadonlyArray<MessageEvent> | undefined
  >();
  const [currentTime, setCurrentTime] = useState<Time | undefined>();
  const [didSeek, setDidSeek] = useState<boolean>(false);
  const [sharedPanelState, setSharedPanelState] = useState<Record<string, unknown> | undefined>();
  const [allFrames, setAllFrames] = useState<readonly MessageEvent[] | undefined>(undefined);
  const [isLoadingTransforms, setIsLoadingTransforms] = useState<boolean>(false);
  const [loadedTransformCount, setLoadedTransformCount] = useState<number>(0);
  const [reloadPreloadTrigger, setReloadPreloadTrigger] = useState<number>(0);

  const renderRef = useRef({ needsRender: false });
  const [renderDone, setRenderDone] = useState<(() => void) | undefined>();

  const schemaSubscriptions = useRendererProperty(
    "schemaSubscriptions",
    "schemaSubscriptionsChanged",
    () => new Map(),
    renderer,
  );
  const topicSubscriptions = useRendererProperty(
    "topicSubscriptions",
    "topicSubscriptionsChanged",
    () => new Map(),
    renderer,
  );
  const threeDeeSharedState = useMemo(() => getThreeDeeSharedState(sharedPanelState), [sharedPanelState]);
  const syncedThreeDeeState = threeDeeSharedState?.syncedCamera;
  const mvpCoverageState = useMemo(() => getSharedMvpCoverageState(sharedPanelState), [sharedPanelState]);
  const comparisonSurfaceLabel = useMemo(() => getComparisonSurfaceLabel(config.topics), [config.topics]);
  const blockedComparisonSurface = useMemo(
    () =>
      comparisonSurfaceLabel
        ? mvpCoverageState?.blockedSurfaces?.find((surface) => surface.label === comparisonSurfaceLabel)
        : undefined,
    [comparisonSurfaceLabel, mvpCoverageState?.blockedSurfaces],
  );
  const visionSurfaceLabel = useMemo(
    () =>
      getVisionSurfaceLabel({
        imageTopic: config.imageMode.imageTopic,
        calibrationTopic: config.imageMode.calibrationTopic,
      }),
    [config.imageMode.calibrationTopic, config.imageMode.imageTopic],
  );
  const blockedVisionSurface = useMemo(
    () =>
      visionSurfaceLabel
        ? mvpCoverageState?.blockedVisionSurfaces?.find((surface) => surface.label === visionSurfaceLabel)
        : undefined,
    [mvpCoverageState?.blockedVisionSurfaces, visionSurfaceLabel],
  );
  const criticalSyncRiskLines = useMemo(() => {
    const warnings = mvpCoverageState?.criticalWarnings ?? [];
    return warnings.map((warning) => describeCriticalWarning(warning));
  }, [mvpCoverageState?.criticalWarnings]);
  const showCriticalSyncRiskBanner =
    (interfaceMode === "3d" || interfaceMode === "image") && criticalSyncRiskLines.length > 0;
  const visibleComparisonSceneUpdateTopics = useMemo(
    () =>
      Object.entries(config.topics)
        .filter(
          ([topic, topicConfig]) =>
            topicConfig?.visible === true && isComparisonSceneUpdateTopic(topic),
        )
        .map(([topic]) => topic),
    [config.topics],
  );
  const [comparisonScenePayloadWarningsByTopic, setComparisonScenePayloadWarningsByTopic] =
    useState<Record<string, string[]>>({});
  const [comparisonSceneLayerWarningsByTopic, setComparisonSceneLayerWarningsByTopic] =
    useState<Record<string, string[]>>({});
  const comparisonSceneRuntimeWarningsByTopic = useMemo(() => {
    const nextState: Record<string, string[]> = {};

    for (const topic of visibleComparisonSceneUpdateTopics) {
      const warnings = Array.from(
        new Set([
          ...(comparisonScenePayloadWarningsByTopic[topic] ?? []),
          ...(comparisonSceneLayerWarningsByTopic[topic] ?? []),
        ]),
      );

      if (warnings.length > 0) {
        nextState[topic] = warnings;
      }
    }

    return nextState;
  }, [
    comparisonSceneLayerWarningsByTopic,
    comparisonScenePayloadWarningsByTopic,
    visibleComparisonSceneUpdateTopics,
  ]);
  const comparisonRuntimeWarningLines = useMemo(() => {
    if (!comparisonSurfaceLabel) {
      return [];
    }

    return visibleComparisonSceneUpdateTopics.flatMap((topic) =>
      (comparisonSceneRuntimeWarningsByTopic[topic] ?? []).map((warning) => `${topic}: ${warning}`),
    );
  }, [
    comparisonSceneRuntimeWarningsByTopic,
    comparisonSurfaceLabel,
    visibleComparisonSceneUpdateTopics,
  ]);
  const showComparisonRuntimeWarningBanner =
    interfaceMode === "3d" &&
    !showCriticalSyncRiskBanner &&
    blockedComparisonSurface == undefined &&
    comparisonRuntimeWarningLines.length > 0;
  const publishedThreeDeeSharedState = useMemo<Shared3DPanelState>(() => {
    const nextState: Shared3DPanelState = {};

    if (config.scene.syncCamera === true) {
      nextState.syncedCamera = {
        cameraState,
        followMode: config.followMode,
        followTf: renderer?.followFrameId,
      };
    }

    if (Object.keys(comparisonSceneRuntimeWarningsByTopic).length > 0) {
      nextState.comparisonSceneRuntimeWarningsByTopic = comparisonSceneRuntimeWarningsByTopic;
    }

    return nextState;
  }, [
    cameraState,
    comparisonSceneRuntimeWarningsByTopic,
    config.followMode,
    config.scene.syncCamera,
    renderer?.followFrameId,
  ]);

  // Config cameraState
  useEffect(() => {
    const listener = () => {
      if (renderer) {
        const newCameraState = renderer.getCameraState();
        if (!newCameraState) {
          return;
        }
        // This needs to be before `setConfig` otherwise flickering will occur during
        // non-follow mode playback
        renderer.setCameraState(newCameraState);
        setConfig((prevConfig) => ({ ...prevConfig, cameraState: newCameraState }));
      }
    };
    renderer?.addListener("cameraMove", listener);
    return () => void renderer?.removeListener("cameraMove", listener);
  }, [renderer]);

  // Handle user changes in the settings sidebar
  const actionHandler = useCallback(
    (action: SettingsTreeAction) => {
      if (renderer) {
        const initialCameraState = renderer.getCameraState();
        renderer.settings.handleAction(action);
        const updatedCameraState = renderer.getCameraState();
        if (updatedCameraState !== initialCameraState && updatedCameraState) {
          setConfig((prevConfig) => ({
            ...prevConfig,
            cameraState: updatedCameraState,
          }));
        }
      }
    },
    [renderer],
  );

  useEffect(() => {
    context.setSharedPanelState(publishedThreeDeeSharedState);
  }, [context, publishedThreeDeeSharedState]);

  // Maintain the settings tree
  const [settingsTree, setSettingsTree] = useState<SettingsTreeNodes | undefined>(undefined);
  const updateSettingsTree = useCallback((curRenderer: IRenderer) => {
    setSettingsTree(curRenderer.settings.tree());
  }, []);
  useRendererEvent("settingsTreeChange", updateSettingsTree, renderer);

  // Save the panel configuration when it changes
  const updateConfig = useCallback((curRenderer: IRenderer) => {
    setConfig(curRenderer.config);
  }, []);
  useRendererEvent("configChange", updateConfig, renderer);

  // Write to a global variable when the current selection changes
  const updateSelectedRenderable = useCallback(
    (selection: PickedRenderable | undefined) => {
      const id = selection?.renderable.idFromMessage();
      const customVariable = selection?.renderable.selectedIdVariable();
      if (customVariable) {
        context.setVariable(customVariable, id);
      }
      context.setVariable(SELECTED_ID_VARIABLE, id);
    },
    [context],
  );
  useRendererEvent("selectedRenderable", updateSelectedRenderable, renderer);

  // Clear preloaded buffer when action button is clicked
  const handleClearPreloadBuffer = useCallback(() => {
    setAllFrames([]);
    setLoadedTransformCount(0);
    setIsLoadingTransforms(false);
    // Trigger reload by incrementing the trigger
    setReloadPreloadTrigger((prev) => prev + 1);
  }, []);
  useRendererEvent("clearPreloadBuffer", handleClearPreloadBuffer, renderer);

  // Log LayerErrors to PanelLogs
  const handleLayerErrorUpdate = useCallback(
    (path: Path, _errorId: string, errorMessage: string) => {
      if (logError != undefined) {
        const pathString = path.join(" > ");
        const fullMessage = `[${pathString}] ${errorMessage}`;
        logError(fullMessage);
      }
    },
    [logError],
  );

  // Subscribe to LayerErrors events
  useEffect(() => {
    if (!renderer?.settings.errors) {
      return;
    }

    const errors = renderer.settings.errors;
    errors.on("update", handleLayerErrorUpdate);

    return () => {
      errors.off("update", handleLayerErrorUpdate);
    };
  }, [renderer, handleLayerErrorUpdate]);

  const [focusedSettingsPath, setFocusedSettingsPath] = useState<undefined | readonly string[]>();

  const onShowTopicSettings = useCallback((topic: string) => {
    setFocusedSettingsPath(["topics", topic]);
  }, []);

  // Rebuild the settings sidebar tree as needed
  useEffect(() => {
    context.updatePanelSettingsEditor({
      actionHandler,
      enableFilter: true,
      focusedPath: focusedSettingsPath,
      nodes: settingsTree ?? {},
    });
  }, [actionHandler, context, focusedSettingsPath, settingsTree]);

  // Update the renderer's reference to `config` when it changes. Note that this does *not*
  // automatically update the settings tree.
  useEffect(() => {
    if (renderer) {
      renderer.config = config;
      renderRef.current.needsRender = true;
    }
  }, [config, renderer]);

  // Update the renderer's reference to `topics` when it changes
  useEffect(() => {
    if (renderer) {
      renderer.setTopics(topics);
      renderRef.current.needsRender = true;
    }
  }, [topics, renderer]);

  useEffect(() => {
    if (renderer) {
      renderer.setTopicStats(topicStats);
      renderRef.current.needsRender = true;
    }
  }, [topicStats, renderer]);

  // Tell the renderer if we are connected to a ROS data source
  useEffect(() => {
    if (renderer) {
      renderer.ros = context.dataSourceProfile === "ros1" || context.dataSourceProfile === "ros2";
    }
  }, [context.dataSourceProfile, renderer]);

  // Save panel settings whenever they change
  const throttledSave = useDebouncedCallback(
    (newConfig: Immutable<RendererConfig>) => {
      saveState(newConfig);
    },
    100,
    { leading: false, trailing: true, maxWait: 1000 },
  );

  useEffect(() => {
    throttledSave(config);
  }, [config, throttledSave]);

  // Keep default panel title up to date with selected image topic in image mode
  useEffect(() => {
    if (interfaceMode === "image") {
      context.setDefaultPanelTitle(config.imageMode.imageTopic);
    }
  }, [interfaceMode, context, config.imageMode.imageTopic]);

  // Build a list of topics to subscribe to
  const [topicsToSubscribe, setTopicsToSubscribe] = useState<Subscription[] | undefined>(undefined);

  const prevFilteredTopics = useRef<Subscription[]>([]);

  // Only update when the list of topics to preload changes
  // Reduce amount of calls to useLayoutEffect below
  const transformTopicsToPreload = useMemo(() => {
    if (!topicsToSubscribe) {
      return [];
    }

    const filteredTopics = topicsToSubscribe.filter((sub) => sub.preload === true);

    // Manual comparison for better performance than lodash.isEqual
    const areTopicsEqual = (current: Subscription[], filtered: Subscription[]): boolean => {
      if (current.length !== filtered.length) {
        return false;
      }
      for (let i = 0; i < current.length; i++) {
        const currentSub = current[i];
        const filteredSub = filtered[i];
        if (!currentSub || !filteredSub) {
          continue;
        }
        if (currentSub.topic !== filteredSub.topic) {
          return false;
        }
        if (currentSub.convertTo !== filteredSub.convertTo) {
          return false;
        }
      }
      return true;
    };

    if (areTopicsEqual(prevFilteredTopics.current, filteredTopics)) {
      return prevFilteredTopics.current;
    }

    prevFilteredTopics.current = filteredTopics;
    return filteredTopics;
  }, [topicsToSubscribe]);

  // Subscribe to eligible and enabled topics for range messages
  useLayoutEffect(() => {
    const transformTopics = transformTopicsToPreload;
    const isPreloadingEnabled = config.scene.transforms?.enablePreloading === true;
    const maxMessages: number =
      config.scene.transforms?.maxPreloadMessages ?? MAX_TRANSFORM_MESSAGES;

    // Exit if preloading is disabled
    if (!isPreloadingEnabled || transformTopics.length === 0) {
      setAllFrames([]);
      setIsLoadingTransforms(false);
      setLoadedTransformCount(0);
      return;
    }

    setIsLoadingTransforms(true);
    setLoadedTransformCount(0);

    const messageBuffer: MessageEvent[] = [];
    const unsubscriptions: (() => void)[] = [];
    const subscriptionPromises: Promise<void>[] = [];

    // Use ref to avoid closure issues in async loop
    const lastUpdateTimeRef = { current: 0 };
    const UPDATE_DEBOUNCE_MS = 50; // Update UI every 50ms during loading

    const updateAllFrames = (options?: { isComplete?: boolean }) => {
      if (messageBuffer.length === 0) {
        setIsLoadingTransforms(false);
        return;
      }

      // Sort and trim messages
      messageBuffer.sort((a, b) => compare(a.receiveTime, b.receiveTime));
      const trimmedMessages =
        messageBuffer.length > maxMessages ? messageBuffer.slice(0, maxMessages) : messageBuffer;

      setAllFrames([...trimmedMessages]);
      setLoadedTransformCount(trimmedMessages.length);
      setIsLoadingTransforms(options?.isComplete !== true);
    };

    for (const topic of transformTopics) {
      const promise = new Promise<void>((resolve) => {
        const unsubscribe = context.unstable_subscribeMessageRange({
          topic: topic.topic,
          convertTo: topic.convertTo,
          onNewRangeIterator: async (batchIterator) => {
            for await (const batch of batchIterator) {
              if (batch.length > 0) {
                messageBuffer.push(...batch);

                // Progressive update: update UI periodically during loading
                const now = Date.now();
                if (now - lastUpdateTimeRef.current > UPDATE_DEBOUNCE_MS) {
                  updateAllFrames();
                  lastUpdateTimeRef.current = now;
                }
              }
            }
            resolve();
          },
        });
        unsubscriptions.push(unsubscribe);
      });
      subscriptionPromises.push(promise);
    }

    // Final update after all topics complete
    void Promise.all(subscriptionPromises).then(() => {
      updateAllFrames({ isComplete: true });
    });

    return () => {
      for (const unsubscribe of unsubscriptions) {
        unsubscribe();
      }
    };
    // in this case context is static, we're just using it to subscribe
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    config.scene.transforms?.enablePreloading,
    config.scene.transforms?.maxPreloadMessages,
    transformTopicsToPreload,
    reloadPreloadTrigger,
  ]);

  // Establish a connection to the message pipeline with context.watch and context.onRender
  useLayoutEffect(() => {
    context.onRender = (renderState: Immutable<RenderState>, done) => {
      if (renderState.currentTime) {
        setCurrentTime(renderState.currentTime);
      }

      // Check if didSeek is set to true to reset the preloadedMessageTime and
      // trigger a state flush in Renderer
      if (renderState.didSeek === true) {
        setDidSeek(true);
      }

      // Set the done callback into a state variable to trigger a re-render
      setRenderDone(() => done);

      // Keep UI elements and the renderer aware of the current color scheme
      setColorScheme(renderState.colorScheme);
      if (renderState.appSettings) {
        const tz = renderState.appSettings.get(AppSetting.TIMEZONE);
        setTimezone(typeof tz === "string" ? tz : undefined);
      }

      // We may have new topics - since we are also watching for messages in
      // the current frame, topics may not have changed
      setTopics(renderState.topics);
      setTopicStats(renderState.topicStats);

      setSharedPanelState(renderState.sharedPanelState as Shared3DPanelState);

      // Watch for any changes in the map of observed parameters
      setParameters(renderState.parameters);

      // currentFrame has messages on subscribed topics since the last render call
      setCurrentFrameMessages(renderState.currentFrame);
    };

    context.watch("colorScheme");
    context.watch("currentFrame");
    context.watch("currentTime");
    context.watch("didSeek");
    context.watch("parameters");
    context.watch("sharedPanelState");
    context.watch("topics");
    context.watch("topicStats");
    context.watch("appSettings");
    context.subscribeAppSettings([AppSetting.TIMEZONE]);
  }, [context, renderer]);

  useEffect(() => {
    if (!topics) {
      setTopicsToSubscribe(undefined);
      return;
    }

    const newSubscriptions: Subscription[] = [];

    const addSubscription = (
      topic: Topic,
      rendererSubscription: RendererSubscription,
      convertTo?: string,
    ) => {
      let shouldSubscribe = rendererSubscription.shouldSubscribe?.(topic.name);
      if (shouldSubscribe == undefined) {
        if (config.topics[topic.name]?.visible === true) {
          shouldSubscribe = true;
        } else if (config.imageMode.annotations?.[topic.name]?.visible === true) {
          shouldSubscribe = true;
        } else {
          shouldSubscribe = false;
        }
      }
      if (shouldSubscribe) {
        const sampling =
          rendererSubscription.preload === true
            ? undefined
            : { mode: "latest-per-render-tick" as const };
        newSubscriptions.push({
          topic: topic.name,
          preload: rendererSubscription.preload,
          convertTo,
          sampling,
        });
      }
    };

    for (const topic of topics) {
      for (const rendererSubscription of topicSubscriptions.get(topic.name) ?? []) {
        addSubscription(topic, rendererSubscription);
      }
      for (const rendererSubscription of schemaSubscriptions.get(topic.schemaName) ?? []) {
        addSubscription(topic, rendererSubscription);
      }
      for (const schemaName of topic.convertibleTo ?? []) {
        for (const rendererSubscription of schemaSubscriptions.get(schemaName) ?? []) {
          addSubscription(topic, rendererSubscription, schemaName);
        }
      }
    }

    // Sort the list to make comparisons stable
    newSubscriptions.sort((a, b) => a.topic.localeCompare(b.topic));
    setTopicsToSubscribe((prev) => (_.isEqual(prev, newSubscriptions) ? prev : newSubscriptions));
  }, [
    topics,
    config.topics,
    // Need to update subscriptions when imagemode topics change
    // shouldSubscribe values will be re-evaluated
    config.imageMode.calibrationTopic,
    config.imageMode.imageTopic,
    schemaSubscriptions,
    topicSubscriptions,
    config.imageMode.annotations,
    // Need to update subscriptions when layers change as URDF layers might subscribe to topics
    // shouldSubscribe values will be re-evaluated
    config.layers,
  ]);

  // Notify the extension context when our subscription list changes
  useEffect(() => {
    if (!topicsToSubscribe) {
      return;
    }
    log.debug(`Subscribing to [${topicsToSubscribe.map((t) => JSON.stringify(t)).join(", ")}]`);
    context.subscribe(topicsToSubscribe);
  }, [context, topicsToSubscribe]);

  // Keep the renderer parameters up to date
  useEffect(() => {
    if (renderer) {
      renderer.setParameters(parameters);
    }
  }, [parameters, renderer]);

  // Keep the renderer currentTime up to date and handle seeking
  useEffect(() => {
    const newTimeNs = currentTime ? toNanoSec(currentTime) : undefined;

    /*
     * NOTE AROUND SEEK HANDLING
     * Seeking MUST be handled even if there is no change in current time.  When there is a subscription
     * change while paused, the player goes into `seek-backfill` which sets didSeek to true.
     *
     * We cannot early return here when there is no change in current time due to that, otherwise it would
     * handle seek next time the current time changes and clear the backfilled messages and transforms.
     */
    if (!renderer || newTimeNs == undefined) {
      return;
    }
    const oldTimeNs = renderer.currentTime;

    renderer.setCurrentTime(newTimeNs);
    if (didSeek) {
      renderer.handleSeek(oldTimeNs, allFrames);
      setDidSeek(false);
    }
  }, [currentTime, renderer, didSeek, allFrames]);

  // Keep the renderer colorScheme and backgroundColor up to date
  useEffect(() => {
    if (colorScheme && renderer) {
      renderer.setColorScheme(colorScheme, backgroundColor);
      renderRef.current.needsRender = true;
    }
  }, [backgroundColor, colorScheme, renderer]);

  // Handle preloaded messages and render a frame if new messages are available
  // Should be called before `messages` is handled
  useEffect(() => {
    // we want didseek to be handled by the renderer first so that transforms aren't cleared after the cursor has been brought up
    if (!renderer || !currentTime) {
      return;
    }
    const newMessagesHandled = renderer.handleAllFramesMessages(allFrames);
    if (newMessagesHandled) {
      renderRef.current.needsRender = true;
    }
  }, [renderer, currentTime, allFrames]);

  // Handle messages and render a frame if new messages are available
  useEffect(() => {
    if (!renderer || !currentFrameMessages) {
      return;
    }

    for (const message of currentFrameMessages) {
      renderer.addMessageEvent(message);
    }

    renderRef.current.needsRender = true;
  }, [currentFrameMessages, renderer]);

  useEffect(() => {
    setComparisonScenePayloadWarningsByTopic((prev) => {
      const nextEntries = Object.fromEntries(
        Object.entries(prev).filter(([topic]) => visibleComparisonSceneUpdateTopics.includes(topic)),
      );
      return _.isEqual(prev, nextEntries) ? prev : nextEntries;
    });
    setComparisonSceneLayerWarningsByTopic((prev) => {
      const nextEntries = Object.fromEntries(
        Object.entries(prev).filter(([topic]) => visibleComparisonSceneUpdateTopics.includes(topic)),
      );
      return _.isEqual(prev, nextEntries) ? prev : nextEntries;
    });
  }, [visibleComparisonSceneUpdateTopics]);

  useEffect(() => {
    if (!currentFrameMessages) {
      return;
    }

    setComparisonScenePayloadWarningsByTopic((prev) => {
      let nextState = prev;

      for (const message of currentFrameMessages) {
        if (!visibleComparisonSceneUpdateTopics.includes(message.topic)) {
          continue;
        }
        if (!isRecord(message.message)) {
          continue;
        }

        const warnings = getSceneUpdateRuntimeWarnings(message.message);
        const currentWarnings = nextState[message.topic] ?? [];
        if (_.isEqual(currentWarnings, warnings)) {
          continue;
        }

        if (nextState === prev) {
          nextState = { ...prev };
        }

        if (warnings.length === 0) {
          delete nextState[message.topic];
        } else {
          nextState[message.topic] = warnings;
        }
      }

      if (nextState !== prev) {
        for (const topic of Object.keys(nextState)) {
          if (!visibleComparisonSceneUpdateTopics.includes(topic)) {
            delete nextState[topic];
          }
        }
      }

      return nextState;
    });
  }, [currentFrameMessages, visibleComparisonSceneUpdateTopics]);

  const updateComparisonSceneLayerWarnings = useCallback(() => {
    if (!renderer?.settings.errors?.errors) {
      setComparisonSceneLayerWarningsByTopic((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }

    const nextState: Record<string, string[]> = {};
    for (const topic of visibleComparisonSceneUpdateTopics) {
      const aggregatedError = renderer.settings.errors.errors.aggregatedErrorAtPath(["topics", topic]);
      if (!aggregatedError) {
        continue;
      }

      const warnings = aggregatedError
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      if (warnings.length > 0) {
        nextState[topic] = warnings;
      }
    }

    setComparisonSceneLayerWarningsByTopic((prev) => (_.isEqual(prev, nextState) ? prev : nextState));
  }, [renderer, visibleComparisonSceneUpdateTopics]);

  useEffect(() => {
    updateComparisonSceneLayerWarnings();
  }, [updateComparisonSceneLayerWarnings]);

  useEffect(() => {
    if (!renderer?.settings.errors) {
      return;
    }

    const errors = renderer.settings.errors;
    errors.on("update", updateComparisonSceneLayerWarnings);
    errors.on("remove", updateComparisonSceneLayerWarnings);
    errors.on("clear", updateComparisonSceneLayerWarnings);

    return () => {
      errors.off("update", updateComparisonSceneLayerWarnings);
      errors.off("remove", updateComparisonSceneLayerWarnings);
      errors.off("clear", updateComparisonSceneLayerWarnings);
    };
  }, [renderer, updateComparisonSceneLayerWarnings]);

  useEffect(() => {
    if (!didSeek) {
      return;
    }

    setComparisonScenePayloadWarningsByTopic((prev) =>
      Object.keys(prev).length === 0 ? prev : {},
    );
    setComparisonSceneLayerWarningsByTopic((prev) =>
      Object.keys(prev).length === 0 ? prev : {},
    );
  }, [didSeek]);

  // Update the renderer when the camera moves
  useEffect(() => {
    if (!_.isEqual(cameraState, renderer?.getCameraState())) {
      renderer?.setCameraState(cameraState);
      renderRef.current.needsRender = true;
    }
  }, [cameraState, renderer]);

  // Sync camera with shared state, if enabled.
  useEffect(() => {
    if (!renderer || syncedThreeDeeState == undefined || config.scene.syncCamera !== true) {
      return;
    }

    if (syncedThreeDeeState.followMode !== config.followMode) {
      renderer.setCameraSyncError(
        `Follow mode must be ${syncedThreeDeeState.followMode} to sync camera.`,
      );
    } else if (syncedThreeDeeState.followTf !== renderer.followFrameId) {
      renderer.setCameraSyncError(
        `Display frame must be ${syncedThreeDeeState.followTf} to sync camera.`,
      );
    } else {
      const newCameraState = syncedThreeDeeState.cameraState;
      renderer.setCameraState(newCameraState);
      renderRef.current.needsRender = true;
      setConfig((prevConfig) => ({
        ...prevConfig,
        cameraState: newCameraState,
      }));
      renderer.setCameraSyncError(undefined);
    }
  }, [
    config.scene.syncCamera,
    config.followMode,
    renderer,
    renderer?.followFrameId,
    syncedThreeDeeState,
  ]);

  // Render a new frame if requested
  useEffect(() => {
    if (renderer && renderRef.current.needsRender) {
      renderer.animationFrame();
      renderRef.current.needsRender = false;
    }
  });

  // Invoke the done callback once the render is complete
  useEffect(() => {
    renderDone?.();
  }, [renderDone]);

  // Create a useCallback wrapper for adding a new panel to the layout, used to open the
  // "Raw Messages" panel from the object inspector
  const addPanel = useCallback(
    (params: Parameters<LayoutActions["addPanel"]>[0]) => {
      context.layout.addPanel(params);
    },
    [context.layout],
  );

  const [measureActive, setMeasureActive] = useState(false);
  useEffect(() => {
    const onStart = () => {
      setMeasureActive(true);
    };
    const onEnd = () => {
      setMeasureActive(false);
    };
    renderer?.measurementTool.addEventListener("foxglove.measure-start", onStart);
    renderer?.measurementTool.addEventListener("foxglove.measure-end", onEnd);
    return () => {
      renderer?.measurementTool.removeEventListener("foxglove.measure-start", onStart);
      renderer?.measurementTool.removeEventListener("foxglove.measure-end", onEnd);
    };
  }, [renderer?.measurementTool]);

  const onClickMeasure = useCallback(() => {
    if (measureActive) {
      renderer?.measurementTool.stopMeasuring();
    } else {
      renderer?.measurementTool.startMeasuring();
      renderer?.publishClickTool.stop();
    }
  }, [measureActive, renderer]);

  const [publishActive, setPublishActive] = useState(false);
  useEffect(() => {
    if (renderer?.publishClickTool.publishClickType !== config.publish.type) {
      renderer?.publishClickTool.setPublishClickType(config.publish.type);
      // stop if we changed types while a publish action was already in progress
      renderer?.publishClickTool.stop();
    }
  }, [config.publish.type, renderer]);

  const publishTopics = useMemo(() => {
    return {
      goal: config.publish.poseTopic,
      point: config.publish.pointTopic,
      pose: config.publish.poseEstimateTopic,
    };
  }, [config.publish.poseTopic, config.publish.pointTopic, config.publish.poseEstimateTopic]);

  useEffect(() => {
    const datatypes =
      context.dataSourceProfile === "ros2" ? PublishRos2Datatypes : PublishRos1Datatypes;
    context.advertise?.(publishTopics.goal, "geometry_msgs/PoseStamped", { datatypes });
    context.advertise?.(publishTopics.point, "geometry_msgs/PointStamped", { datatypes });
    context.advertise?.(publishTopics.pose, "geometry_msgs/PoseWithCovarianceStamped", {
      datatypes,
    });

    return () => {
      context.unadvertise?.(publishTopics.goal);
      context.unadvertise?.(publishTopics.point);
      context.unadvertise?.(publishTopics.pose);
    };
  }, [publishTopics, context, context.dataSourceProfile]);

  const latestPublishConfig = useLatest(config.publish);

  useEffect(() => {
    const onStart = () => {
      setPublishActive(true);
    };
    const onSubmit = (event: PublishClickEventMap["foxglove.publish-submit"]) => {
      const frameId = renderer?.followFrameId;
      if (frameId == undefined) {
        log.warn("Unable to publish, renderFrameId is not set");
        return;
      }
      if (!context.publish) {
        log.error("Data source does not support publishing");
        return;
      }
      if (context.dataSourceProfile !== "ros1" && context.dataSourceProfile !== "ros2") {
        log.warn("Publishing is only supported in ros1 and ros2");
        return;
      }

      try {
        switch (event.publishClickType) {
          case "point": {
            const message = makePointMessage(event.point, frameId);
            context.publish(publishTopics.point, message);
            break;
          }
          case "pose": {
            const message = makePoseMessage(event.pose, frameId);
            context.publish(publishTopics.goal, message);
            break;
          }
          case "pose_estimate": {
            const message = makePoseEstimateMessage(
              event.pose,
              frameId,
              latestPublishConfig.current.poseEstimateXDeviation,
              latestPublishConfig.current.poseEstimateYDeviation,
              latestPublishConfig.current.poseEstimateThetaDeviation,
            );
            context.publish(publishTopics.pose, message);
            break;
          }
        }
      } catch (error) {
        log.info(error);
      }
    };
    const onEnd = () => {
      setPublishActive(false);
    };
    renderer?.publishClickTool.addEventListener("foxglove.publish-start", onStart);
    renderer?.publishClickTool.addEventListener("foxglove.publish-submit", onSubmit);
    renderer?.publishClickTool.addEventListener("foxglove.publish-end", onEnd);
    return () => {
      renderer?.publishClickTool.removeEventListener("foxglove.publish-start", onStart);
      renderer?.publishClickTool.removeEventListener("foxglove.publish-submit", onSubmit);
      renderer?.publishClickTool.removeEventListener("foxglove.publish-end", onEnd);
    };
  }, [
    context,
    latestPublishConfig,
    publishTopics,
    renderer?.followFrameId,
    renderer?.publishClickTool,
  ]);

  const onClickPublish = useCallback(() => {
    if (publishActive) {
      renderer?.publishClickTool.stop();
    } else {
      renderer?.publishClickTool.start();
      renderer?.measurementTool.stopMeasuring();
    }
  }, [publishActive, renderer]);

  const onTogglePerspective = useCallback(() => {
    const currentState = renderer?.getCameraState()?.perspective ?? false;
    actionHandler({
      action: "update",
      payload: {
        input: "boolean",
        path: ["cameraState", "perspective"],
        value: !currentState,
      },
    });
  }, [actionHandler, renderer]);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "3" && !(event.metaKey || event.ctrlKey)) {
        onTogglePerspective();
        event.stopPropagation();
        event.preventDefault();
      }
    },
    [onTogglePerspective],
  );

  // The 3d panel only supports publishing to ros1 and ros2 data sources
  const isRosDataSource =
    context.dataSourceProfile === "ros1" || context.dataSourceProfile === "ros2";
  const canPublish = context.publish != undefined && isRosDataSource;

  return (
    <ThemeProvider isDark={colorScheme === "dark"}>
      <div style={PANEL_STYLE} onKeyDown={onKeyDown}>
        <canvas
          ref={setCanvas}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            ...((measureActive || publishActive) && { cursor: "crosshair" }),
          }}
        />
        {isLoadingTransforms && config.scene.enableStats === true && (
          <div className={classes.loadingTransforms}>
            Loading transforms: {loadedTransformCount.toLocaleString()}{" "}
            {loadedTransformCount >=
            (config.scene.transforms?.maxPreloadMessages ?? MAX_TRANSFORM_MESSAGES)
              ? `(max ${(config.scene.transforms?.maxPreloadMessages ?? MAX_TRANSFORM_MESSAGES).toLocaleString()})`
              : "messages"}
          </div>
        )}
        {showCriticalSyncRiskBanner && (
          <div className={classes.criticalSyncRiskBanner} data-testid="critical-sync-risk-banner">
            {criticalSyncRiskLines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        )}
        {interfaceMode === "3d" && !showCriticalSyncRiskBanner && blockedComparisonSurface && (
          <div className={classes.comparisonReadinessBanner} data-testid="comparison-readiness-banner">
            <div>{blockedComparisonSurface.label}</div>
            <div>{describeBlockedSurface(blockedComparisonSurface)}</div>
          </div>
        )}
        {showComparisonRuntimeWarningBanner && comparisonSurfaceLabel && (
          <div
            className={classes.comparisonReadinessBanner}
            data-testid="comparison-runtime-warning-banner"
          >
            <div>{`${comparisonSurfaceLabel} runtime warnings`}</div>
            {comparisonRuntimeWarningLines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        )}
        {interfaceMode === "image" && !showCriticalSyncRiskBanner && blockedVisionSurface && (
          <div className={classes.comparisonReadinessBanner} data-testid="vision-readiness-banner">
            <div>{blockedVisionSurface.label}</div>
            <div>{describeBlockedSurface(blockedVisionSurface)}</div>
          </div>
        )}
        <RendererContext.Provider value={renderer}>
          <RendererOverlay
            interfaceMode={interfaceMode}
            canvas={canvas}
            addPanel={addPanel}
            enableStats={config.scene.enableStats ?? false}
            perspective={config.cameraState.perspective}
            onTogglePerspective={onTogglePerspective}
            measureActive={measureActive}
            onClickMeasure={onClickMeasure}
            canPublish={canPublish}
            publishActive={publishActive}
            onClickPublish={onClickPublish}
            onShowTopicSettings={onShowTopicSettings}
            publishClickType={renderer?.publishClickTool.publishClickType ?? "point"}
            onChangePublishClickType={(type) => {
              renderer?.publishClickTool.setPublishClickType(type);
              renderer?.publishClickTool.start();
            }}
            timezone={timezone}
          />
        </RendererContext.Provider>
      </div>
    </ThemeProvider>
  );
}
