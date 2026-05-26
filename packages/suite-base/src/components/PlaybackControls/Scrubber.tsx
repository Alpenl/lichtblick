// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { Fade, PopperProps, Tooltip } from "@mui/material";
import { alpha } from "@mui/material/styles";
import type { Instance } from "@popperjs/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLatest } from "react-use";
import { makeStyles } from "tss-react/mui";
import { v4 as uuidv4 } from "uuid";

import {
  subtract as subtractTimes,
  add as addTimes,
  compare,
  toSec,
  fromSec,
  Time,
} from "@lichtblick/rostime";
import {
  MessagePipelineContext,
  useMessagePipeline,
} from "@lichtblick/suite-base/components/MessagePipeline";
import Stack from "@lichtblick/suite-base/components/Stack";
import {
  LayoutState,
  useCurrentLayoutSelector,
} from "@lichtblick/suite-base/context/CurrentLayoutContext";
import {
  useClearHoverValue,
  useSetHoverValue,
} from "@lichtblick/suite-base/context/TimelineInteractionStateContext";
import {
  MVP_COVERAGE_PANEL_TYPE,
  MvpCoverageBlockedSurface,
  MvpCoverageSharedState,
} from "@lichtblick/suite-base/panels/MvpCoverage/sharedState";
import { PlayerPresence } from "@lichtblick/suite-base/players/types";
import BroadcastManager from "@lichtblick/suite-base/util/broadcast/BroadcastManager";

import { EventsOverlay } from "./EventsOverlay";
import PlaybackBarHoverTicks from "./PlaybackBarHoverTicks";
import { PlaybackControlsTooltipContent } from "./PlaybackControlsTooltipContent";
import { ProgressPlot } from "./ProgressPlot";
import Slider, { HoverOverEvent } from "./Slider";

const useStyles = makeStyles()((theme) => ({
  marker: {
    backgroundColor: theme.palette.text.primary,
    position: "absolute",
    height: 16,
    borderRadius: 1,
    width: 2,
    transform: "translate(-50%, 0)",
  },
  track: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: theme.palette.action.focus,
  },
  trackDisabled: {
    opacity: theme.palette.action.disabledOpacity,
  },
  cueOverlay: {
    inset: 0,
    pointerEvents: "none",
    position: "absolute",
  },
  cueTick: {
    appearance: "none",
    backgroundColor: theme.palette.info.main,
    border: 0,
    borderRadius: 1,
    cursor: "pointer",
    height: 12,
    padding: 0,
    pointerEvents: "auto",
    position: "absolute",
    top: 10,
    transform: "translate(-50%, 0)",
    width: 2,
    "&:focus-visible": {
      outline: `2px solid ${theme.palette.info.light}`,
      outlineOffset: 2,
    },
  },
  cueWindow: {
    backgroundColor: alpha(theme.palette.info.main, 0.24),
    border: `1px solid ${alpha(theme.palette.info.main, 0.48)}`,
    borderRadius: 999,
    boxSizing: "border-box",
    height: 10,
    position: "absolute",
    top: 11,
  },
  cueWindowUnavailable: {
    backgroundColor: alpha(theme.palette.warning.main, 0.18),
    border: `1px dashed ${alpha(theme.palette.warning.main, 0.56)}`,
    borderRadius: 999,
    boxSizing: "border-box",
    height: 10,
    position: "absolute",
    top: 11,
  },
  syncRiskWindow: {
    backgroundColor: alpha(theme.palette.error.main, 0.18),
    border: `1px solid ${alpha(theme.palette.error.main, 0.48)}`,
    borderRadius: 999,
    boxSizing: "border-box",
    height: 10,
    position: "absolute",
    top: 11,
  },
  visionBlockedWindow: {
    backgroundColor: alpha(theme.palette.warning.main, 0.18),
    border: `1px solid ${alpha(theme.palette.warning.main, 0.48)}`,
    borderRadius: 999,
    boxSizing: "border-box",
    height: 10,
    position: "absolute",
    top: 11,
  },
  comparisonBlockedWindow: {
    backgroundColor: alpha(theme.palette.secondary.main, 0.16),
    border: `1px solid ${alpha(theme.palette.secondary.main, 0.4)}`,
    borderRadius: 999,
    boxSizing: "border-box",
    height: 10,
    position: "absolute",
    top: 11,
  },
  inspectionBlockedWindow: {
    backgroundColor: alpha(theme.palette.warning.dark, 0.16),
    border: `1px solid ${alpha(theme.palette.warning.dark, 0.42)}`,
    borderRadius: 999,
    boxSizing: "border-box",
    height: 10,
    position: "absolute",
    top: 11,
  },
}));

