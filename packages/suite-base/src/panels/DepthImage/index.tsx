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
const INSPECTION_SURFACE_LABEL = "Inspection / Depth Image";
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

type DepthImagePanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  calibrationTopicPath: string;
  calibrationExpectedSchemaName?: string;
  lichtblickPanelTitle?: string;
};

type DepthImagePanelProps = {
  config: Immutable<DepthImagePanelConfig>;
  saveConfig: SaveConfig<DepthImagePanelConfig>;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
};

type WarningEntry = {
  summary: string;
  details: string;
};

function getTopicHealthMessage(topicHealthIssue: { status: string; message: string }): string {
  if (topicHealthIssue.status === "empty") {
    return `${topicHealthIssue.message}\nDepth inspection stays blank, and the default depth surface stays blocked until this topic publishes raw image messages.`;
  }

  return `${topicHealthIssue.message}\nDepth inspection and the default depth surface stay blocked until this topic resolves to foxglove.RawImage.`;
}

function getCalibrationHealthMessage(topicHealthIssue: { message: string }): string {
  return `${topicHealthIssue.message}\nDepth surface calibration stays blocked until fixed camera calibration messages are healthy.`;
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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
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
  const encoding =
    typeof message.encoding === "string" && message.encoding.length > 0
      ? message.encoding
      : "Unavailable";
  const resolution =
    isFiniteNumber(message.width) && isFiniteNumber(message.height)
      ? `${message.width} x ${message.height}`
      : "Unavailable";
  const step = isFiniteNumber(message.step) ? `${message.step} bytes/row` : "Unavailable";
  const payloadBytes = getByteLength(message.data);

  return [
    { key: "frame", label: "Frame", value: frameId },
    { key: "encoding", label: "Encoding", value: encoding },
    { key: "resolution", label: "Resolution", value: resolution },
    { key: "step", label: "Step", value: step },
    {
      key: "payload",
      label: "Payload",
      value: payloadBytes != undefined ? `${payloadBytes} bytes` : "Unavailable",
    },
  ];
}

function buildCalibrationWarnings({
  depthMessage,
  calibrationMessage,
}: {
  depthMessage: Record<string, unknown>;
  calibrationMessage: Record<string, unknown>;
}): WarningEntry[] {
  const warnings: WarningEntry[] = [];

  const depthFrameId = depthMessage.frame_id;
  const calibrationFrameId = calibrationMessage.frame_id;
  if (
    typeof depthFrameId === "string" &&
    typeof calibrationFrameId === "string" &&
    depthFrameId.length > 0 &&
    calibrationFrameId.length > 0 &&
    depthFrameId !== calibrationFrameId
  ) {
    warnings.push({
      summary: "Calibration frame_id does not match depth image.",
      details: `depth frame_id=${depthFrameId}, calibration frame_id=${calibrationFrameId}`,
    });
  }

  const depthWidth = depthMessage.width;
  const depthHeight = depthMessage.height;
  const calibrationWidth = calibrationMessage.width;
  const calibrationHeight = calibrationMessage.height;
  if (
    isFiniteNumber(depthWidth) &&
    isFiniteNumber(depthHeight) &&
    isFiniteNumber(calibrationWidth) &&
    isFiniteNumber(calibrationHeight) &&
    (depthWidth !== calibrationWidth || depthHeight !== calibrationHeight)
  ) {
    warnings.push({
      summary: "Calibration resolution does not match depth image.",
      details: `depth ${depthWidth} x ${depthHeight}, calibration ${calibrationWidth} x ${calibrationHeight}`,
    });
  }

  return warnings;
}

