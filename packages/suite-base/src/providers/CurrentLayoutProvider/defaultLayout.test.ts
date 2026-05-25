// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { defaultLayout } from "./defaultLayout";

function collectPanelIds(layout: unknown): string[] {
  if (typeof layout === "string") {
    return [layout];
  }
  if (layout == undefined || typeof layout !== "object") {
    return [];
  }

  const candidate = layout as { first?: unknown; second?: unknown };
  return [...collectPanelIds(candidate.first), ...collectPanelIds(candidate.second)];
}

describe("defaultLayout", () => {
  it("contains the MVP demo panel set", () => {
    expect(Object.keys(defaultLayout.configById)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^3D!/),
        expect.stringMatching(/^Image!/),
        expect.stringMatching(/^RawMessages!/),
        expect.stringMatching(/^MvpCoverage!/),
      ]),
    );
  });

  it("preconfigures canonical MVP topics for image and raw message inspection", () => {
    const imageConfig = Object.entries(defaultLayout.configById).find(([id]) =>
      id.startsWith("Image!"),
    )?.[1];
    const rawConfig = Object.entries(defaultLayout.configById).find(([id]) =>
      id.startsWith("RawMessages!"),
    )?.[1];

    expect(imageConfig).toMatchObject({
      imageMode: {
        imageTopic: "/mvp/camera/fixed/compressed",
        calibrationTopic: "/mvp/camera/fixed/camera_info",
      },
    });
    expect(rawConfig).toMatchObject({
      topicPath: "/human/smplx/parameters",
    });
  });

  it("creates focused human, object, and robot 3D views for the comparison layout", () => {
    expect(defaultLayout.configById["3D!human"]).toMatchObject({
      topics: {
        "/human/smplx/mesh": { visible: true },
        "/human/smplx/keypoints": { visible: true },
        "/human/mano/left/mesh": { visible: true },
        "/human/mano/right/mesh": { visible: true },
      },
    });

    expect(defaultLayout.configById["3D!object"]).toMatchObject({
      topics: {
        "/object/main/pose": { visible: true },
        "/object/main/mesh": { visible: true },
      },
    });

    expect(defaultLayout.configById["3D!robot"]).toMatchObject({
      topics: {
        "/robot/dexhand/mesh": { visible: true },
        "/robot/eef/pose": { visible: true },
      },
    });
  });

  it("places the human, object, and robot panels in the default comparison layout", () => {
    expect(collectPanelIds(defaultLayout.layout)).toEqual(
      expect.arrayContaining(["3D!human", "3D!object", "3D!robot"]),
    );
  });
});