const selectStartTime = (ctx: MessagePipelineContext) => ctx.playerState.activeData?.startTime;
const selectCurrentTime = (ctx: MessagePipelineContext) => ctx.playerState.activeData?.currentTime;
const selectEndTime = (ctx: MessagePipelineContext) => ctx.playerState.activeData?.endTime;
const selectRanges = (ctx: MessagePipelineContext) =>
  ctx.playerState.progress.fullyLoadedFractionRanges;
const selectPresence = (ctx: MessagePipelineContext) => ctx.playerState.presence;
const selectMvpCoverageState = (state: LayoutState) =>
  state.sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;

type Props = {
  onSeek: (seekTo: Time) => void;
};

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

export default function Scrubber(props: Props): React.JSX.Element {
  const { onSeek } = props;
  const { classes, cx } = useStyles();

  const [hoverComponentId] = useState<string>(() => uuidv4());

  const startTime = useMessagePipeline(selectStartTime);
  const currentTime = useMessagePipeline(selectCurrentTime);
  const endTime = useMessagePipeline(selectEndTime);
  const presence = useMessagePipeline(selectPresence);
  const ranges = useMessagePipeline(selectRanges);
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);

  const setHoverValue = useSetHoverValue();

  type HoverInfo = {
    stamp: Time;
    clientX: number;
    clientY: number;
  };
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | undefined>();
  const latestHoverInfo = useLatest(hoverInfo);

  const latestStartTime = useLatest(startTime);
  const latestEndTime = useLatest(endTime);

  const seekToTime = useCallback(
    (timeToSeek: Time) => {
      onSeek(timeToSeek);
      BroadcastManager.getInstance().postMessage({
        type: "seek",
        time: timeToSeek,
      });
    },
    [onSeek],
  );

  const onChange = useCallback(
    (fraction: number) => {
      if (!latestStartTime.current || !latestEndTime.current) {
        return;
      }
      const timeToSeek = addTimes(
        latestStartTime.current,
        fromSec(fraction * toSec(subtractTimes(latestEndTime.current, latestStartTime.current))),
      );
      seekToTime(timeToSeek);
    },
    [latestEndTime, latestStartTime, seekToTime],
  );

  const onHoverOver = useCallback(
    ({ fraction, clientX, clientY }: HoverOverEvent) => {
      if (!latestStartTime.current || !latestEndTime.current) {
        return;
      }
      const duration = toSec(subtractTimes(latestEndTime.current, latestStartTime.current));
      const timeFromStart = fromSec(fraction * duration);
      setHoverInfo({ stamp: addTimes(latestStartTime.current, timeFromStart), clientX, clientY });
      setHoverValue({
        componentId: hoverComponentId,
        type: "PLAYBACK_SECONDS",
        value: toSec(timeFromStart),
      });
    },
    [hoverComponentId, latestEndTime, latestStartTime, setHoverValue],
  );

  const clearHoverValue = useClearHoverValue();

  const onHoverOut = useCallback(() => {
    clearHoverValue(hoverComponentId);
    setHoverInfo(undefined);
  }, [clearHoverValue, hoverComponentId]);

  // Clean up the hover value when we are unmounted -- important for storybook.
  useEffect(() => onHoverOut, [onHoverOut]);

  const renderSlider = useCallback(
    (val?: number) => {
      if (val == undefined) {
        return undefined;
      }
      return <div className={classes.marker} style={{ left: `${val * 100}%` }} />;
    },
    [classes.marker],
  );

  const min = startTime && toSec(startTime);
  const max = endTime && toSec(endTime);
  const fraction =
    currentTime && startTime && endTime
      ? toSec(subtractTimes(currentTime, startTime)) / toSec(subtractTimes(endTime, startTime))
      : undefined;

  const loading = presence === PlayerPresence.INITIALIZING || presence === PlayerPresence.BUFFERING;
  const demoCueMarkers = useMemo(() => {
    if (!startTime || !endTime) {
      return [];
    }

    const duration = toSec(subtractTimes(endTime, startTime));
    if (duration <= 0) {
      return [];
    }

    return (mvpCoverageState?.demoCues?.checkpoints ?? []).flatMap((cue) => {
      if (compare(cue.time, startTime) < 0 || compare(cue.time, endTime) > 0) {
        return [];
      }

      return [
        {
          ...cue,
          fraction: toSec(subtractTimes(cue.time, startTime)) / duration,
        },
      ];
    });
  }, [endTime, mvpCoverageState, startTime]);
  const recommendedDemoWindow = useMemo(() => {
    if (!startTime || !endTime) {
      return undefined;
    }

    const recommendedWindow = mvpCoverageState?.demoCues?.recommendedWindow;
    if (!recommendedWindow) {
      return undefined;
    }

    const duration = toSec(subtractTimes(endTime, startTime));
    if (duration <= 0) {
      return undefined;
    }

    if (
      compare(recommendedWindow.end, startTime) <= 0 ||
      compare(recommendedWindow.start, endTime) >= 0
    ) {
      return undefined;
    }

    const clampedStart =
      compare(recommendedWindow.start, startTime) < 0 ? startTime : recommendedWindow.start;
    const clampedEnd =
      compare(recommendedWindow.end, endTime) > 0 ? endTime : recommendedWindow.end;

    if (compare(clampedEnd, clampedStart) <= 0) {
      return undefined;
    }

    return {
      left: toSec(subtractTimes(clampedStart, startTime)) / duration,
      width: toSec(subtractTimes(clampedEnd, clampedStart)) / duration,
    };
  }, [endTime, mvpCoverageState, startTime]);
  const criticalSyncRiskOverlayTitle = useMemo(() => {
    const warnings = mvpCoverageState?.criticalWarnings ?? [];
    if (warnings.length === 0) {
      return undefined;
    }
    return warnings.map((warning) => `${warning.label}: ${warning.reason}`).join(" | ");
  }, [mvpCoverageState?.criticalWarnings]);
  const blockedVisionOverlayTitle = useMemo(() => {
    if (criticalSyncRiskOverlayTitle) {
      return undefined;
    }
    const blockedVisionSurfaces = mvpCoverageState?.blockedVisionSurfaces ?? [];
    if (blockedVisionSurfaces.length === 0) {
      return undefined;
    }
    return blockedVisionSurfaces
      .map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`)
      .join(" | ");
  }, [criticalSyncRiskOverlayTitle, mvpCoverageState?.blockedVisionSurfaces]);
  const blockedComparisonOverlayTitle = useMemo(() => {
    if (criticalSyncRiskOverlayTitle || blockedVisionOverlayTitle) {
      return undefined;
    }
    const blockedComparisonSurfaces = mvpCoverageState?.blockedSurfaces ?? [];
    if (blockedComparisonSurfaces.length === 0) {
      return undefined;
    }
    return blockedComparisonSurfaces
      .map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`)
      .join(" | ");
  }, [
    blockedVisionOverlayTitle,
    criticalSyncRiskOverlayTitle,
    mvpCoverageState?.blockedSurfaces,
  ]);
  const blockedInspectionOverlayTitle = useMemo(() => {
    if (
      criticalSyncRiskOverlayTitle ||
      blockedVisionOverlayTitle ||
      blockedComparisonOverlayTitle
    ) {
      return undefined;
    }
    const blockedInspectionSurfaces = mvpCoverageState?.blockedInspectionSurfaces ?? [];
    if (blockedInspectionSurfaces.length === 0) {
      return undefined;
    }
    return blockedInspectionSurfaces
      .map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`)
      .join(" | ");
  }, [
    blockedComparisonOverlayTitle,
    blockedVisionOverlayTitle,
    criticalSyncRiskOverlayTitle,
    mvpCoverageState?.blockedInspectionSurfaces,
  ]);
  const unavailableCueOverlayTitle = useMemo(() => {
    const demoCues = mvpCoverageState?.demoCues;
    if (
      criticalSyncRiskOverlayTitle ||
      blockedVisionOverlayTitle ||
      blockedComparisonOverlayTitle ||
      blockedInspectionOverlayTitle ||
      !demoCues ||
      demoCues.ready !== false ||
      recommendedDemoWindow ||
      !demoCues.reason
    ) {
      return undefined;
    }
    return demoCues.reason;
  }, [
    blockedComparisonOverlayTitle,
    blockedInspectionOverlayTitle,
    blockedVisionOverlayTitle,
    criticalSyncRiskOverlayTitle,
    mvpCoverageState,
    recommendedDemoWindow,
  ]);
  const showRecommendedDemoWindow =
    recommendedDemoWindow != undefined &&
    !criticalSyncRiskOverlayTitle &&
    !blockedVisionOverlayTitle &&
    !blockedComparisonOverlayTitle &&
    !blockedInspectionOverlayTitle;

  const popperRef = React.useRef<Instance>(ReactNull);

  const isHovered = hoverInfo != undefined;
  const popperProps: Partial<PopperProps> = useMemo(
    () => ({
      open: isHovered, // Keep the tooltip visible while dragging even when the mouse is outside the playback bar
      popperRef,
      modifiers: [
        {
          name: "computeStyles",
          options: {
            gpuAcceleration: false, // Fixes hairline seam on arrow in chrome.
          },
        },
        {
          name: "offset",
          options: {
            // Offset popper to hug the track better.
            offset: [0, 4],
          },
        },
      ],
      anchorEl: {
        getBoundingClientRect: () => {
          return new DOMRect(
            latestHoverInfo.current?.clientX ?? 0,
            latestHoverInfo.current?.clientY ?? 0,
            0,
            0,
          );
        },
      },
    }),
    [isHovered, latestHoverInfo],
  );

  useEffect(() => {
    if (popperRef.current != undefined) {
      void popperRef.current.update();
    }
  }, [hoverInfo]);

  return (
    <Tooltip
      title={
        hoverInfo != undefined ? <PlaybackControlsTooltipContent stamp={hoverInfo.stamp} /> : ""
      }
      placement="top"
      disableInteractive
      slots={{ transition: Fade }}
      slotProps={{ transition: { timeout: 0 }, popper: popperProps }}
    >
      <Stack
        direction="row"
        flexGrow={1}
        alignItems="center"
        position="relative"
        style={{ height: 32 }}
      >
        <div className={cx(classes.track, { [classes.trackDisabled]: !startTime })} />
        <Stack position="absolute" flex="auto" fullWidth style={{ height: 6 }}>
          <ProgressPlot loading={loading} availableRanges={ranges} />
        </Stack>
        <Stack fullHeight fullWidth position="absolute" flex={1} data-testid="playback-slider">
          <Slider
            disabled={min == undefined || max == undefined}
            fraction={fraction}
            onHoverOver={onHoverOver}
            onHoverOut={onHoverOut}
            onChange={onChange}
            renderSlider={renderSlider}
          />
        </Stack>
        <div className={classes.cueOverlay}>
          {criticalSyncRiskOverlayTitle ? (
            <div
              className={classes.syncRiskWindow}
              data-testid="mvp-sync-risk-overlay"
              style={{
                left: "0%",
                width: "100%",
              }}
              title={criticalSyncRiskOverlayTitle}
            />
          ) : undefined}
          {blockedVisionOverlayTitle ? (
            <div
              className={classes.visionBlockedWindow}
              data-testid="mvp-vision-blocked-overlay"
              style={{
                left: "0%",
                width: "100%",
              }}
              title={blockedVisionOverlayTitle}
            />
          ) : undefined}
          {blockedComparisonOverlayTitle ? (
            <div
              className={classes.comparisonBlockedWindow}
              data-testid="mvp-comparison-blocked-overlay"
              style={{
                left: "0%",
                width: "100%",
              }}
              title={blockedComparisonOverlayTitle}
            />
          ) : undefined}
          {blockedInspectionOverlayTitle ? (
            <div
              className={classes.inspectionBlockedWindow}
              data-testid="mvp-inspection-blocked-overlay"
              style={{
                left: "0%",
                width: "100%",
              }}
              title={blockedInspectionOverlayTitle}
            />
          ) : undefined}
          {unavailableCueOverlayTitle ? (
            <div
              className={classes.cueWindowUnavailable}
              data-testid="mvp-demo-window-unavailable"
              style={{
                left: "0%",
                width: "100%",
              }}
              title={unavailableCueOverlayTitle}
            />
          ) : undefined}
          {showRecommendedDemoWindow ? (
            <div
              className={classes.cueWindow}
              data-testid="mvp-demo-window"
              style={{
                left: `${recommendedDemoWindow.left * 100}%`,
                width: `${recommendedDemoWindow.width * 100}%`,
              }}
              title="Recommended playback window"
            />
          ) : undefined}
          {demoCueMarkers.map((cue) => (
            <button
              key={cue.key}
              type="button"
              className={classes.cueTick}
              data-testid={`mvp-demo-cue-${cue.key}`}
              style={{ left: `${cue.fraction * 100}%` }}
              aria-label={`Jump to ${cue.label.toLowerCase()}`}
              onClick={() => {
                seekToTime(cue.time);
              }}
              title={cue.label}
            />
          ))}
        </div>
        <EventsOverlay />
        <PlaybackBarHoverTicks componentId={hoverComponentId} />
      </Stack>
    </Tooltip>
  );
}
