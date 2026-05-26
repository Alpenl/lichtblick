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
} from "@lichtblick/suite-base/panels/MvpCoverage/sharedState";
import { getTopicHealthIssue } from "@lichtblick/suite-base/panels/RawMessagesCommon/topicHealth";
import { TopicStats } from "@lichtblick/suite-base/players/types";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";
import { formatTimeRaw } from "@lichtblick/suite-base/util/time";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const INSPECTION_SURFACE_LABEL = "Inspection / Unified TF Tree";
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

type UnifiedTfTreePanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  requiredFrameId?: string;
  lichtblickPanelTitle?: string;
};

type UnifiedTfTreePanelProps = {
  config: Immutable<UnifiedTfTreePanelConfig>;
  saveConfig: SaveConfig<UnifiedTfTreePanelConfig>;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
};

type TransformIssue = {
  summary: string;
  details: string;
};

type NumericRecord = Record<string, unknown>;
type FrameReadiness = {
  requiredFrameId?: string;
  requiredFrameObserved: boolean;
  observedFrameCount: number;
};

function getTopicHealthMessage(
  topicHealthIssue: { status: string; message: string },
  expectedSchemaName?: string,
  requiredFrameId?: string,
): string {
  if (topicHealthIssue.status !== "empty") {
    const expectedTarget = expectedSchemaName ?? "the expected TF schema";
    return `${topicHealthIssue.message}\nUnified TF inspection and comparison frame tracking stay blocked until this topic resolves to ${expectedTarget}.`;
  }

  const requiredFrameLabel = requiredFrameId ?? "the comparison display frame";
  return `${topicHealthIssue.message}\nUnified TF inspection stays blank, and comparison frame tracking cannot confirm ${requiredFrameLabel} alignment until TF messages arrive.`;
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

function isRecord(value: unknown): value is NumericRecord {
  return value != undefined && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function formatFixed(value: number): string {
  return value.toFixed(3);
}

function getTransformContainer(message: NumericRecord): NumericRecord | undefined {
  return isRecord(message.transform) ? message.transform : undefined;
}

function getTimeLike(
  value: unknown,
): { sec: number; nsec: number } | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const sec = value.sec;
  const nsec = value.nsec;
  if (typeof sec !== "number" || typeof nsec !== "number") {
    return undefined;
  }
  return { sec, nsec };
}

function getTimestamp(message: NumericRecord): { sec: number; nsec: number } | undefined {
  return getTimeLike(message.timestamp) ?? getTimeLike(getTransformContainer(message)?.timestamp);
}

function getTranslation(message: NumericRecord): NumericRecord | undefined {
  return isRecord(message.translation)
    ? message.translation
    : getTransformContainer(message)?.translation && isRecord(getTransformContainer(message)?.translation)
      ? (getTransformContainer(message)?.translation as NumericRecord)
      : undefined;
}

function getRotation(message: NumericRecord): NumericRecord | undefined {
  return isRecord(message.rotation)
    ? message.rotation
    : getTransformContainer(message)?.rotation && isRecord(getTransformContainer(message)?.rotation)
      ? (getTransformContainer(message)?.rotation as NumericRecord)
      : undefined;
}

function formatVector(
  vector: NumericRecord | undefined,
  fields: readonly string[],
): string {
  if (!vector) {
    return "Unavailable";
  }

  const values = fields.map((field) => vector[field]);
  if (!values.every(isFiniteNumber)) {
    return "Unavailable";
  }

  return fields.map((field) => `${field}=${formatFixed(vector[field] as number)}`).join(", ");
}

function getFrameIdValue(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function buildFrameReadiness(
  topicMessages: ReadonlyArray<{ message: unknown }>,
  requiredFrameId?: string,
): FrameReadiness {
  const observedFrames = new Set<string>();

  for (const topicMessage of topicMessages) {
    if (!isRecord(topicMessage.message)) {
      continue;
    }

    const parentFrameId = getFrameIdValue(topicMessage.message.parent_frame_id);
    const childFrameId = getFrameIdValue(topicMessage.message.child_frame_id);
    if (parentFrameId) {
      observedFrames.add(parentFrameId);
    }
    if (childFrameId) {
      observedFrames.add(childFrameId);
    }
  }

  return {
    requiredFrameId,
    requiredFrameObserved: requiredFrameId ? observedFrames.has(requiredFrameId) : false,
    observedFrameCount: observedFrames.size,
  };
}

function buildSummaryEntries(message: NumericRecord, frameReadiness: FrameReadiness): SummaryEntry[] {
  const timestamp = getTimestamp(message);

  const entries: SummaryEntry[] = [
    {
      key: "parent-frame",
      label: "Parent frame",
      value:
        typeof message.parent_frame_id === "string" && message.parent_frame_id.length > 0
          ? message.parent_frame_id
          : "Unavailable",
    },
    {
      key: "child-frame",
      label: "Child frame",
      value:
        typeof message.child_frame_id === "string" && message.child_frame_id.length > 0
          ? message.child_frame_id
          : "Unavailable",
    },
    {
      key: "timestamp",
      label: "Timestamp",
      value: timestamp ? formatTimeRaw(timestamp) : "Unavailable",
    },
  ];

  if (frameReadiness.requiredFrameId) {
    entries.push(
      {
        key: "comparison-display-frame",
        label: "Comparison display frame",
        value: frameReadiness.requiredFrameObserved
          ? `${frameReadiness.requiredFrameId} observed`
          : `${frameReadiness.requiredFrameId} not observed`,
      },
      {
        key: "observed-frames",
        label: "Observed frames",
        value: `${frameReadiness.observedFrameCount} frames in recent TF stream`,
      },
    );
  }

  entries.push(
    {
      key: "translation",
      label: "Translation",
      value: formatVector(getTranslation(message), ["x", "y", "z"]),
    },
    {
      key: "rotation",
      label: "Rotation",
      value: formatVector(getRotation(message), ["x", "y", "z", "w"]),
    },
  );

  return entries;
}

function compareMessageTimes(
  left: { receiveTime?: { sec: number; nsec: number } },
  right: { receiveTime?: { sec: number; nsec: number } },
): number {
  const leftSec = left.receiveTime?.sec ?? 0;
  const rightSec = right.receiveTime?.sec ?? 0;
  if (leftSec !== rightSec) {
    return leftSec - rightSec;
  }
  return (left.receiveTime?.nsec ?? 0) - (right.receiveTime?.nsec ?? 0);
}

function collectInvalidFields(
  value: NumericRecord | undefined,
  prefix: string,
  fields: readonly string[],
): string[] {
  return fields.flatMap((field) =>
    isFiniteNumber(value?.[field]) ? [] : [`${prefix}.${field}`],
  );
}

function buildTransformIssues(message: NumericRecord, frameReadiness: FrameReadiness): TransformIssue[] {
  const issues: TransformIssue[] = [];
  const missingFields: string[] = [];

  if (typeof message.parent_frame_id !== "string" || message.parent_frame_id.length === 0) {
    missingFields.push("parent_frame_id");
  }
  if (typeof message.child_frame_id !== "string" || message.child_frame_id.length === 0) {
    missingFields.push("child_frame_id");
  }

  if (missingFields.length > 0) {
    issues.push({
      summary: "Transform payload is incomplete.",
      details: `missing ${missingFields.join(", ")}`,
    });
  }

  const invalidFields = [
    ...collectInvalidFields(getTranslation(message), "translation", ["x", "y", "z"]),
    ...collectInvalidFields(getRotation(message), "rotation", ["x", "y", "z", "w"]),
  ];

  if (invalidFields.length > 0) {
    issues.push({
      summary: "Transform components are invalid.",
      details: `expected finite numbers for ${invalidFields.join(", ")}`,
    });
  }

  if (
    frameReadiness.requiredFrameId &&
    frameReadiness.observedFrameCount > 0 &&
    !frameReadiness.requiredFrameObserved
  ) {
    issues.push({
      summary: "Comparison display frame is unavailable.",
      details: `${frameReadiness.requiredFrameId} was not observed in the most recent TF messages`,
    });
  }

  return issues;
}

function UnifiedTfTreePanel(_props: UnifiedTfTreePanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);
  const { topicPath, expectedSchemaName, requiredFrameId } = _props.config;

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
    historySize: 50,
  });
  const topicMessages = topicName ? (messagesByTopic[topicName] ?? []) : [];
  const latestMessage = useMemo(
    () =>
      topicMessages.reduce<typeof topicMessages[number] | undefined>((latest, candidate) => {
        if (!latest) {
          return candidate;
        }
        return compareMessageTimes(candidate, latest) > 0 ? candidate : latest;
      }, undefined),
    [topicMessages],
  );
  const frameReadiness = useMemo(
    () => buildFrameReadiness(topicMessages, requiredFrameId),
    [requiredFrameId, topicMessages],
  );
  const summaryEntries = useMemo(() => {
    const payload = latestMessage?.message;
    if (!isRecord(payload)) {
      return [];
    }
    return buildSummaryEntries(payload, frameReadiness);
  }, [frameReadiness, latestMessage]);
  const transformIssues = useMemo(() => {
    const payload = latestMessage?.message;
    if (!isRecord(payload)) {
      return [];
    }
    return buildTransformIssues(payload, frameReadiness);
  }, [frameReadiness, latestMessage]);
  const downstreamBlockedSurfaces = useMemo(() => {
    if (!topicName) {
      return [];
    }

    return (mvpCoverageState?.blockedSurfaces ?? []).filter(
      (surface) =>
        surface.label !== INSPECTION_SURFACE_LABEL && surfaceTouchesTopic(surface, topicName),
    );
  }, [mvpCoverageState?.blockedSurfaces, topicName]);

  const openRawPayload = useCallback(() => {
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
        lichtblickPanelTitle: "Unified TF Tree Raw Messages",
      }),
    });
  }, [expectedSchemaName, openSiblingPanel, topicName]);

  if (topicPath.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No TF topic configured.</EmptyState>
      </>
    );
  }

  if (topicHealthIssue) {
    if (downstreamBlockedSurfaces.length === 0) {
      return (
        <>
          <PanelToolbar />
          <EmptyState>
            {getTopicHealthMessage(topicHealthIssue, expectedSchemaName, requiredFrameId)}
          </EmptyState>
        </>
      );
    }

    return (
      <>
        <PanelToolbar />
        <Stack className={classes.body} fullHeight padding={2} gap={2}>
          <EmptyState>
            {getTopicHealthMessage(topicHealthIssue, expectedSchemaName, requiredFrameId)}
          </EmptyState>
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Blocked downstream surfaces</Typography>
            {downstreamBlockedSurfaces.map((surface) => (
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

  if (!latestMessage) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>Waiting for next TF transform…</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">Unified TF tree summary</Typography>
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
          {summaryEntries.map((entry) => (
            <div key={entry.key} className={classes.row}>
              <Typography variant="subtitle2">{entry.label}</Typography>
              <Typography variant="body2">{entry.value}</Typography>
            </div>
          ))}
        </Stack>

        {transformIssues.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">TF warnings</Typography>
            {transformIssues.map((issue) => (
              <Stack key={`${issue.summary}-${issue.details}`} gap={0.25}>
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

export const defaultConfig: UnifiedTfTreePanelConfig = {
  topicPath: "/tf",
  expectedSchemaName: "foxglove.FrameTransform",
  requiredFrameId: "base_link",
  lichtblickPanelTitle: "Unified TF Tree",
};

export default Panel(
  Object.assign(UnifiedTfTreePanel, {
    panelType: "UnifiedTfTree",
    defaultConfig,
  }),
);
