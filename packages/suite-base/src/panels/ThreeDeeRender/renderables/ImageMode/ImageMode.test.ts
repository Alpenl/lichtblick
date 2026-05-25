/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { setupJestCanvasMock } from "jest-canvas-mock";

import { Topic } from "@lichtblick/suite";
import { Asset } from "@lichtblick/suite-base/components/PanelExtensionAdapter";
import { Renderer } from "@lichtblick/suite-base/panels/ThreeDeeRender/Renderer";
import { DEFAULT_SCENE_EXTENSION_CONFIG } from "@lichtblick/suite-base/panels/ThreeDeeRender/SceneExtensionConfig";
import { DEFAULT_CAMERA_STATE } from "@lichtblick/suite-base/panels/ThreeDeeRender/camera";
import { DEFAULT_PUBLISH_SETTINGS } from "@lichtblick/suite-base/panels/ThreeDeeRender/renderables/PublishSettings";

import { RendererConfig } from "../../IRenderer";
import { CALIBRATION_TOPIC_PATH, IMAGE_TOPIC_PATH } from "./constants";

jest.mock("three/examples/jsm/libs/draco/draco_decoder.wasm", () => "");

jest.mock("three", () => {
  const ActualTHREE = jest.requireActual("three");
  return {
    ...ActualTHREE,
    WebGLRenderer: function WebGLRenderer() {
      return {
        capabilities: {
          isWebGL2: true,
        },
        setPixelRatio: jest.fn(),
        getPixelRatio: jest.fn(() => 1),
        setSize: jest.fn(),
        render: jest.fn(),
        clear: jest.fn(),
        setClearColor: jest.fn(),
        readRenderTargetPixels: jest.fn(),
        info: {
          reset: jest.fn(),
        },
        shadowMap: {},
        dispose: jest.fn(),
        clearDepth: jest.fn(),
        getDrawingBufferSize: () => ({ width: 100, height: 100 }),
      };
    },
  };
});

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: undefined,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
});

const defaultRendererConfig: RendererConfig = {
  cameraState: DEFAULT_CAMERA_STATE,
  followMode: "follow-pose",
  followTf: undefined,
  scene: {},
  transforms: {},
  topics: {},
  layers: {},
  publish: DEFAULT_PUBLISH_SETTINGS,
  imageMode: {
    imageTopic: "/mvp/camera/fixed/compressed",
    calibrationTopic: "/mvp/camera/fixed/camera_info",
  },
};

const fetchAsset = async (uri: string, options?: { signal?: AbortSignal }): Promise<Asset> => {
  const response = await fetch(uri, options);
  return {
    uri,
    data: new Uint8Array(await response.arrayBuffer()),
    mediaType: response.headers.get("content-type") ?? undefined,
  };
};

const defaultRendererProps = {
  config: defaultRendererConfig,
  interfaceMode: "image" as const,
  fetchAsset,
  sceneExtensionConfig: DEFAULT_SCENE_EXTENSION_CONFIG,
  testOptions: {},
  customCameraModels: new Map(),
};

function hudMessages(renderer: Renderer): string[] {
  return renderer.hud.getHUDItems().map((item) => item.getMessage());
}

function highestHudMessage(renderer: Renderer): string | undefined {
  return renderer.hud.getHUDItems().at(-1)?.getMessage();
}

