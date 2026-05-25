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
import { getTopicHealthIssue } from "@lichtblick/suite-base/panels/RawMessagesCommon/topicHealth";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";
import { TopicStats } from "@lichtblick/suite-base/players/types";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();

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

function selectTopicStats(ctx: MessagePipelineContext) {
  return ctx.playerState.activeData?.topicStats ?? EMPTY_TOPIC_STATS;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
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

function SmplxParametersPanel(_props: SmplxParametersPanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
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
        lichtblickPanelTitle: "SMPL-X Raw Messages",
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
    return (
      <>
        <PanelToolbar />
        <EmptyState>{topicHealthIssue.message}</EmptyState>
      </>
    );
  }

  if (!latestMessage) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>Waiting for next SMPL-X message…</EmptyState>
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
