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

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const selectMvpCoverageState = (state: {
  sharedPanelState?: Record<string, unknown>;
}): MvpCoverageSharedState | undefined =>
  state.sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;

const FIELD_LABELS = {
  positions: "Positions",
  velocities: "Velocities",
  efforts: "Efforts",
  joint_names: "Joint names",
} as const;

const PRIORITY_FIELDS = ["positions", "velocities", "efforts", "joint_names", "mode"] as const;

const JOINT_NAME_KEYS = ["joint_names", "jointNames", "names"] as const;
const POSITION_KEYS = ["positions", "position", "joint_positions", "jointPositions"] as const;
const VELOCITY_KEYS = ["velocities", "velocity", "joint_velocities", "jointVelocities"] as const;
const EFFORT_KEYS = ["efforts", "effort", "joint_efforts", "jointEfforts"] as const;
const JOINT_PREVIEW_LIMIT = 5;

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
    gridTemplateColumns: "minmax(0, 1.3fr) repeat(3, minmax(0, 1fr))",
    gap: theme.spacing(1),
    alignItems: "center",
  },
  previewRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.3fr) repeat(3, minmax(0, 1fr))",
    gap: theme.spacing(1),
    alignItems: "center",
    paddingTop: theme.spacing(0.5),
    paddingBottom: theme.spacing(0.5),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
}));

type RobotJointStatesPanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  lichtblickPanelTitle?: string;
};

type RobotJointStatesPanelProps = {
  config: Immutable<RobotJointStatesPanelConfig>;
  saveConfig: SaveConfig<RobotJointStatesPanelConfig>;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
  preview?: string;
};

type JointPreviewRow = {
  key: string;
  label: string;
  position?: string;
  velocity?: string;
  effort?: string;
};

type JointArrayIssue = {
  summary: string;
  details: string;
};

type JointArrayLengthEntry = {
  label: string;
  length: number;
};

function getTopicHealthMessage(
  topicHealthIssue: { status: string; message: string },
  expectedSchemaName?: string,
): string {
  if (topicHealthIssue.status !== "empty") {
    const expectedTarget = expectedSchemaName ?? "the expected joint-state schema";
    return `${topicHealthIssue.message}\nPipeline C robot joint inspection stays blocked until this topic resolves to ${expectedTarget}.`;
  }

  return `${topicHealthIssue.message}\nPipeline C robot joint inspection stays blank until this topic publishes joint arrays.`;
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

function getArrayField(message: Record<string, unknown>, keys: readonly string[]): unknown[] | undefined {
  for (const key of keys) {
    const value = message[key];
    if (Array.isArray(value)) {
      return value;
    }
  }
  return undefined;
}

function getStringArrayField(
  message: Record<string, unknown>,
  keys: readonly string[],
): string[] | undefined {
  const value = getArrayField(message, keys);
  return value && value.every((item) => typeof item === "string") ? value : undefined;
}

function getNumericArrayField(
  message: Record<string, unknown>,
  keys: readonly string[],
): number[] | undefined {
  const value = getArrayField(message, keys);
  return value && value.every(isFiniteNumber) ? value : undefined;
}

function formatNumericValue(value: number | undefined): string | undefined {
  return value != undefined ? value.toFixed(3) : undefined;
}

function summarizeValue(key: string, value: unknown): SummaryEntry | undefined {
  if (value == undefined) {
    return undefined;
  }

  const label = FIELD_LABELS[key as keyof typeof FIELD_LABELS] ?? key;

  if (Array.isArray(value) && value.every(isFiniteNumber)) {
    return {
      key,
      label,
      value: `${value.length} values`,
      preview: value.slice(0, 3).map((item) => item.toFixed(3)).join(", "),
    };
  }

  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return {
      key,
      label,
      value: `${value.length} values`,
      preview: value.slice(0, 3).join(", "),
    };
  }

  if (Array.isArray(value)) {
    return {
      key,
      label,
      value: `${value.length} values`,
    };
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return {
      key,
      label,
      value: String(value),
    };
  }

  if (typeof value === "object") {
    return {
      key,
      label,
      value: `${Object.keys(value).length} fields`,
    };
  }

  return {
    key,
    label,
    value: String(value),
  };
}

function summarizeMessage(message: Record<string, unknown>): SummaryEntry[] {
  const summaryEntries: SummaryEntry[] = [];
  const jointNames = getStringArrayField(message, JOINT_NAME_KEYS);
  const positions = getNumericArrayField(message, POSITION_KEYS);
  const jointCount = jointNames?.length ?? positions?.length;

  if (jointCount != undefined) {
    summaryEntries.push({
      key: "joint-count",
      label: "Joint count",
      value: `${jointCount} joints`,
      preview:
        jointNames && jointNames.every((item) => typeof item === "string")
          ? jointNames.slice(0, 3).join(", ")
          : undefined,
    });
  }

  const messageKeys = new Set(Object.keys(message));
  const orderedKeys = [
    ...PRIORITY_FIELDS.filter((key) => messageKeys.has(key)),
    ...Object.keys(message).filter((key) => !PRIORITY_FIELDS.includes(key as never)),
  ];

  for (const key of orderedKeys) {
    if (JOINT_NAME_KEYS.includes(key as (typeof JOINT_NAME_KEYS)[number])) {
      continue;
    }

    const entry = summarizeValue(key, message[key]);
    if (entry) {
      summaryEntries.push(entry);
    }
  }

  return summaryEntries;
}

