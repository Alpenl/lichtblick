// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

export const DEV_STARTUP_MCAP_PUBLIC_PATH = "/__dev_data__";
export const DEV_STARTUP_MCAP_FILENAME = "00220.mvp-browser-safe.mcap";
export const DEV_STARTUP_LAYOUT_PARAM = "devStartupLayout";
export const DEV_STARTUP_LAYOUT_VALUE = "external-sample-00220";
export const DEV_STARTUP_TIME = "2025-12-24T09:50:18.755836000Z";
export const DEV_STARTUP_MCAP_SOURCE_PATH_SEGMENTS = [
  "docs",
  "项目",
  "记录",
  "external-sample-smoke-20260527-00220",
];

function isStartupSampleDataSource(url: URL): boolean {
  if (url.searchParams.get("ds") !== "remote-file") {
    return false;
  }

  const dataSourceUrl = url.searchParams.get("ds.url");
  if (!dataSourceUrl) {
    return false;
  }

  try {
    const parsed = new URL(dataSourceUrl);
    return parsed.pathname === `${DEV_STARTUP_MCAP_PUBLIC_PATH}/${DEV_STARTUP_MCAP_FILENAME}`;
  } catch {
    return false;
  }
}

function hasExplicitDataSource(url: URL): boolean {
  if (url.searchParams.has("ds")) {
    return true;
  }

  return [...url.searchParams.keys()].some((key) => key.startsWith("ds."));
}

export function buildDevStartupDeepLink(currentUrl: string): string {
  const url = new URL(currentUrl);
  const explicitDataSource = hasExplicitDataSource(url);
  const startupSampleDataSource = isStartupSampleDataSource(url);

  if (process.env.NODE_ENV !== "development" || (explicitDataSource && !startupSampleDataSource)) {
    return url.href;
  }

  const startupMcapUrl = new URL(
    `${DEV_STARTUP_MCAP_PUBLIC_PATH}/${DEV_STARTUP_MCAP_FILENAME}`,
    url.origin,
  );

  if (!explicitDataSource) {
    url.searchParams.set("ds", "remote-file");
    url.searchParams.set("ds.url", startupMcapUrl.href);
  }
  url.searchParams.set(DEV_STARTUP_LAYOUT_PARAM, DEV_STARTUP_LAYOUT_VALUE);
  if (!url.searchParams.has("time")) {
    url.searchParams.set("time", DEV_STARTUP_TIME);
  }
  return url.href;
}
