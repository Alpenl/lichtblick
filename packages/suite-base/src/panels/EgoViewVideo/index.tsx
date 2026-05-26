// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { Button, Divider, Typography } from "@mui/material";
import { useCallback, useMemo } from "react";
import { makeStyles } from "tss-react/mui";

import { parseMessagePath } from "@lichtblick/message-path";
import { Immutable } from "@lichtblick/suite";
import { useDataSourceInfo, useMessagesByTopic } from "@lichtblick/suite-base/PanelAPI";
import EmptyState from "@lichtblick/suite-base/components/EmptyState";
import {
  MessagePipelineContext,
  useMessagePipeline,
} from "@lichtblick/suite-base/components/MessagePipeline";
import Panel from "@lichtblick/suite-base/components/Panel";
import { usePanelContext } from "@lichtblick/suite-base/components/PanelContext";
import PanelToolbar from "@lichtblick/suite-base/components/PanelToolbar";
import Stack from "@lichtblick/suite-base/components/Stack";
import { useCurrentLayoutSelector } from "@lichtblick/suite-base/context/CurrentLayoutContext";
import {
  MVP_COVERAGE_PANEL_TYPE,
  MvpCoverageBlockedSurface,
  MvpCoverageSharedState,
  getAllBlockedSurfaces,
} from "@lichtblick/suite-base/panels/MvpCoverage/sharedState";
import { getTopicHealthIssue } from "@lichtblick/suite-base/panels/RawMessagesCommon/topicHealth";
import { TopicStats } from "@lichtblick/suite-base/players/types";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const selectMvpCoverageState = (state: {
  sharedPanelState?: Record<string, unknown>;
}): MvpCoverageSharedState | undefined =>
  state.sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;

const useStyles = makeStyles()((theme) => ({
  body: {
    overflowY: "auto",
  },
  card: {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(1.5),
    backgroundColor: theme.palette.background.paper,
  },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 160px) minmax(0, 1fr)",
    gap: theme.spacing(1.5),
    alignItems: "start",
  },
}));

type EgoViewVideoPanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  lichtblickPanelTitle?: string;
};

type EgoViewVideoPanelProps = {
  config: Immutable<EgoViewVideoPanelConfig>;
  saveConfig: SaveConfig<EgoViewVideoPanelConfig>;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
};

function getTopicHealthMessage(topicHealthIssue: { status: string; message: string }): string {
  if (topicHealthIssue.status === "empty") {
    return `${topicHealthIssue.message}\nEgoView inspection stays blank, and the default vision demo loses the egocentric stream until this topic publishes image messages.`;
  }

  return `${topicHealthIssue.message}\nEgoView inspection and the default vision demo stay blocked until this topic resolves to foxglove.CompressedImage.`;
}

function selectTopicStats(ctx: MessagePipelineContext) {
  return ctx.playerState.activeData?.topicStats ?? EMPTY_TOPIC_STATS;
}

