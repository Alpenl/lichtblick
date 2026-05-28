// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/
//
// This file incorporates work covered by the following copyright and
// permission notice:
//
//   Copyright 2018-2021 Cruise LLC
//
//   This source code is licensed under the Apache License, Version 2.0,
//   found at http://www.apache.org/licenses/LICENSE-2.0
//   You may not use this file except in compliance with the License.

import { Button, Typography } from "@mui/material";
import * as _ from "lodash-es";
import { ReactElement } from "react";

import { Time, subtract as subtractTimes, toSec } from "@lichtblick/rostime";
import { Immutable } from "@lichtblick/suite";
import { useDataSourceInfo } from "@lichtblick/suite-base/PanelAPI";
import CopyButton from "@lichtblick/suite-base/components/CopyButton";
import { useMessagePipeline } from "@lichtblick/suite-base/components/MessagePipeline";
import Panel from "@lichtblick/suite-base/components/Panel";
import PanelToolbar from "@lichtblick/suite-base/components/PanelToolbar";
import { Sparkline, SparklinePoint } from "@lichtblick/suite-base/components/Sparkline";
import Stack from "@lichtblick/suite-base/components/Stack";
import {
  useCurrentLayoutActions,
  useCurrentLayoutSelector,
} from "@lichtblick/suite-base/context/CurrentLayoutContext";
import { buildMvpCoverageSharedState } from "@lichtblick/suite-base/panels/MvpCoverage/buildSharedState";
import { summarizeMvpCoverage } from "@lichtblick/suite-base/panels/MvpCoverage/contract";
import {
  EMPTY_MVP_COVERAGE_SHARED_STATE,
  MVP_COVERAGE_PANEL_TYPE,
  MvpCoverageBlockedSurface,
  MvpCoverageSharedState,
} from "@lichtblick/suite-base/panels/MvpCoverage/sharedState";
import {
  PlayerPresence,
  PlayerStateActiveData,
  TopicStats,
} from "@lichtblick/suite-base/players/types";
import { formatDuration } from "@lichtblick/suite-base/util/formatTime";
import { formatTimeRaw } from "@lichtblick/suite-base/util/time";

const TIME_RANGE = 5000;
const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const selectMvpCoverageState = (state: {
  sharedPanelState?: Record<string, unknown>;
}): MvpCoverageSharedState | undefined =>
  state.sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;

type PlaybackPerformanceItemProps = {
  points: SparklinePoint[];
  maximum: number;
  decimalPlaces: number;
  label: React.ReactNode;
};

type PlaybackPerformancePoint = SparklinePoint & {
  playbackTime: Time;
};

type SnapshotSummaryEntry = {
  label: string;
  summary: string;
};

type SnapshotRuntimeEntry = {
  label: string;
  playbackTime: Time;
  value: string;
};

type PlaybackPerformanceSummaryInput = {
  currentPlaybackTime?: Time;
  demoCues?: MvpCoverageSharedState["demoCues"];
  criticalWarnings?: MvpCoverageSharedState["criticalWarnings"];
  blockedSurfaces?: MvpCoverageSharedState["blockedSurfaces"];
  blockedVisionSurfaces?: MvpCoverageSharedState["blockedVisionSurfaces"];
  blockedInspectionSurfaces?: MvpCoverageSharedState["blockedInspectionSurfaces"];
  memoryInfoEntries: SnapshotSummaryEntry[];
  loadTimingEntries: SnapshotSummaryEntry[];
  runtimeExtremaEntries: SnapshotRuntimeEntry[];
};

function createEmptyPlaybackPerformancePoints(): {
  speed: PlaybackPerformancePoint[];
  framerate: PlaybackPerformancePoint[];
  bagTimeMs: PlaybackPerformancePoint[];
  megabitsPerSecond: PlaybackPerformancePoint[];
} {
  return {
    speed: [],
    framerate: [],
    bagTimeMs: [],
    megabitsPerSecond: [],
  };
}