function buildJointPreview(message: Record<string, unknown>): {
  rows: JointPreviewRow[];
  issue?: JointArrayIssue;
} {
  const jointNames = getStringArrayField(message, JOINT_NAME_KEYS);
  const positions = getNumericArrayField(message, POSITION_KEYS);
  const velocities = getNumericArrayField(message, VELOCITY_KEYS);
  const efforts = getNumericArrayField(message, EFFORT_KEYS);

  const availableLengths = [
    jointNames ? { label: "joint_names", length: jointNames.length } : undefined,
    positions ? { label: "positions", length: positions.length } : undefined,
    velocities ? { label: "velocities", length: velocities.length } : undefined,
    efforts ? { label: "efforts", length: efforts.length } : undefined,
  ].filter((entry): entry is JointArrayLengthEntry => entry != undefined);

  const jointCount =
    availableLengths.length > 0 ? Math.max(...availableLengths.map((entry) => entry.length)) : 0;
  const rows: JointPreviewRow[] = [];

  for (let index = 0; index < Math.min(jointCount, JOINT_PREVIEW_LIMIT); index++) {
    rows.push({
      key: `${index}`,
      label: jointNames?.[index] ?? `#${index}`,
      position: formatNumericValue(positions?.[index]),
      velocity: formatNumericValue(velocities?.[index]),
      effort: formatNumericValue(efforts?.[index]),
    });
  }

  const uniqueLengths = new Set(availableLengths.map((entry) => entry.length));
  const issue =
    uniqueLengths.size > 1
      ? {
          summary: "Joint arrays are misaligned.",
          details: availableLengths.map((entry) => `${entry.label}=${entry.length}`).join(", "),
        }
      : undefined;

  return { rows, issue };
}

function RobotJointStatesPanel({
  config,
}: RobotJointStatesPanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);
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
  const summaryEntries = useMemo(() => {
    const payload = latestMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }
    return summarizeMessage(payload as Record<string, unknown>);
  }, [latestMessage]);
  const jointPreview = useMemo(() => {
    const payload = latestMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return { rows: [] };
    }
    return buildJointPreview(payload as Record<string, unknown>);
  }, [latestMessage]);
  const inspectionBlockers = useMemo(() => {
    if (!topicName) {
      return [];
    }

    return (mvpCoverageState?.blockedInspectionSurfaces ?? []).filter((surface) =>
      surfaceTouchesTopic(surface, topicName),
    );
  }, [mvpCoverageState?.blockedInspectionSurfaces, topicName]);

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
        lichtblickPanelTitle: "Robot Joint States Raw Messages",
      }),
    });
  }, [expectedSchemaName, openSiblingPanel, topicName]);

  if (topicPath.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No robot joint state topic configured.</EmptyState>
      </>
    );
  }

  if (topicHealthIssue) {
    if (inspectionBlockers.length === 0) {
      return (
        <>
          <PanelToolbar />
          <EmptyState>{getTopicHealthMessage(topicHealthIssue, expectedSchemaName)}</EmptyState>
        </>
      );
    }

    return (
      <>
        <PanelToolbar />
        <Stack className={classes.body} fullHeight padding={2} gap={2}>
          <EmptyState>{getTopicHealthMessage(topicHealthIssue, expectedSchemaName)}</EmptyState>
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">MVP inspection blockers</Typography>
            {inspectionBlockers.map((surface) => (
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
        <EmptyState>Waiting for next robot joint state update…</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">Robot joint state summary</Typography>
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
              <Stack gap={0.25}>
                <Typography variant="body2">{entry.value}</Typography>
                {entry.preview ? (
                  <Typography variant="caption" color="text.secondary">
                    {entry.preview}
                  </Typography>
                ) : undefined}
              </Stack>
            </div>
          ))}
        </Stack>

        {(jointPreview.issue || jointPreview.rows.length > 0) && (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Joint preview</Typography>
            {jointPreview.issue ? (
              <Stack gap={0.25}>
                <Typography variant="body2" color="warning.main">
                  {jointPreview.issue.summary}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {jointPreview.issue.details}
                </Typography>
              </Stack>
            ) : undefined}
            {jointPreview.rows.length > 0 ? (
              <>
                <div className={classes.previewHeader}>
                  <Typography variant="caption" color="text.secondary">
                    Joint
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Position
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Velocity
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Effort
                  </Typography>
                </div>
                {jointPreview.rows.map((row) => (
                  <div key={row.key} className={classes.previewRow}>
                    <Typography variant="body2">{row.label}</Typography>
                    <Typography variant="body2">{row.position ?? "-"}</Typography>
                    <Typography variant="body2">{row.velocity ?? "-"}</Typography>
                    <Typography variant="body2">{row.effort ?? "-"}</Typography>
                  </div>
                ))}
              </>
            ) : undefined}
          </Stack>
        )}
      </Stack>
    </>
  );
}

export const defaultConfig: RobotJointStatesPanelConfig = {
  topicPath: "/robot/dexhand/joint_states",
  expectedSchemaName: "genrobot.RobotJointState",
  lichtblickPanelTitle: "Robot Joint States",
};

export default Panel(
  Object.assign(RobotJointStatesPanel, {
    panelType: "RobotJointStates",
    defaultConfig,
  }),
);
