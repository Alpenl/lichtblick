// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { Button, Divider, Typography } from "@mui/material";
import { useCallback, useMemo } from "react";
import { makeStyles } from "tss-react/mui";

import { parseMessagePath } from "@lichtblick/message-path";
import { Time } from "@lichtblick/rostime";
import { Immutable } from "@lichtblick/suite";
import { useDataSourceInfo, useMessagesByTopic } from "@lichtblick/suite-base/PanelAPI";
import EmptyState from "@lichtblick/suite-base/components/EmptyState";
import {
  MessagePipelineContext,
  useMessagePipeline,
} from "@lichtblick/suite-base/components/MessagePipeline";
import { usePanelContext } from "@lichtblick/suite-base/components/PanelContext";
import PanelToolbar from "@lichtblick/suite-base/components/PanelToolbar";
import Stack from "@lichtblick/suite-base/components/Stack";
import { getTopicHealthIssue } from "@lichtblick/suite-base/panels/RawMessagesCommon/topicHealth";
import { TopicStats } from "@lichtblick/suite-base/players/types";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";
import { formatTimeRaw } from "@lichtblick/suite-base/util/time";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const PREVIEW_LIMIT = 5;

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
  previewHeader: {
    display: "grid",
    gridTemplateColumns: "64px minmax(0, 1.7fr) minmax(0, 0.9fr)",
    gap: theme.spacing(1),
    alignItems: "center",
  },
  previewRow: {
    display: "grid",
    gridTemplateColumns: "64px minmax(0, 1.7fr) minmax(0, 0.9fr)",
    gap: theme.spacing(1),
    alignItems: "center",
    paddingTop: theme.spacing(0.5),
    paddingBottom: theme.spacing(0.5),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
}));

export type PosesInFrameSummaryPanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  lichtblickPanelTitle?: string;
};

export type PosesInFrameSummaryPanelDefinition = {
  panelTitle: string;
  rawMessagesTitle: string;
  noTopicMessage: string;
  waitingMessage: string;
  blockedTopicHealthMessage?: string;
  emptyTopicHealthMessage?: string;
};

type PosesInFrameSummaryPanelProps = {
  config: Immutable<PosesInFrameSummaryPanelConfig>;
  saveConfig: SaveConfig<PosesInFrameSummaryPanelConfig>;
  definition: PosesInFrameSummaryPanelDefinition;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
};

type PreviewRow = {
  key: string;
  index: string;
  position: string;
  orientationNorm: string;
};

type PoseIssue = {
  key: string;
  summary: string;
  details: string;
};

type PoseVector3 = {
  x: number;
  y: number;
  z: number;
};

type PoseQuaternion = {
  x: number;
  y: number;
  z: number;
  w: number;
};

function getTopicHealthMessage(
  topicHealthIssue: { status: string; message: string },
  expectedSchemaName?: string,
  definition?: Pick<
    PosesInFrameSummaryPanelDefinition,
    "blockedTopicHealthMessage" | "emptyTopicHealthMessage"
  >,
): string {
  if (topicHealthIssue.status !== "empty") {
    const expectedTarget = expectedSchemaName ?? "the expected pose-array schema";
    return `${topicHealthIssue.message}\n${
      definition?.blockedTopicHealthMessage ??
      `Keypoint overlays stay blocked until this topic resolves to ${expectedTarget}.`
    }`;
  }

  return `${topicHealthIssue.message}\n${
    definition?.emptyTopicHealthMessage ??
    "Keypoint overlays stay blank until this topic publishes pose arrays."
  }`;
}

function selectTopicStats(ctx: MessagePipelineContext) {
  return ctx.playerState.activeData?.topicStats ?? EMPTY_TOPIC_STATS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != undefined && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function getTime(value: unknown): Time | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const sec = value.sec;
  const nsec = value.nsec;
  return isFiniteNumber(sec) && isFiniteNumber(nsec) ? { sec, nsec } : undefined;
}