function PlaybackPerformanceItem(props: PlaybackPerformanceItemProps): ReactElement {
  const averageValue =
    props.points.length === 0 ? 0 : _.sumBy(props.points, "value") / props.points.length;

  return (
    <Stack direction="row" alignItems="center" gap={1}>
      <Sparkline
        points={props.points}
        maximum={props.maximum}
        width={100}
        height={30}
        timeRange={TIME_RANGE}
      />
      <Stack>
        <Typography variant="body2">
          {(_.last(props.points) ?? { value: 0 }).value.toFixed(props.decimalPlaces)}
          {props.label}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {averageValue.toFixed(props.decimalPlaces)} avg
        </Typography>
      </Stack>
    </Stack>
  );
}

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

function formatMiB(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

function formatMemorySummary(currentBytes: number, peakBytes: number): string {
  return `${formatMiB(currentBytes)} current · ${formatMiB(peakBytes)} peak`;
}

function formatRuntimeExtremaValue(
  point: PlaybackPerformancePoint | undefined,
  decimalPlaces: number,
  suffix: string,
): string | undefined {
  if (!point) {
    return undefined;
  }
  return `${point.value.toFixed(decimalPlaces)}${suffix} at ${formatTimeRaw(point.playbackTime)}`;
}

function formatLoadTimingSummary(durationMs: number): string {
  return `${(durationMs / 1000).toFixed(2)} s after load start`;
}

function appendSnapshotSection(lines: string[], title: string, entries: string[]): void {
  if (entries.length === 0) {
    return;
  }

  lines.push("");
  lines.push(title);
  lines.push(...entries.map((entry) => `- ${entry}`));
}

function summarizeRecommendedSegment(
  demoCues: MvpCoverageSharedState["demoCues"] | undefined,
): string | undefined {
  if (!demoCues?.recommendedWindow) {
    return undefined;
  }

  return `${formatTimeRaw(demoCues.recommendedWindow.start)} -> ${formatTimeRaw(
    demoCues.recommendedWindow.end,
  )} (${formatDuration(demoCues.recommendedWindow.duration)})`;
}

function getFreezeReadiness({
  demoCues,
  criticalWarnings,
  blockedSurfaces,
  blockedVisionSurfaces,
  blockedInspectionSurfaces,
  loadTimingEntries,
  memoryInfoEntries,
  runtimeExtremaEntries,
}: PlaybackPerformanceSummaryInput): string {
  if (
    (criticalWarnings?.length ?? 0) > 0 ||
    (blockedSurfaces?.length ?? 0) > 0 ||
    (blockedVisionSurfaces?.length ?? 0) > 0 ||
    (blockedInspectionSurfaces?.length ?? 0) > 0
  ) {
    return "Needs follow-up";
  }

  if (
    demoCues?.recommendedWindow &&
    loadTimingEntries.length > 0 &&
    memoryInfoEntries.length > 0 &&
    runtimeExtremaEntries.length > 0
  ) {
    return "Ready to review";
  }

  return "Baseline incomplete";
}

function buildPlaybackPerformanceSnapshot({
  currentPlaybackTime,
  demoCues,
  criticalWarnings,
  blockedSurfaces,
  blockedVisionSurfaces,
  blockedInspectionSurfaces,
  memoryInfoEntries,
  loadTimingEntries,
  runtimeExtremaEntries,
}: PlaybackPerformanceSummaryInput): string {
  const lines = ["Playback performance snapshot"];

  if (currentPlaybackTime) {
    lines.push(`Playback time: ${formatTimeRaw(currentPlaybackTime)}`);
  }

  const recommendedSegment = summarizeRecommendedSegment(demoCues);

  if (recommendedSegment && demoCues) {
    appendSnapshotSection(lines, "Recommended segment", [
      recommendedSegment,
      ...demoCues.checkpoints.map(
        (cue) => `${cue.label}: ${cue.focusLabel} at ${formatTimeRaw(cue.time)}`,
      ),
    ]);
  } else if (demoCues?.reason) {
    appendSnapshotSection(lines, "Cue guidance", [demoCues.reason]);
  }

  appendSnapshotSection(
    lines,
    "Critical sync risks",
    criticalWarnings?.map((warning) => `${warning.label}: ${warning.reason}`) ?? [],
  );
  appendSnapshotSection(
    lines,
    "Comparison surface readiness",
    blockedSurfaces?.map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`) ?? [],
  );
  appendSnapshotSection(
    lines,
    "Vision surface readiness",
    blockedVisionSurfaces?.map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`) ??
      [],
  );
  appendSnapshotSection(
    lines,
    "Inspection surface readiness",
    blockedInspectionSurfaces?.map(
      (surface) => `${surface.label}: ${describeBlockedSurface(surface)}`,
    ) ?? [],
  );
  appendSnapshotSection(
    lines,
    "Load timing",
    loadTimingEntries.map((entry) => `${entry.label}: ${entry.summary}`),
  );
  appendSnapshotSection(
    lines,
    "Player memory footprint",
    memoryInfoEntries.map((entry) => `${entry.label}: ${entry.summary}`),
  );
  appendSnapshotSection(
    lines,
    "Runtime extrema",
    runtimeExtremaEntries.map((entry) => `${entry.label}: ${entry.value}`),
  );

  return lines.join("\n");
}

