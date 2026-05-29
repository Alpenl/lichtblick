// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

/** @jest-environment node */

import { devServerConfig, mainConfig } from "./webpackConfigs";

describe("mainConfig", () => {
  it("copies the fixed dev startup mcap into the webpack output during webpack serve", () => {
    const config = mainConfig({
      contextPath: "/tmp/context",
      entrypoint: "./index.tsx",
      outputPath: "/tmp/output",
      prodSourceMap: false,
      version: "TEST",
    })(undefined, {
      mode: "development",
      env: { WEBPACK_SERVE: true },
    } as never);

    const copyPlugin = (config.plugins ?? []).find(
      (plugin) => plugin.constructor.name === "CopyPlugin",
    ) as { patterns?: unknown[]; options?: { patterns?: unknown[] } } | undefined;

    expect(copyPlugin).toBeDefined();

    const patterns = copyPlugin!.patterns ?? copyPlugin!.options?.patterns;

    expect(patterns).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          to: "__dev_data__/00220.mvp-browser-safe.mcap",
        }),
      ]),
    );
  });

  it("uses external source maps during webpack serve so async chunks stay smaller over remote dev access", () => {
    const config = mainConfig({
      contextPath: "/tmp/context",
      entrypoint: "./index.tsx",
      outputPath: "/tmp/output",
      prodSourceMap: false,
      version: "TEST",
    })(undefined, {
      mode: "development",
      env: { WEBPACK_SERVE: true },
    } as never);

    expect(config.devtool).toBe("cheap-module-source-map");
  });

  it("allows slow remote clients enough time to load large async chunks during webpack serve", () => {
    const config = mainConfig({
      contextPath: "/tmp/context",
      entrypoint: "./index.tsx",
      outputPath: "/tmp/output",
      prodSourceMap: false,
      version: "TEST",
    })(undefined, {
      mode: "development",
      env: { WEBPACK_SERVE: true },
    } as never);

    expect(config.output?.chunkLoadTimeout).toBe(300_000);
  });

  it("compresses webpack dev server responses so remote async chunks load reliably", () => {
    const config = devServerConfig({
      contextPath: "/tmp/context",
      entrypoint: "./index.tsx",
      outputPath: "/tmp/output",
      prodSourceMap: false,
      version: "TEST",
    });

    expect(config.devServer?.compress).toBe(true);
  });

  it("omits cross-origin isolation headers for untrustworthy remote http origins", () => {
    const config = devServerConfig({
      contextPath: "/tmp/context",
      entrypoint: "./index.tsx",
      outputPath: "/tmp/output",
      prodSourceMap: false,
      version: "TEST",
    });

    const headers = config.devServer?.headers;
    expect(typeof headers).toBe("function");

    const remoteHttpHeaders = (
      headers as Exclude<typeof headers, undefined>
    )(
      {
        headers: {
          host: "1080.alpen-y.top:9981",
        },
      } as never,
      {} as never,
      undefined,
    );

    expect(remoteHttpHeaders).toEqual({});
  });
});
