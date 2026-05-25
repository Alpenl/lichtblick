// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { defaultLayout } from "./defaultLayout";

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

  it("enables the canonical 3D MVP render topics in the default scene", () => {
    const threeDeeConfig = Object.entries(defaultLayout.configById).find(([id]) =>
      id.startsWith("3D!"),
    )?.[1];

    expect(threeDeeConfig).toMatchObject({
      topics: {
        "/human/smplx/mesh": { visible: true },
        "/human/smplx/keypoints": { visible: true },
        "/human/mano/left/mesh": { visible: true },
        "/human/mano/right/mesh": { visible: true },
        "/object/main/pose": { visible: true },
        "/object/main/mesh": { visible: true },
        "/robot/dexhand/mesh": { visible: true },
        "/robot/eef/pose": { visible: true },
      },
    });
  });
});