function buildDemoFreezeSummary({
  currentPlaybackTime,
  demoCues,
  criticalWarnings,
  blockedSurfaces,
  blockedVisionSurfaces,
  blockedInspectionSurfaces,
  memoryInfoEntries,
  loadTimingEntries,
  runtimeExtremaEntries,
}: PlaybackPerformanceSummaryInput): string {
  const lines = ["MVP demo freeze summary"];

  if (currentPlaybackTime) {
    lines.push(`Playback time: ${formatTimeRaw(currentPlaybackTime)}`);
  }

  lines.push(
    `Freeze readiness: ${getFreezeReadiness({
      currentPlaybackTime,
      demoCues,
      criticalWarnings,
      blockedSurfaces,
      blockedVisionSurfaces,
      blockedInspectionSurfaces,
      memoryInfoEntries,
      loadTimingEntries,
      runtimeExtremaEntries,
    })}`,
  );

  const recommendedSegment = summarizeRecommendedSegment(demoCues);
  if (recommendedSegment) {
    lines.push(`Recommended segment: ${recommendedSegment}`);
  } else if (demoCues?.reason) {
    lines.push(`Recommended segment: unavailable (${demoCues.reason})`);
  } else {
    lines.push("Recommended segment: unavailable");
  }

  appendSnapshotSection(
    lines,
    "Key checkpoints",
    demoCues?.checkpoints.map(
      (cue) => `${cue.label}: ${cue.focusLabel} at ${formatTimeRaw(cue.time)}`,
    ) ?? [],
  );

  const freezeBlockers = [
    ...(criticalWarnings?.map((warning) => `Critical sync risk: ${warning.label}: ${warning.reason}`) ??
      []),
    ...(blockedSurfaces?.map(
      (surface) => `Blocked surface: ${surface.label}: ${describeBlockedSurface(surface)}`,
    ) ?? []),
    ...(blockedVisionSurfaces?.map(
      (surface) => `Blocked vision surface: ${surface.label}: ${describeBlockedSurface(surface)}`,
    ) ?? []),
    ...(blockedInspectionSurfaces?.map(
      (surface) =>
        `Blocked inspection surface: ${surface.label}: ${describeBlockedSurface(surface)}`,
    ) ?? []),
  ];
  if (freezeBlockers.length > 0) {
    appendSnapshotSection(lines, "Open freeze blockers", freezeBlockers);
  } else {
    lines.push("");
    lines.push("Open freeze blockers: none");
  }

  const performanceBaseline = [
    ...loadTimingEntries.map((entry) => `${entry.label}: ${entry.summary}`),
    ...memoryInfoEntries.map((entry) => `${entry.label}: ${entry.summary}`),
    ...runtimeExtremaEntries.map((entry) => `${entry.label}: ${entry.value}`),
  ];
  if (performanceBaseline.length > 0) {
    appendSnapshotSection(lines, "Performance baseline", performanceBaseline);
  } else {
    lines.push("");
    lines.push("Performance baseline: incomplete");
  }

  return lines.join("\n");
}

