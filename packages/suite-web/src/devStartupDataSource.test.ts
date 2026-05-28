// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

/** @jest-environment node */

import {
  DEV_STARTUP_MCAP_PUBLIC_PATH,
  DEV_STARTUP_LAYOUT_PARAM,
  DEV_STARTUP_LAYOUT_VALUE,
  DEV_STARTUP_TIME,
  buildDevStartupDeepLink,
} from "./devStartupDataSource";

describe("buildDevStartupDeepLink", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it("injects a startup remote-file deep link in development when no data source is provided", () => {
    process.env.NODE_ENV = "development";

    const deepLink = new URL(buildDevStartupDeepLink("http://localhost:9981/"));

    expect(deepLink.searchParams.get("ds")).toEqual("remote-file");
    expect(deepLink.searchParams.get("ds.url")).toEqual(
      `http://localhost:9981${DEV_STARTUP_MCAP_PUBLIC_PATH}/00220.mvp-browser-safe.mcap`,
    );
    expect(deepLink.searchParams.get(DEV_STARTUP_LAYOUT_PARAM)).toEqual(DEV_STARTUP_LAYOUT_VALUE);
    expect(deepLink.searchParams.get("time")).toEqual(DEV_STARTUP_TIME);
  });

  it("preserves an explicit data source already present in the URL", () => {
    process.env.NODE_ENV = "development";

    const currentUrl =
      "http://localhost:9981/?ds=remote-file&ds.url=http://localhost:9981/already.mcap";

    expect(buildDevStartupDeepLink(currentUrl)).toEqual(currentUrl);
  });

  it("reapplies the external-sample startup layout when the current URL already points at the startup sample", () => {
    process.env.NODE_ENV = "development";

    const currentUrl =
      "http://localhost:9981/?ds=remote-file&ds.url=http://localhost:9981/__dev_data__/00220.mvp-browser-safe.mcap&layoutId=saved-layout";
    const deepLink = new URL(buildDevStartupDeepLink(currentUrl));

    expect(deepLink.searchParams.get("ds")).toEqual("remote-file");
    expect(deepLink.searchParams.get("ds.url")).toEqual(
      `http://localhost:9981${DEV_STARTUP_MCAP_PUBLIC_PATH}/00220.mvp-browser-safe.mcap`,
    );
    expect(deepLink.searchParams.get("layoutId")).toEqual("saved-layout");
    expect(deepLink.searchParams.get(DEV_STARTUP_LAYOUT_PARAM)).toEqual(DEV_STARTUP_LAYOUT_VALUE);
    expect(deepLink.searchParams.get("time")).toEqual(DEV_STARTUP_TIME);
  });
});
