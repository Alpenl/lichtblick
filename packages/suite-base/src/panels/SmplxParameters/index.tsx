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
import { SaveConfig } from "@lichtblick/suite-base/types/panels";
import { TopicStats } from "@lichtblick/suite-base/players/types";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const selectMvpCoverageState = (state: {
  sharedPanelState?: Record<string, unknown>;
}): MvpCoverageSharedState | undefined =>
  state.sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;

const FIELD_LABELS = {
  transl: "Translation",
  global_orient: "Global orientation",
  body_pose: "Body pose",
  betas: "Shape betas",
  expression: "Expression",
  left_hand_pose: "Left hand pose",
  right_hand_pose: "Right hand pose",
  jaw_pose: "Jaw pose",
  leye_pose: "Left eye pose",
  reye_pose: "Right eye pose",
} as const;

const PRIORITY_FIELDS = [
  "transl",
  "global_orient",
  "body_pose",
  "betas",
  "expression",
  "left_hand_pose",
  "right_hand_pose",
  "jaw_pose",
  "leye_pose",
  "reye_pose",
  "model_type",
] as const;

const PREVIEW_BLOCK_KEYS = [
  "transl",
  "global_orient",
  "body_pose",
  "left_hand_pose",
  "right_hand_pose",
  "betas",
  "expression",
] as const;

const EXPECTED_VECTOR_SIZES = {
  transl: 3,
  global_orient: 3,
  jaw_pose: 3,
  leye_pose: 3,
  reye_pose: 3,
} as const;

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
    gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 90px) minmax(0, 1.7fr)",
    gap: theme.spacing(1),
    alignItems: "center",
  },
  previewRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 90px) minmax(0, 1.7fr)",
    gap: theme.spacing(1),
    alignItems: "center",
    paddingTop: theme.spacing(0.5),
    paddingBottom: theme.spacing(0.5),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
}));

type SmplxParametersPanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  lichtblickPanelTitle?: string;
};

type SmplxParametersPanelProps = {
  config: Immutable<SmplxParametersPanelConfig>;
  saveConfig: SaveConfig<SmplxParametersPanelConfig>;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
  preview?: string;
};

type ParameterPreviewRow = {
  key: string;
  label: string;
  count: string;
  values: string;
};

type VectorSizeIssue = {
  summary: string;
  details: string;
};

function getTopicHealthMessage(
  topicHealthIssue: { status: string; message: string },
  expectedSchemaName?: string,
): string {
  if (topicHealthIssue.status !== "empty") {
    const expectedTarget = expectedSchemaName ?? "the expected SMPL-X parameter schema";
    return `${topicHealthIssue.message}\nPipeline B human parameter inspection stays blocked until this topic resolves to ${expectedTarget}.`;
  }

  return `${topicHealthIssue.message}\nPipeline B human parameter inspection stays blank until this topic publishes parameter vectors.`;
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

function isNumericArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

function formatNumericPreview(values: number[]): string {
  return values.slice(0, 3).map((item) => item.toFixed(3)).join(", ");
}

function summarizeValue(key: string, value: unknown): SummaryEntry | undefined {
  if (value == undefined) {
    return undefined;
  }

  const label = FIELD_LABELS[key as keyof typeof FIELD_LABELS] ?? key;

  if (isNumericArray(value)) {
    return {
      key,
      label,
      value: `${value.length} values`,
      preview: formatNumericPreview(value),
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
  const messageKeys = new Set(Object.keys(message));
  const orderedKeys = [
    ...PRIORITY_FIELDS.filter((key) => messageKeys.has(key)),
    ...Object.keys(message).filter((key) => !PRIORITY_FIELDS.includes(key as never)),
  ];

  return orderedKeys
    .map((key) => summarizeValue(key, message[key]))
    .filter((entry): entry is SummaryEntry => entry != undefined);
}

function buildParameterPreviewRows(message: Record<string, unknown>): ParameterPreviewRow[] {
  return PREVIEW_BLOCK_KEYS.flatMap((key) => {
    const value = message[key];
    if (!isNumericArray(value)) {
      return [];
    }

    return [
      {
        key,
        label: FIELD_LABELS[key as keyof typeof FIELD_LABELS] ?? key,
        count: `${value.length}`,
        values: formatNumericPreview(value),
      },
    ];
  });
}

function buildVectorSizeIssue(message: Record<string, unknown>): VectorSizeIssue | undefined {
  const problems: string[] = [];

  for (const [key, expectedSize] of Object.entries(EXPECTED_VECTOR_SIZES)) {
    const value = message[key];
    if (isNumericArray(value) && value.length !== expectedSize) {
      problems.push(`${key}=${value.length}`);
    }
  }

  const leftHandPose = message.left_hand_pose;
  const rightHandPose = message.right_hand_pose;
  if (
    isNumericArray(leftHandPose) &&
    isNumericArray(rightHandPose) &&
    leftHandPose.length !== rightHandPose.length
  ) {
    problems.push(`left_hand_pose=${leftHandPose.length}`);
    problems.push(`right_hand_pose=${rightHandPose.length}`);
  }

  if (problems.length === 0) {
    return undefined;
  }

  return {
    summary: "SMPL-X vectors use unexpected sizes.",
    details: problems.join(", "),
  };
}

function SmplxParametersPanel(_props: SmplxParametersPanelProps): React.JSX.Element {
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
  const latestMessage = topicName ? messagesByTopic[topicName]?.[0] : undefined;
  const summaryEntries = useMemo(() => {
    const payload = latestMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }
    return summarizeMessage(payload as Record<string, unknown>);
  }, [latestMessage]);
  const parameterPreviewRows = useMemo(() => {
    const payload = latestMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }
    return buildParameterPreviewRows(payload as Record<string, unknown>);
  }, [latestMessage]);
  const vectorSizeIssue = useMemo(() => {
    const payload = latestMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return undefined;
    }
    return buildVectorSizeIssue(payload as Record<string, unknown>);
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
      siblingConfigCreator: (config) => ({
        ...config,
        topicPath: topicName,
        expectedSchemaName,
        lichtblickPanelTitle: "SMPL-X Parameters Raw Messages",
      }),
    });
  }, [expectedSchemaName, openSiblingPanel, topicName]);

  if (topicPath.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No SMPL-X topic configured.</EmptyState>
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
        <EmptyState>Waiting for next SMPL-X parameter update…</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">SMPL-X parameter summary</Typography>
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

        {(vectorSizeIssue || parameterPreviewRows.length > 0) && (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Parameter block preview</Typography>
            {vectorSizeIssue ? (
              <Stack gap={0.25}>
                <Typography variant="body2" color="warning.main">
                  {vectorSizeIssue.summary}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {vectorSizeIssue.details}
                </Typography>
              </Stack>
            ) : undefined}
            {parameterPreviewRows.length > 0 ? (
              <>
                <div className={classes.previewHeader}>
                  <Typography variant="caption" color="text.secondary">
                    Block
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Count
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Values
                  </Typography>
                </div>
                {parameterPreviewRows.map((row) => (
                  <div key={row.key} className={classes.previewRow}>
                    <Typography variant="body2">{row.label}</Typography>
                    <Typography variant="body2">{row.count}</Typography>
                    <Typography variant="body2">{row.values}</Typography>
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

export const defaultConfig: SmplxParametersPanelConfig = {
  topicPath: "/human/smplx/parameters",
  expectedSchemaName: "genrobot.SmplxParameters",
  lichtblickPanelTitle: "SMPL-X Parameters",
};

export default Panel(
  Object.assign(SmplxParametersPanel, {
    panelType: "SmplxParameters",
    defaultConfig,
  }),
);