function DepthImagePanel(_props: DepthImagePanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);
  const { topicPath, expectedSchemaName, calibrationTopicPath, calibrationExpectedSchemaName } =
    _props.config;

  const topicName = useMemo(() => parseMessagePath(topicPath)?.topicName, [topicPath]);
  const calibrationTopicName = useMemo(
    () => parseMessagePath(calibrationTopicPath)?.topicName,
    [calibrationTopicPath],
  );
  const topic = useMemo(
    () => (topicName ? topics.find((candidate) => candidate.name === topicName) : undefined),
    [topicName, topics],
  );
  const calibrationTopic = useMemo(
    () =>
      calibrationTopicName
        ? topics.find((candidate) => candidate.name === calibrationTopicName)
        : undefined,
    [calibrationTopicName, topics],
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
  const calibrationHealthIssue = useMemo(() => {
    if (calibrationTopicPath.length === 0) {
      return undefined;
    }
    return getTopicHealthIssue({
      topicName: calibrationTopicName,
      topic: calibrationTopic,
      expectedSchemaName: calibrationExpectedSchemaName,
      datatypes,
      topicStats,
    });
  }, [
    calibrationExpectedSchemaName,
    calibrationTopic,
    calibrationTopicName,
    calibrationTopicPath.length,
    datatypes,
    topicStats,
  ]);

  const messagesByTopic = useMessagesByTopic({
    topics: [topicName, calibrationTopicName].filter((name): name is string => name != undefined),
    historySize: 1,
  });
  const latestDepthMessage = topicName ? messagesByTopic[topicName]?.[0] : undefined;
  const latestCalibrationMessage = calibrationTopicName
    ? messagesByTopic[calibrationTopicName]?.[0]
    : undefined;

  const summaryEntries = useMemo(() => {
    const payload = latestDepthMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }
    return buildSummaryEntries(payload as Record<string, unknown>);
  }, [latestDepthMessage]);
  const warnings = useMemo(() => {
    const items: WarningEntry[] = [];
    if (calibrationHealthIssue) {
      items.push({
        summary: "Calibration dependency issue.",
        details: getCalibrationHealthMessage(calibrationHealthIssue),
      });
    }

    const depthPayload = latestDepthMessage?.message;
    const calibrationPayload = latestCalibrationMessage?.message;
    if (
      !calibrationHealthIssue &&
      depthPayload != undefined &&
      calibrationPayload != undefined &&
      typeof depthPayload === "object" &&
      !Array.isArray(depthPayload) &&
      typeof calibrationPayload === "object" &&
      !Array.isArray(calibrationPayload)
    ) {
      items.push(
        ...buildCalibrationWarnings({
          depthMessage: depthPayload as Record<string, unknown>,
          calibrationMessage: calibrationPayload as Record<string, unknown>,
        }),
      );
    }
    return items;
  }, [calibrationHealthIssue, latestCalibrationMessage, latestDepthMessage]);
  const tfSyncRisks = useMemo(
    () =>
      (mvpCoverageState?.criticalWarnings ?? []).filter((warning) => warning.topics.includes("/tf")),
    [mvpCoverageState?.criticalWarnings],
  );
  const calibrationBlockedSurfaces = useMemo(() => {
    if (!calibrationTopicName) {
      return [];
    }

    return getAllBlockedSurfaces(mvpCoverageState).filter(
      (surface) =>
        surface.label !== INSPECTION_SURFACE_LABEL &&
        surfaceTouchesTopic(surface, calibrationTopicName),
    );
  }, [calibrationTopicName, mvpCoverageState]);

  const openRawDepthPayload = useCallback(() => {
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
        lichtblickPanelTitle: "Depth Image Raw Messages",
      }),
    });
  }, [expectedSchemaName, openSiblingPanel, topicName]);

  const openRawCalibrationPayload = useCallback(() => {
    if (!calibrationTopicName) {
      return;
    }

    openSiblingPanel({
      panelType: "RawMessages",
      updateIfExists: true,
      siblingConfigCreator: (config) => ({
        ...config,
        topicPath: calibrationTopicName,
        expectedSchemaName: calibrationExpectedSchemaName,
        lichtblickPanelTitle: "Depth Camera Calibration Raw Messages",
      }),
    });
  }, [calibrationExpectedSchemaName, calibrationTopicName, openSiblingPanel]);

  if (topicPath.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No depth image topic configured.</EmptyState>
      </>
    );
  }

  if (topicHealthIssue) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>{getTopicHealthMessage(topicHealthIssue)}</EmptyState>
      </>
    );
  }

  if (!latestDepthMessage) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>Waiting for next depth image…</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">Depth image summary</Typography>
          <Typography variant="body2" color="text.secondary">
            Latest payload from {topicName}
          </Typography>
          <Stack direction="row" justifyContent="flex-start" gap={1}>
            <Button size="small" variant="outlined" onClick={openRawDepthPayload}>
              Open raw depth payload
            </Button>
            <Button size="small" variant="outlined" onClick={openRawCalibrationPayload}>
              Open raw calibration payload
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

        {warnings.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Depth image warnings</Typography>
            {warnings.map((warning) => (
              <Stack key={`${warning.summary}-${warning.details}`} gap={0.25}>
                <Typography variant="body2" color="warning.main">
                  {warning.summary}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {warning.details}
                </Typography>
              </Stack>
            ))}
          </Stack>
        ) : undefined}

        {calibrationHealthIssue && calibrationBlockedSurfaces.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Blocked downstream surfaces</Typography>
            {calibrationBlockedSurfaces.map((surface) => (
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
        ) : undefined}
      </Stack>
    </>
  );
}

export const defaultConfig: DepthImagePanelConfig = {
  topicPath: "/mvp/camera/fixed/depth",
  expectedSchemaName: "foxglove.RawImage",
  calibrationTopicPath: "/mvp/camera/fixed/camera_info",
  calibrationExpectedSchemaName: "foxglove.CameraCalibration",
  lichtblickPanelTitle: "Depth Image",
};

export default Panel(
  Object.assign(DepthImagePanel, {
    panelType: "DepthImage",
    defaultConfig,
  }),
);
