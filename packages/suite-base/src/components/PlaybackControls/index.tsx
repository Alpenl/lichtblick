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

import {
  ArrowRepeatAll20Regular,
  ArrowRepeatAllOff20Regular,
  Info20Regular,
  Next20Filled,
  Next20Regular,
  Pause20Filled,
  Pause20Regular,
  Play20Filled,
  Play20Regular,
  Previous20Filled,
  Previous20Regular,
} from "@fluentui/react-icons";
import { Button, Tooltip } from "@mui/material";
import { useCallback, useMemo, useState } from "react";

import { Time, compare } from "@lichtblick/rostime";
import { CreateEventDialog } from "@lichtblick/suite-base/components/CreateEventDialog";
import { DataSourceInfoView } from "@lichtblick/suite-base/components/DataSourceInfoView";
import EventIcon from "@lichtblick/suite-base/components/EventIcon";
import EventOutlinedIcon from "@lichtblick/suite-base/components/EventOutlinedIcon";
import HoverableIconButton from "@lichtblick/suite-base/components/HoverableIconButton";
import KeyListener from "@lichtblick/suite-base/components/KeyListener";
import {
  MessagePipelineContext,
  useMessagePipeline,
} from "@lichtblick/suite-base/components/MessagePipeline";
import SyncInstanceToggle from "@lichtblick/suite-base/components/PlaybackControls/SwitchSyncInstances/SyncInstanceToggle";
import { useStyles } from "@lichtblick/suite-base/components/PlaybackControls/index.style";
import { useDirectionalSeek } from "@lichtblick/suite-base/components/PlaybackControls/useDirectionalSeek";
import PlaybackSpeedControls from "@lichtblick/suite-base/components/PlaybackSpeedControls";
import Stack from "@lichtblick/suite-base/components/Stack";
import { useCurrentUser } from "@lichtblick/suite-base/context/BaseUserContext";
import {
  LayoutState,
  useCurrentLayoutSelector,
} from "@lichtblick/suite-base/context/CurrentLayoutContext";
import { EventsStore, useEvents } from "@lichtblick/suite-base/context/EventsContext";
import {
  MVP_COVERAGE_PANEL_TYPE,
  MvpCoverageCheckpoint,
  MvpCoverageBlockedSurface,
  MvpCoverageSharedState,
} from "@lichtblick/suite-base/panels/MvpCoverage/sharedState";
import {
  WorkspaceContextStore,
  useWorkspaceStore,
} from "@lichtblick/suite-base/context/Workspace/WorkspaceContext";
import { useWorkspaceActions } from "@lichtblick/suite-base/context/Workspace/useWorkspaceActions";
import { Player, PlayerPresence } from "@lichtblick/suite-base/players/types";
import BroadcastManager from "@lichtblick/suite-base/util/broadcast/BroadcastManager";

import PlaybackTimeDisplay from "./PlaybackTimeDisplay";
import { RepeatAdapter } from "./RepeatAdapter";
import Scrubber from "./Scrubber";

const selectPresence = (ctx: MessagePipelineContext) => ctx.playerState.presence;
const selectCurrentTime = (ctx: MessagePipelineContext) => ctx.playerState.activeData?.currentTime;
const selectEventsSupported = (store: EventsStore) => store.eventsSupported;
const selectPlaybackRepeat = (store: WorkspaceContextStore) => store.playbackControls.repeat;
const selectMvpCoverageState = (state: LayoutState) =>
  state.sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;

type PlaybackStatusBadge = {
  key: string;
  label: string;
  details: string;
  blocked?: boolean;
};