describe("ImageMode topic health hints", () => {
  let canvas: HTMLCanvasElement;
  let parent: HTMLDivElement;
  let renderer: Renderer;

  beforeEach(() => {
    jest.clearAllMocks();
    setupJestCanvasMock();
    parent = document.createElement("div");
    canvas = document.createElement("canvas");
    parent.appendChild(canvas);
    renderer = new Renderer({ ...defaultRendererProps, canvas });
  });

  afterEach(() => {
    renderer?.dispose();
    (console.warn as jest.Mock).mockClear();
  });

  it("shows an image topic empty state even when a calibration topic is configured", () => {
    const topics: Topic[] = [
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
    ];

    renderer.setTopics(topics);
    (console.warn as jest.Mock).mockClear();

    expect(renderer.settings.errors.errors.errorAtPath(IMAGE_TOPIC_PATH)).toBe(
      "/mvp/camera/fixed/compressed is not available",
    );
    expect(hudMessages(renderer)).toContain("Image topic does not exist.");
  });

  it("reports calibration schema mismatches without falling back to topic-missing hints", () => {
    const topics: Topic[] = [
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.SceneUpdate" },
    ];

    renderer.setTopics(topics);
    (console.warn as jest.Mock).mockClear();

    expect(renderer.settings.errors.errors.errorAtPath(CALIBRATION_TOPIC_PATH)).toBe(
      "Calibration topic /mvp/camera/fixed/camera_info uses unsupported schema foxglove.SceneUpdate",
    );
    expect(hudMessages(renderer)).toContain("Calibration topic has unsupported schema.");
    expect(hudMessages(renderer)).not.toContain("Calibration topic does not exist.");
  });

  it("surfaces empty image topics instead of falling back to waiting states", () => {
    const topics: Topic[] = [
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
    ];

    renderer.setTopics(topics);
    (renderer as Renderer & { topicStats?: ReadonlyMap<string, { numMessages: number }> }).topicStats =
      new Map([["/mvp/camera/fixed/compressed", { numMessages: 0 }]]);
    renderer.emit("topicStatsChanged", renderer);
    (console.warn as jest.Mock).mockClear();

    expect(renderer.settings.errors.errors.errorAtPath(IMAGE_TOPIC_PATH)).toBe(
      "Image topic /mvp/camera/fixed/compressed has no messages",
    );
    expect(highestHudMessage(renderer)).toBe("Image topic has no messages.");
  });

  it("surfaces empty calibration topics without falling back to missing camera info", () => {
    const topics: Topic[] = [
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
    ];

    renderer.setTopics(topics);
    (renderer as Renderer & { topicStats?: ReadonlyMap<string, { numMessages: number }> }).topicStats =
      new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 5 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 0 }],
      ]);
    renderer.emit("topicStatsChanged", renderer);
    (console.warn as jest.Mock).mockClear();

    expect(renderer.settings.errors.errors.errorAtPath(CALIBRATION_TOPIC_PATH)).toBe(
      "Calibration topic /mvp/camera/fixed/camera_info has no messages",
    );
    expect(highestHudMessage(renderer)).toBe("Calibration topic has no messages.");
  });

  it("surfaces calibration runtime errors as HUD notices for image panels", () => {
    const topics: Topic[] = [
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
    ];

    renderer.setTopics(topics);
    renderer.settings.errors.add(
      CALIBRATION_TOPIC_PATH,
      "MISSING_CAMERA_INFO",
      "Missing camera info for topic",
    );
    (console.warn as jest.Mock).mockClear();

    expect(hudMessages(renderer)).toContain(
      "Calibration topic has runtime errors: Missing camera info for topic",
    );
    expect(hudMessages(renderer)).not.toContain("Calibration topic does not exist.");
  });

  it("removes image runtime HUD notices once the runtime error clears", () => {
    const topics: Topic[] = [
      { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
      { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
    ];

    renderer.setTopics(topics);
    renderer.settings.errors.add(
      IMAGE_TOPIC_PATH,
      "IMAGE_TOPIC_DIFFERENT_FRAME",
      "Image topic's frame id (camera_frame) does not match camera info's frame id (base_link)",
    );

    expect(hudMessages(renderer)).toContain(
      "Image topic has runtime errors: Image topic's frame id (camera_frame) does not match camera info's frame id (base_link)",
    );

    renderer.settings.errors.remove(IMAGE_TOPIC_PATH, "IMAGE_TOPIC_DIFFERENT_FRAME");

    expect(hudMessages(renderer)).not.toContain(
      "Image topic has runtime errors: Image topic's frame id (camera_frame) does not match camera info's frame id (base_link)",
    );
  });
});