type UnconnectedPlaybackPerformanceProps = Immutable<{
  timestamp: number;
  activeData?: PlayerStateActiveData;
  memoryInfo?: Readonly<Record<string, number>>;
  presence?: PlayerPresence;
  mvpCoverageState?: MvpCoverageSharedState;
  pausePlayback?: () => void;
  seekPlayback?: (time: Time) => void;
}>;

export function UnconnectedPlaybackPerformance({
  timestamp,
  activeData,
  memoryInfo,
  presence,
  mvpCoverageState,
  pausePlayback,
  seekPlayback,
}: UnconnectedPlaybackPerformanceProps): React.JSX.Element {
  const playbackInfo =
    React.useRef<Immutable<{ timestamp: number; activeData: PlayerStateActiveData } | undefined>>();
  const peakMemoryInfo = React.useRef<Record<string, number>>({});
  const peakTotalMemoryBytes = React.useRef(0);
  const loadStartTimestamp = React.useRef<number | undefined>();
  const firstActiveFrameDurationMs = React.useRef<number | undefined>();
  const lastPlaybackInfo = playbackInfo.current;
  if (activeData && playbackInfo.current?.activeData !== activeData) {
    playbackInfo.current = { timestamp, activeData };
  }

  const isWaitingForFirstActiveFrame =
    !activeData &&
    (presence === PlayerPresence.INITIALIZING || presence === PlayerPresence.BUFFERING);

  if (isWaitingForFirstActiveFrame) {
    if (
      loadStartTimestamp.current == undefined ||
      firstActiveFrameDurationMs.current != undefined
    ) {
      loadStartTimestamp.current = timestamp;
      firstActiveFrameDurationMs.current = undefined;
    }
  } else if (
    activeData &&
    loadStartTimestamp.current != undefined &&
    firstActiveFrameDurationMs.current == undefined
  ) {
    firstActiveFrameDurationMs.current = timestamp - loadStartTimestamp.current;
  }

  const perfPoints = React.useRef<{
    speed: PlaybackPerformancePoint[];
    framerate: PlaybackPerformancePoint[];
    bagTimeMs: PlaybackPerformancePoint[];
    megabitsPerSecond: PlaybackPerformancePoint[];
  }>(createEmptyPlaybackPerformancePoints());

  if (
    activeData &&
    playbackInfo.current &&
    lastPlaybackInfo &&
    lastPlaybackInfo.activeData !== activeData
  ) {
    const didSeekToNewSegment =
      lastPlaybackInfo.activeData.lastSeekTime !== activeData.lastSeekTime;

    if (didSeekToNewSegment) {
      perfPoints.current = createEmptyPlaybackPerformancePoints();
    } else {
      const renderTimeMs = timestamp - lastPlaybackInfo.timestamp;
      if (
        lastPlaybackInfo.activeData.isPlaying &&
        activeData.isPlaying &&
        lastPlaybackInfo.activeData.currentTime !== activeData.currentTime
      ) {
        const elapsedPlayerTime =
          toSec(subtractTimes(activeData.currentTime, lastPlaybackInfo.activeData.currentTime)) *
          1000;
        perfPoints.current.speed.push({
          value: elapsedPlayerTime / renderTimeMs,
          timestamp,
          playbackTime: activeData.currentTime,
        });
        perfPoints.current.framerate.push({
          value: 1000 / renderTimeMs,
          timestamp,
          playbackTime: activeData.currentTime,
        });
        perfPoints.current.bagTimeMs.push({
          value: elapsedPlayerTime,
          timestamp,
          playbackTime: activeData.currentTime,
        });
      }

      const newBytesReceived =
        activeData.totalBytesReceived - lastPlaybackInfo.activeData.totalBytesReceived;
      const newMegabitsReceived = (8 * newBytesReceived) / 1e6;
      const megabitsPerSecond = newMegabitsReceived / (renderTimeMs / 1000);
      perfPoints.current.megabitsPerSecond.push({
        value: megabitsPerSecond,
        timestamp,
        playbackTime: activeData.currentTime,
      });
      for (const points of Object.values(perfPoints.current)) {
        while (points[0] && points[0].timestamp < timestamp - TIME_RANGE) {
          points.shift();
        }
      }
    }
  }

  const memoryInfoEntries = React.useMemo(() => {
    if (!memoryInfo) {
      return [];
    }

    const entries = Object.entries(memoryInfo).sort(([left], [right]) => left.localeCompare(right));
    const totalCurrentBytes = entries.reduce((sum, [, value]) => sum + value, 0);
    peakTotalMemoryBytes.current = Math.max(peakTotalMemoryBytes.current, totalCurrentBytes);

    return [
      {
        label: "Total player cache",
        summary: formatMemorySummary(totalCurrentBytes, peakTotalMemoryBytes.current),
      },
      ...entries.map(([label, currentBytes]) => {
        peakMemoryInfo.current[label] = Math.max(peakMemoryInfo.current[label] ?? 0, currentBytes);
        return {
          label,
          summary: formatMemorySummary(currentBytes, peakMemoryInfo.current[label]!),
        };
      }),
    ];
  }, [memoryInfo]);

  const runtimeExtremaEntries = React.useMemo<SnapshotRuntimeEntry[]>(() => {
    const slowestRealtime = _.minBy(perfPoints.current.speed, "value");
    const lowestFramerate = _.minBy(perfPoints.current.framerate, "value");
    const largestBagFrame = _.maxBy(perfPoints.current.bagTimeMs, "value");
    const highestThroughput = _.maxBy(perfPoints.current.megabitsPerSecond, "value");

    return [
      {
        label: "Slowest realtime",
        playbackTime: slowestRealtime?.playbackTime,
        value: formatRuntimeExtremaValue(slowestRealtime, 2, "× realtime"),
      },
      {
        label: "Lowest fps",
        playbackTime: lowestFramerate?.playbackTime,
        value: formatRuntimeExtremaValue(lowestFramerate, 1, " fps"),
      },
      {
        label: "Largest bag frame",
        playbackTime: largestBagFrame?.playbackTime,
        value: formatRuntimeExtremaValue(largestBagFrame, 0, " ms"),
      },
      {
        label: "Highest throughput",
        playbackTime: highestThroughput?.playbackTime,
        value: formatRuntimeExtremaValue(highestThroughput, 1, " Mbps"),
      },
    ].flatMap((entry) =>
      entry.value != undefined && entry.playbackTime != undefined
        ? [
            {
              label: entry.label,
              playbackTime: entry.playbackTime,
              value: entry.value,
            },
          ]
        : [],
    );
  }, [activeData, timestamp]);

  const loadTimingEntries = React.useMemo<SnapshotSummaryEntry[]>(() => {
    if (firstActiveFrameDurationMs.current == undefined) {
      return [];
    }

    return [
      {
        label: "First active frame",
        summary: formatLoadTimingSummary(firstActiveFrameDurationMs.current),
      },
    ];
  }, [activeData, presence, timestamp]);

  const performanceSnapshot = React.useMemo(
    () =>
      buildPlaybackPerformanceSnapshot({
        currentPlaybackTime: activeData?.currentTime,
        demoCues: mvpCoverageState?.demoCues,
        criticalWarnings: mvpCoverageState?.criticalWarnings,
        blockedSurfaces: mvpCoverageState?.blockedSurfaces,
        blockedVisionSurfaces: mvpCoverageState?.blockedVisionSurfaces,
        blockedInspectionSurfaces: mvpCoverageState?.blockedInspectionSurfaces,
        memoryInfoEntries,
        loadTimingEntries,
        runtimeExtremaEntries,
      }),
    [
      activeData?.currentTime,
      loadTimingEntries,
      memoryInfoEntries,
      mvpCoverageState?.blockedSurfaces,
      mvpCoverageState?.blockedVisionSurfaces,
      mvpCoverageState?.blockedInspectionSurfaces,
      mvpCoverageState?.criticalWarnings,
      mvpCoverageState?.demoCues,
      runtimeExtremaEntries,
    ],
  );
  const demoFreezeSummary = React.useMemo(
    () =>
      buildDemoFreezeSummary({
        currentPlaybackTime: activeData?.currentTime,
        demoCues: mvpCoverageState?.demoCues,
        criticalWarnings: mvpCoverageState?.criticalWarnings,
        blockedSurfaces: mvpCoverageState?.blockedSurfaces,
        blockedVisionSurfaces: mvpCoverageState?.blockedVisionSurfaces,
        blockedInspectionSurfaces: mvpCoverageState?.blockedInspectionSurfaces,
        memoryInfoEntries,
        loadTimingEntries,
        runtimeExtremaEntries,
      }),
    [
      activeData?.currentTime,
      loadTimingEntries,
      memoryInfoEntries,
      mvpCoverageState?.blockedSurfaces,
      mvpCoverageState?.blockedVisionSurfaces,
      mvpCoverageState?.blockedInspectionSurfaces,
      mvpCoverageState?.criticalWarnings,
      mvpCoverageState?.demoCues,
      runtimeExtremaEntries,
    ],
  );

  return (
    <Stack flex="auto">
      <PanelToolbar />
      <Stack flex="auto" justifyContent="center" gap={2} padding={1}>
        <Stack direction="row" justifyContent="flex-end" gap={1}>
          <CopyButton size="small" getText={() => performanceSnapshot}>
            Copy performance snapshot
          </CopyButton>
          <CopyButton size="small" getText={() => demoFreezeSummary}>
            Copy demo freeze summary
          </CopyButton>
        </Stack>
        {mvpCoverageState?.demoCues ? (
          <Stack gap={1} paddingBottom={1}>
            <Typography variant="subtitle2">MVP performance baseline</Typography>
            {mvpCoverageState.demoCues.recommendedWindow ? (
              <>
                <Typography variant="body2" color="text.secondary">
                  Observe recommended segment{" "}
                  {formatTimeRaw(mvpCoverageState.demoCues.recommendedWindow.start)} -&gt;{" "}
                  {formatTimeRaw(mvpCoverageState.demoCues.recommendedWindow.end)} (
                  {formatDuration(mvpCoverageState.demoCues.recommendedWindow.duration)})
                </Typography>
                {mvpCoverageState.demoCues.checkpoints.map((cue) => (
                  <Stack
                    key={cue.key}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    gap={1}
                  >
                    <Stack gap={0.25}>
                      <Typography variant="body2">{cue.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {cue.focusLabel} at {formatTimeRaw(cue.time)}
                      </Typography>
                    </Stack>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => {
                        pausePlayback?.();
                        seekPlayback?.(cue.time);
                      }}
                    >
                      {`Jump to ${cue.label.toLowerCase()}`}
                    </Button>
                  </Stack>
                ))}
              </>
            ) : (
              <>
                <Typography variant="body2">Cue guidance unavailable for this sample</Typography>
                <Typography variant="caption" color="text.secondary">
                  {mvpCoverageState.demoCues.reason}
                </Typography>
              </>
            )}
            {mvpCoverageState.criticalWarnings && mvpCoverageState.criticalWarnings.length > 0 ? (
              <Stack gap={0.5}>
                <Typography variant="subtitle2">Critical sync risks</Typography>
                {mvpCoverageState.criticalWarnings.map((warning) => (
                  <Stack key={warning.label} gap={0.25}>
                    <Typography variant="body2">{warning.label}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {warning.reason}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            ) : undefined}
            {mvpCoverageState.blockedSurfaces ? (
              <Stack gap={0.5}>
                <Typography variant="subtitle2">Comparison surface readiness</Typography>
                {mvpCoverageState.blockedSurfaces.length > 0 ? (
                  mvpCoverageState.blockedSurfaces.map((surface) => (
                    <Stack key={surface.label} gap={0.25}>
                      <Typography variant="body2">{surface.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {describeBlockedSurface(surface)}
                      </Typography>
                    </Stack>
                  ))
                ) : (
                  <Typography variant="caption" color="text.secondary">
                    Human/object/robot comparison surfaces have the required topics and messages.
                  </Typography>
                )}
              </Stack>
            ) : undefined}
            {mvpCoverageState.blockedVisionSurfaces ? (
              <Stack gap={0.5}>
                <Typography variant="subtitle2">Vision surface readiness</Typography>
                {mvpCoverageState.blockedVisionSurfaces.length > 0 ? (
                  mvpCoverageState.blockedVisionSurfaces.map((surface) => (
                    <Stack key={surface.label} gap={0.25}>
                      <Typography variant="body2">{surface.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {describeBlockedSurface(surface)}
                      </Typography>
                    </Stack>
                  ))
                ) : (
                  <Typography variant="caption" color="text.secondary">
                    Vision demo surfaces have the required topics and messages.
                  </Typography>
                )}
              </Stack>
            ) : undefined}
            {mvpCoverageState.blockedInspectionSurfaces ? (
              <Stack gap={0.5}>
                <Typography variant="subtitle2">Inspection surface readiness</Typography>
                {mvpCoverageState.blockedInspectionSurfaces.length > 0 ? (
                  mvpCoverageState.blockedInspectionSurfaces.map((surface) => (
                    <Stack key={surface.label} gap={0.25}>
                      <Typography variant="body2">{surface.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {describeBlockedSurface(surface)}
                      </Typography>
                    </Stack>
                  ))
                ) : (
                  <Typography variant="caption" color="text.secondary">
                    Inspection support panels have the required topics and messages.
                  </Typography>
                )}
              </Stack>
            ) : undefined}
          </Stack>
        ) : undefined}
        {memoryInfoEntries.length > 0 ? (
          <Stack gap={0.5}>
            <Typography variant="subtitle2">Player memory footprint</Typography>
            {memoryInfoEntries.map((entry) => (
              <Stack key={entry.label} gap={0.25}>
                <Typography variant="body2">{entry.label}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {entry.summary}
                </Typography>
              </Stack>
            ))}
          </Stack>
        ) : undefined}
        {loadTimingEntries.length > 0 ? (
          <Stack gap={0.5}>
            <Typography variant="subtitle2">Load timing</Typography>
            {loadTimingEntries.map((entry) => (
              <Stack key={entry.label} gap={0.25}>
                <Typography variant="body2">{entry.label}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {entry.summary}
                </Typography>
              </Stack>
            ))}
          </Stack>
        ) : undefined}
        {runtimeExtremaEntries.length > 0 ? (
          <Stack gap={0.5}>
            <Typography variant="subtitle2">Runtime extrema</Typography>
            {runtimeExtremaEntries.map((entry) => (
              <Stack key={entry.label} gap={0.25}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                  <Stack gap={0.25}>
                    <Typography variant="body2">{entry.label}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {entry.value}
                    </Typography>
                  </Stack>
                  {seekPlayback ? (
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => {
                        pausePlayback?.();
                        seekPlayback(entry.playbackTime);
                      }}
                    >
                      {`Jump to ${entry.label.toLowerCase()}`}
                    </Button>
                  ) : undefined}
                </Stack>
              </Stack>
            ))}
          </Stack>
        ) : undefined}
        <PlaybackPerformanceItem
          points={perfPoints.current.speed}
          maximum={1.6}
          decimalPlaces={2}
          label={<>&times; realtime</>}
        />
        <PlaybackPerformanceItem
          points={perfPoints.current.framerate}
          maximum={30}
          decimalPlaces={1}
          label="fps"
        />
        <PlaybackPerformanceItem
          points={perfPoints.current.bagTimeMs}
          maximum={300}
          decimalPlaces={0}
          label="ms bag frame"
        />
        <PlaybackPerformanceItem
          points={perfPoints.current.megabitsPerSecond}
          maximum={100}
          decimalPlaces={1}
          label="Mbps"
        />
      </Stack>
    </Stack>
  );
}

function PlaybackPerformance() {
  const { topics } = useDataSourceInfo();
  const timestamp = Date.now();
  const activeData = useMessagePipeline(
    React.useCallback(({ playerState }) => playerState.activeData, []),
  );
  const presence = useMessagePipeline(
    React.useCallback(({ playerState }) => playerState.presence, []),
  );
  const memoryInfo = useMessagePipeline(
    React.useCallback(({ playerState }) => playerState.progress.memoryInfo, []),
  );
  const topicStats = useMessagePipeline(
    React.useCallback(
      ({ playerState }) => playerState.activeData?.topicStats ?? EMPTY_TOPIC_STATS,
      [],
    ),
  );
  const pausePlayback = useMessagePipeline((ctx) => ctx.pausePlayback);
  const seekPlayback = useMessagePipeline((ctx) => ctx.seekPlayback);
  const { getCurrentLayoutState, updateSharedPanelState } = useCurrentLayoutActions();
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);
  const ownsSharedState = React.useRef(false);
  const hasActiveData = activeData?.startTime != undefined;
  const fallbackMvpCoverageState = React.useMemo(
    () =>
      hasActiveData
        ? buildMvpCoverageSharedState(summarizeMvpCoverage(topics, topicStats))
        : EMPTY_MVP_COVERAGE_SHARED_STATE,
    [hasActiveData, topicStats, topics],
  );

  React.useEffect(() => {
    const latestSharedState = getCurrentLayoutState().sharedPanelState?.[
      MVP_COVERAGE_PANEL_TYPE
    ] as MvpCoverageSharedState | undefined;

    if (!hasActiveData) {
      ownsSharedState.current = false;
      if (!_.isEqual(latestSharedState, EMPTY_MVP_COVERAGE_SHARED_STATE)) {
        updateSharedPanelState(MVP_COVERAGE_PANEL_TYPE, EMPTY_MVP_COVERAGE_SHARED_STATE);
      }
      return;
    }

    const latestSharedStateMatchesFallback =
      latestSharedState != undefined && _.isEqual(latestSharedState, fallbackMvpCoverageState);

    if (latestSharedState != undefined && !latestSharedStateMatchesFallback) {
      ownsSharedState.current = false;
      return;
    }

    if (
      latestSharedState == undefined ||
      ownsSharedState.current ||
      latestSharedStateMatchesFallback
    ) {
      ownsSharedState.current = true;
      updateSharedPanelState(MVP_COVERAGE_PANEL_TYPE, fallbackMvpCoverageState);
    }
  }, [
    fallbackMvpCoverageState,
    getCurrentLayoutState,
    hasActiveData,
    updateSharedPanelState,
  ]);

  return (
    <UnconnectedPlaybackPerformance
      timestamp={timestamp}
      activeData={activeData}
      memoryInfo={memoryInfo}
      presence={presence}
      mvpCoverageState={hasActiveData ? (mvpCoverageState ?? fallbackMvpCoverageState) : undefined}
      pausePlayback={pausePlayback}
      seekPlayback={seekPlayback}
    />
  );
}

PlaybackPerformance.panelType = "PlaybackPerformance";
PlaybackPerformance.defaultConfig = {};

export default Panel(PlaybackPerformance);