function summarizeLabels(labels: readonly string[], limit = 2): string {
  if (labels.length <= limit) {
    return labels.join(", ");
  }

  return `${labels.slice(0, limit).join(", ")} +${labels.length - limit}`;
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

type PlaybackControlsProps = Readonly<{
  play: NonNullable<Player["startPlayback"]>;
  pause: NonNullable<Player["pausePlayback"]>;
  seek: NonNullable<Player["seekPlayback"]>;
  playUntil?: Player["playUntil"];
  isPlaying: boolean;
  getTimeInfo: () => { startTime?: Time; endTime?: Time; currentTime?: Time };
}>;

export default function PlaybackControls({
  play,
  pause,
  seek,
  playUntil,
  isPlaying,
  getTimeInfo,
}: PlaybackControlsProps): React.JSX.Element {
  const presence = useMessagePipeline(selectPresence);
  const currentTime = useMessagePipeline(selectCurrentTime);

  const { classes, cx } = useStyles();
  const repeat = useWorkspaceStore(selectPlaybackRepeat);
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);
  const [createEventDialogOpen, setCreateEventDialogOpen] = useState(false);
  const { currentUserType } = useCurrentUser();
  const eventsSupported = useEvents(selectEventsSupported);

  const {
    playbackControlActions: { setRepeat },
  } = useWorkspaceActions();

  const toggleRepeat = useCallback(() => {
    setRepeat((old) => !old);
  }, [setRepeat]);

  const togglePlayPause = useCallback(() => {
    const { startTime: start, endTime: end, currentTime: current } = getTimeInfo();

    if (isPlaying) {
      pause();

      BroadcastManager.getInstance().postMessage({
        type: "pause",
        time: current!,
      });
    } else {
      // if we are at the end, we need to go back to start
      if (current && end && start && compare(current, end) >= 0) {
        seek(start);
      }
      play();

      BroadcastManager.getInstance().postMessage({
        type: "play",
        time: current!,
      });
    }
  }, [isPlaying, pause, getTimeInfo, play, seek]);

  const { seekForwardAction, seekBackwardAction } = useDirectionalSeek({
    seek,
    getTimeInfo,
    playUntil,
  });

  const keyDownHandlers = useMemo(
    () => ({
      " ": togglePlayPause,
      ArrowLeft: (ev: KeyboardEvent) => {
        seekBackwardAction(ev);
      },
      ArrowRight: (ev: KeyboardEvent) => {
        seekForwardAction(ev);
      },
    }),
    [seekBackwardAction, seekForwardAction, togglePlayPause],
  );

  const toggleCreateEventDialog = useCallback(() => {
    pause();
    setCreateEventDialogOpen((open) => !open);
  }, [pause]);

  const disableControls = presence === PlayerPresence.ERROR;
  const recommendedWindow = mvpCoverageState?.demoCues?.recommendedWindow;
  const demoCheckpoints = useMemo<readonly MvpCoverageCheckpoint[]>(
    () =>
      [...(mvpCoverageState?.demoCues?.checkpoints ?? [])].sort((left, right) =>
        compare(left.time, right.time),
      ),
    [mvpCoverageState],
  );
  const playbackStatusBadges = useMemo<PlaybackStatusBadge[]>(() => {
    const badges: PlaybackStatusBadge[] = [];

    if (mvpCoverageState?.demoCues && !mvpCoverageState.demoCues.ready) {
      badges.push({
        key: "cues",
        label: "Cue guidance unavailable",
        details: mvpCoverageState.demoCues.reason,
      });
    }

    if (mvpCoverageState?.criticalWarnings && mvpCoverageState.criticalWarnings.length > 0) {
      badges.push({
        key: "risks",
        label: `${mvpCoverageState.criticalWarnings.length} sync risk${
          mvpCoverageState.criticalWarnings.length === 1 ? "" : "s"
        }: ${summarizeLabels(mvpCoverageState.criticalWarnings.map((warning) => warning.label))}`,
        details: mvpCoverageState.criticalWarnings
          .map((warning) => `${warning.label}: ${warning.reason}`)
          .join(" | "),
      });
    }

    if (mvpCoverageState?.blockedSurfaces && mvpCoverageState.blockedSurfaces.length > 0) {
      badges.push({
        key: "comparison",
        label: `${mvpCoverageState.blockedSurfaces.length} comparison surface${
          mvpCoverageState.blockedSurfaces.length === 1 ? "" : "s"
        } blocked: ${summarizeLabels(
          mvpCoverageState.blockedSurfaces.map((surface) => surface.label),
        )}`,
        details: mvpCoverageState.blockedSurfaces
          .map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`)
          .join(" | "),
        blocked: true,
      });
    }

    if (
      mvpCoverageState?.blockedVisionSurfaces &&
      mvpCoverageState.blockedVisionSurfaces.length > 0
    ) {
      badges.push({
        key: "vision",
        label: `${mvpCoverageState.blockedVisionSurfaces.length} vision surface${
          mvpCoverageState.blockedVisionSurfaces.length === 1 ? "" : "s"
        } blocked: ${summarizeLabels(
          mvpCoverageState.blockedVisionSurfaces.map((surface) => surface.label),
        )}`,
        details: mvpCoverageState.blockedVisionSurfaces
          .map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`)
          .join(" | "),
        blocked: true,
      });
    }

    if (
      mvpCoverageState?.blockedInspectionSurfaces &&
      mvpCoverageState.blockedInspectionSurfaces.length > 0
    ) {
      badges.push({
        key: "inspection",
        label: `${mvpCoverageState.blockedInspectionSurfaces.length} inspection surface${
          mvpCoverageState.blockedInspectionSurfaces.length === 1 ? "" : "s"
        } blocked: ${summarizeLabels(
          mvpCoverageState.blockedInspectionSurfaces.map((surface) => surface.label),
        )}`,
        details: mvpCoverageState.blockedInspectionSurfaces
          .map((surface) => `${surface.label}: ${describeBlockedSurface(surface)}`)
          .join(" | "),
        blocked: true,
      });
    }

    return badges;
  }, [mvpCoverageState]);
  const seekToTime = useCallback(
    (time: Time) => {
      seek(time);
      BroadcastManager.getInstance().postMessage({
        type: "seek",
        time,
      });
    },
    [seek],
  );
  const jumpToRecommendedSegment = useCallback(() => {
    if (!recommendedWindow) {
      return;
    }

    seekToTime(recommendedWindow.start);
  }, [recommendedWindow, seekToTime]);
  const previousDemoCue = useMemo(() => {
    if (!currentTime) {
      return undefined;
    }

    return [...demoCheckpoints].reverse().find((cue) => compare(cue.time, currentTime) < 0);
  }, [currentTime, demoCheckpoints]);
  const nextDemoCue = useMemo(() => {
    if (!currentTime) {
      return undefined;
    }

    return demoCheckpoints.find((cue) => compare(cue.time, currentTime) > 0);
  }, [currentTime, demoCheckpoints]);

  const jumpToDemoCue = useCallback(
    (cue: MvpCoverageCheckpoint | undefined) => {
      if (!cue) {
        return;
      }

      seekToTime(cue.time);
    },
    [seekToTime],
  );
  const playToNextDemoCue = useCallback(() => {
    if (!playUntil || !nextDemoCue) {
      return;
    }

    playUntil(nextDemoCue.time);
    BroadcastManager.getInstance().postMessage({
      type: "playUntil",
      time: nextDemoCue.time,
    });
  }, [nextDemoCue, playUntil]);

  return (
    <>
      <RepeatAdapter play={play} seek={seek} repeatEnabled={repeat} />
      <KeyListener global keyDownHandlers={keyDownHandlers} />
      <div className={classes.root}>
        <div className={classes.scrubberWrapper}>
          <Scrubber onSeek={seek} />
        </div>
        {playbackStatusBadges.length > 0 ? (
          <div className={classes.statusRow} data-testid="mvp-playback-status">
            {playbackStatusBadges.map((badge) => (
              <div
                key={badge.key}
                className={cx(classes.statusBadge, {
                  [classes.statusBadgeBlocked]: badge.blocked,
                })}
                data-testid={`mvp-playback-status-${badge.key}`}
                title={badge.details}
              >
                {badge.label}
              </div>
            ))}
          </div>
        ) : undefined}
        <Stack direction="row" alignItems="center" flex={1} gap={1}>
          <Stack direction="row" alignItems="center" flex={1} gap={0.5}>
            {currentUserType !== "unauthenticated" && eventsSupported && (
              <HoverableIconButton
                size="small"
                title="Create event"
                icon={<EventOutlinedIcon />}
                activeIcon={<EventIcon />}
                onClick={toggleCreateEventDialog}
              />
            )}
            <Tooltip
              // A desired workflow is the ability to copy data source info text (start, end, duration)
              // from the tooltip. However, there's a UX quirk where the tooltip will close if the user
              // clicks on the <HoverableIconButton> and then goes to copy text from the tooltip.
              //
              // Disabling the focus listener fixes this quirk and the tooltip behaves as expected.
              // https://mui.com/material-ui/api/tooltip/#prop-disableFocusListener
              disableFocusListener
              classes={{ popper: classes.popper }}
              title={
                <Stack paddingY={0.75}>
                  <DataSourceInfoView disableSource />
                </Stack>
              }
            >
              <HoverableIconButton
                className={cx(classes.dataSourceInfoButton, {
                  [classes.disabled]: disableControls,
                })}
                size="small"
                icon={<Info20Regular />}
              />
            </Tooltip>
            <PlaybackTimeDisplay onSeek={seek} onPause={pause} />
          </Stack>
          <Stack direction="row" alignItems="center" gap={1}>
            <HoverableIconButton
              disabled={disableControls}
              size="small"
              title="Seek backward"
              icon={<Previous20Regular />}
              activeIcon={<Previous20Filled />}
              onClick={() => {
                seekBackwardAction();
              }}
              data-testid="seek-backward-button"
            />
            <HoverableIconButton
              disabled={disableControls}
              size="small"
              title={isPlaying ? "Pause" : "Play"}
              onClick={togglePlayPause}
              icon={isPlaying ? <Pause20Regular /> : <Play20Regular />}
              activeIcon={isPlaying ? <Pause20Filled /> : <Play20Filled />}
              data-testid="play-button"
            />
            <HoverableIconButton
              disabled={disableControls}
              size="small"
              title="Seek forward"
              icon={<Next20Regular />}
              activeIcon={<Next20Filled />}
              onClick={() => {
                seekForwardAction();
              }}
              data-testid="seek-forward-button"
            />
            {recommendedWindow ? (
              <Button
                size="small"
                variant="outlined"
                onClick={jumpToRecommendedSegment}
                disabled={disableControls}
              >
                Jump to demo segment
              </Button>
            ) : undefined}
            {playUntil && demoCheckpoints.length > 0 ? (
              <Button
                size="small"
                variant="outlined"
                onClick={playToNextDemoCue}
                disabled={disableControls || !nextDemoCue}
              >
                Play to next demo cue
              </Button>
            ) : undefined}
            {demoCheckpoints.length > 0 ? (
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  jumpToDemoCue(previousDemoCue);
                }}
                disabled={disableControls || !previousDemoCue}
              >
                Previous demo cue
              </Button>
            ) : undefined}
            {demoCheckpoints.length > 0 ? (
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  jumpToDemoCue(nextDemoCue);
                }}
                disabled={disableControls || !nextDemoCue}
              >
                Next demo cue
              </Button>
            ) : undefined}
          </Stack>
          <Stack direction="row" flex={1} alignItems="center" justifyContent="flex-end" gap={0.5}>
            <SyncInstanceToggle />
            <HoverableIconButton
              size="small"
              title="Loop playback"
              color={repeat ? "primary" : "inherit"}
              onClick={toggleRepeat}
              icon={repeat ? <ArrowRepeatAll20Regular /> : <ArrowRepeatAllOff20Regular />}
            />
            <PlaybackSpeedControls />
          </Stack>
        </Stack>
        {createEventDialogOpen && eventsSupported && (
          <CreateEventDialog onClose={toggleCreateEventDialog} />
        )}
      </div>
    </>
  );
}