function getVector3(value: unknown): PoseVector3 | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const x = value.x;
  const y = value.y;
  const z = value.z;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) ? { x, y, z } : undefined;
}

function getQuaternion(value: unknown): PoseQuaternion | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const x = value.x;
  const y = value.y;
  const z = value.z;
  const w = value.w;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) && isFiniteNumber(w)
    ? { x, y, z, w }
    : undefined;
}

function formatVector3(value: PoseVector3): string {
  return [value.x, value.y, value.z].map((item) => item.toFixed(3)).join(", ");
}

function formatBounds(values: PoseVector3[]): string {
  const xs = values.map((value) => value.x);
  const ys = values.map((value) => value.y);
  const zs = values.map((value) => value.z);
  return [
    `x=${Math.min(...xs).toFixed(3)}..${Math.max(...xs).toFixed(3)}`,
    `y=${Math.min(...ys).toFixed(3)}..${Math.max(...ys).toFixed(3)}`,
    `z=${Math.min(...zs).toFixed(3)}..${Math.max(...zs).toFixed(3)}`,
  ].join(", ");
}

function getQuaternionNorm(value: PoseQuaternion): number {
  return Math.sqrt(value.x ** 2 + value.y ** 2 + value.z ** 2 + value.w ** 2);
}

function getPoseRecords(message: Record<string, unknown>): Record<string, unknown>[] {
  return Array.isArray(message.poses) ? message.poses.filter(isRecord) : [];
}

function buildSummary({
  receiveTime,
  message,
}: {
  receiveTime?: Time;
  message: Record<string, unknown>;
}): {
  summaryEntries: SummaryEntry[];
  previewRows: PreviewRow[];
  issues: PoseIssue[];
} {
  const frameId =
    typeof message.frame_id === "string" && message.frame_id.length > 0 ? message.frame_id : undefined;
  const poseTimestamp = getTime(message.timestamp);
  const poses = getPoseRecords(message);
  const completePositions: PoseVector3[] = [];
  const previewRows: PreviewRow[] = [];
  const missingFields = frameId ? [] : ["frame_id"];
  const invalidOrientationDetails: string[] = [];

  poses.forEach((pose, index) => {
    const position = getVector3(pose.position);
    const orientation = getQuaternion(pose.orientation);

    if (!position) {
      for (const axis of ["x", "y", "z"] as const) {
        if (!isFiniteNumber((pose.position as Record<string, unknown> | undefined)?.[axis])) {
          missingFields.push(`poses[${index}].position.${axis}`);
        }
      }
    } else {
      completePositions.push(position);
    }

    if (!orientation) {
      for (const axis of ["x", "y", "z", "w"] as const) {
        if (!isFiniteNumber((pose.orientation as Record<string, unknown> | undefined)?.[axis])) {
          missingFields.push(`poses[${index}].orientation.${axis}`);
        }
      }
    }

    if (previewRows.length < PREVIEW_LIMIT) {
      previewRows.push({
        key: String(index),
        index: String(index),
        position: position ? formatVector3(position) : "(incomplete)",
        orientationNorm: orientation ? getQuaternionNorm(orientation).toFixed(3) : "(missing)",
      });
    }

    if (orientation) {
      const norm = getQuaternionNorm(orientation);
      if (Math.abs(norm - 1) > 0.05) {
        invalidOrientationDetails.push(`poses[${index}] norm=${norm.toFixed(3)}`);
      }
    }
  });

  const summaryEntries: SummaryEntry[] = [];

  if (frameId) {
    summaryEntries.push({
      key: "frame",
      label: "Frame",
      value: frameId,
    });
  }

  if (receiveTime) {
    summaryEntries.push({
      key: "receive-time",
      label: "Receive time",
      value: formatTimeRaw(receiveTime),
    });
  }

  if (poseTimestamp) {
    summaryEntries.push({
      key: "pose-timestamp",
      label: "Pose timestamp",
      value: formatTimeRaw(poseTimestamp),
    });
  }

  summaryEntries.push({
    key: "pose-count",
    label: "Pose count",
    value: `${poses.length} poses`,
  });

  if (completePositions.length > 0) {
    summaryEntries.push({
      key: "position-bounds",
      label: "Position bounds",
      value: formatBounds(completePositions),
    });
  }

  const issues: PoseIssue[] = [];

  if (poses.length === 0) {
    issues.push({
      key: "no-poses",
      summary: "Keypoint payload contains no poses.",
      details: "poses=[]",
    });
  }

  if (missingFields.length > 0) {
    issues.push({
      key: "incomplete-payload",
      summary: "Keypoint payload is incomplete.",
      details: `missing ${missingFields.join(", ")}`,
    });
  }

  if (invalidOrientationDetails.length > 0) {
    issues.push({
      key: "orientation-norm",
      summary: "Keypoint orientations are not normalized.",
      details: invalidOrientationDetails.slice(0, PREVIEW_LIMIT).join(", "),
    });
  }

  return {
    summaryEntries,
    previewRows,
    issues,
  };
}