function surfaceTouchesTopic(surface: MvpCoverageBlockedSurface, topicName: string): boolean {
  return (
    surface.missingTopics.includes(topicName) ||
    surface.invalidTopics.includes(topicName) ||
    surface.emptyTopics.includes(topicName)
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

function getByteLength(value: unknown): number | undefined {
  if (ArrayBuffer.isView(value)) {
    return value.byteLength;
  }
  if (value instanceof ArrayBuffer) {
    return value.byteLength;
  }
  if (Array.isArray(value)) {
    return value.length;
  }
  return undefined;
}

function buildSummaryEntries(message: Record<string, unknown>): SummaryEntry[] {
  const frameId =
    typeof message.frame_id === "string" && message.frame_id.length > 0
      ? message.frame_id
      : "Unavailable";
  const format =
    typeof message.format === "string" && message.format.length > 0
      ? message.format
      : "Unavailable";
  const payloadBytes = getByteLength(message.data);

  return [
    { key: "frame", label: "Frame", value: frameId },
    { key: "format", label: "Format", value: format },
    {
      key: "payload",
      label: "Payload",
      value: payloadBytes != undefined ? `${payloadBytes} bytes` : "Unavailable",
    },
  ];
}

function EgoViewVideoPanel(_props: EgoViewVideoPanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);
  const { topicPath, expectedSchemaName } = _props.config;

  const topicName = useMemo(() => parseMessagePath(topicPath)?.topicName, [topicPath]);
  const topic = useMemo(
    () => (topicName ? topics.find((candidate) => candidate.name === topicName) : undefined),
    [topicName, topics],
  );
  const topicHealthIssue = useMemo(() => {
    if (topicPath.length === 0) {
      return undefined;
    }
    return getTopicHealthIssue({
      topicName,
      topic,
      expectedSchemaName,
      datatypes,
      topicStats,
    });
  }, [datatypes, expectedSchemaName, topic, topicName, topicPath.length, topicStats]);

  const messagesByTopic = useMessagesByTopic({
    topics: topicName ? [topicName] : [],
    historySize: 1,
  });
  const latestVideoMessage = topicName ? messagesByTopic[topicName]?.[0] : undefined;

  const summaryEntries = useMemo(() => {
    const payload = latestVideoMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }
    return buildSummaryEntries(payload as Record<string, unknown>);
  }, [latestVideoMessage]);
  const tfSyncRisks = useMemo(
    () =>
      (mvpCoverageState?.criticalWarnings ?? []).filter((warning) => warning.topics.includes("/tf")),
    [mvpCoverageState?.criticalWarnings],
  );
  const blockedDownstreamSurfaces = useMemo(() => {
    if (!topicName) {
      return [];
    }

    return getAllBlockedSurfaces(mvpCoverageState).filter((surface) =>
      surfaceTouchesTopic(surface, topicName),
    );
  }, [mvpCoverageState, topicName]);

  const openRawVideoPayload = useCallback(() => {
    if (!topicName) {
      return;
    }

    openSiblingPanel({
      panelType: "RawMessages",
      updateIfExists: true,
      siblingConfigCreator: (config) => ({
        ...config,
        topicPath: topicName,
        expectedSchemaName,
        lichtblickPanelTitle: "EgoView Video Raw Messages",
      }),
    });
  }, [expectedSchemaName, openSiblingPanel, topicName]);

  if (topicPath.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No EgoView video topic configured.</EmptyState>
      </>
    );
  }

  if (topicHealthIssue) {
    if (blockedDownstreamSurfaces.length === 0) {
      return (
        <>
          <PanelToolbar />
          <EmptyState>{getTopicHealthMessage(topicHealthIssue)}</EmptyState>
        </>
      );
    }

    return (
      <>
        <PanelToolbar />
        <Stack className={classes.body} fullHeight padding={2} gap={2}>
          <EmptyState>{getTopicHealthMessage(topicHealthIssue)}</EmptyState>
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Blocked downstream surfaces</Typography>
            {blockedDownstreamSurfaces.map((surface) => (
              <Stack key={`${surface.label}-${describeBlockedSurface(surface)}`} gap={0.25}>
                <Typography variant="body2" color="warning.main">
                  {surface.label}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {describeBlockedSurface(surface)}
                </Typography>
              </Stack>
            ))}
          </Stack>
        </Stack>
      </>
    );
  }

  if (!latestVideoMessage) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>Waiting for next EgoView video…</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">EgoView video summary</Typography>
          <Typography variant="body2" color="text.secondary">
            Latest payload from {topicName}
          </Typography>
          <Stack direction="row" justifyContent="flex-start">
            <Button size="small" variant="outlined" onClick={openRawVideoPayload}>
              Open raw video payload
            </Button>
          </Stack>
        </Stack>

        <Stack className={classes.card} gap={1.5}>
          {summaryEntries.map((entry) => (
            <div key={entry.key} className={classes.row}>
              <Typography variant="subtitle2">{entry.label}</Typography>
              <Typography variant="body2">{entry.value}</Typography>
            </div>
          ))}
        </Stack>

        {tfSyncRisks.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">MVP sync risks</Typography>
            {tfSyncRisks.map((warning) => (
              <Stack key={`${warning.label}-${warning.reason}`} gap={0.25}>
                <Typography variant="body2" color="warning.main">
                  {warning.label}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {warning.reason}
                </Typography>
              </Stack>
            ))}
          </Stack>
        ) : undefined}
      </Stack>
    </>
  );
}

export const defaultConfig: EgoViewVideoPanelConfig = {
  topicPath: "/mvp/camera/egoview/compressed",
  expectedSchemaName: "foxglove.CompressedImage",
  lichtblickPanelTitle: "EgoView Video",
};

export default Panel(
  Object.assign(EgoViewVideoPanel, {
    panelType: "EgoViewVideo",
    defaultConfig,
  }),
);