export function PosesInFrameSummaryPanel({
  config,
  definition,
}: PosesInFrameSummaryPanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const { topicPath, expectedSchemaName } = config;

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
  const latestMessage = topicName ? messagesByTopic[topicName]?.[0] : undefined;

  const summary = useMemo(() => {
    const payload = latestMessage?.message;
    if (!isRecord(payload)) {
      return {
        summaryEntries: [] as SummaryEntry[],
        previewRows: [] as PreviewRow[],
        issues: [] as PoseIssue[],
      };
    }

    return buildSummary({
      receiveTime: latestMessage?.receiveTime,
      message: payload,
    });
  }, [latestMessage]);

  const openRawPayload = useCallback(() => {
    if (!topicName) {
      return;
    }

    openSiblingPanel({
      panelType: "RawMessages",
      updateIfExists: true,
      siblingConfigCreator: (configById) => ({
        ...configById,
        topicPath: topicName,
        expectedSchemaName,
        lichtblickPanelTitle: definition.rawMessagesTitle,
      }),
    });
  }, [definition.rawMessagesTitle, expectedSchemaName, openSiblingPanel, topicName]);

  if (topicPath.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>{definition.noTopicMessage}</EmptyState>
      </>
    );
  }

  if (topicHealthIssue) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>{getTopicHealthMessage(topicHealthIssue, expectedSchemaName, definition)}</EmptyState>
      </>
    );
  }

  if (!latestMessage) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>{definition.waitingMessage}</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">{definition.panelTitle}</Typography>
          <Typography variant="body2" color="text.secondary">
            Latest payload from {topicName}
          </Typography>
          <Stack direction="row" justifyContent="flex-start">
            <Button size="small" variant="outlined" onClick={openRawPayload}>
              Open raw payload
            </Button>
          </Stack>
        </Stack>

        <Stack className={classes.card} gap={1.5}>
          {summary.summaryEntries.map((entry) => (
            <div key={entry.key} className={classes.row}>
              <Typography variant="subtitle2">{entry.label}</Typography>
              <Typography variant="body2">{entry.value}</Typography>
            </div>
          ))}
        </Stack>

        {summary.previewRows.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Pose preview</Typography>
            <div className={classes.previewHeader}>
              <Typography variant="caption" color="text.secondary">
                Index
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Position
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Quaternion norm
              </Typography>
            </div>
            {summary.previewRows.map((row) => (
              <div key={row.key} className={classes.previewRow}>
                <Typography variant="body2">{row.index}</Typography>
                <Typography variant="body2">{row.position}</Typography>
                <Typography variant="body2">{row.orientationNorm}</Typography>
              </div>
            ))}
          </Stack>
        ) : undefined}

        {summary.issues.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Keypoint integrity checks</Typography>
            {summary.issues.map((issue) => (
              <Stack key={issue.key} gap={0.25}>
                <Typography variant="body2" color="warning.main">
                  {issue.summary}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {issue.details}
                </Typography>
              </Stack>
            ))}
          </Stack>
        ) : undefined}
      </Stack>
    </>
  );
}
