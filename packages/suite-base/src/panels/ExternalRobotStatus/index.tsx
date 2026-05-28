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
import { TopicStats } from "@lichtblick/suite-base/players/types";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();

const useStyles = makeStyles()((theme) => ({
  body: {
    overflowY: "auto",
  },
  cardsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: theme.spacing(1.5),
    alignItems: "start",
    [`@media (max-width: ${theme.breakpoints.values.md}px)`]: {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
  card: {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(1.25),
    backgroundColor: theme.palette.background.paper,
    minWidth: 0,
  },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 104px) minmax(0, 1fr)",
    gap: theme.spacing(1),
    alignItems: "start",
  },
  topicName: {
    wordBreak: "break-all",
  },
}));

type SummaryKind = "cameraCalibration" | "imu" | "magneticEncoder" | "robotInfo" | "systemInfo";

type ExternalRobotStatusCardConfig = {
  title: string;
  topicPath: string;
  expectedSchemaName?: string;
  rawMessagesTitle?: string;
  summaryKind: SummaryKind;
};

type ExternalRobotStatusPanelConfig = {
  lichtblickPanelTitle?: string;
  cards: ExternalRobotStatusCardConfig[];
};

type ExternalRobotStatusPanelProps = {
  config: Immutable<ExternalRobotStatusPanelConfig>;
  saveConfig: SaveConfig<ExternalRobotStatusPanelConfig>;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
};

type CardState = ExternalRobotStatusCardConfig & {
  topicName?: string;
  topicHealthIssue?: { status: string; message: string };
  summaryEntries: SummaryEntry[];
};

function selectTopicStats(ctx: MessagePipelineContext) {
  return ctx.playerState.activeData?.topicStats ?? EMPTY_TOPIC_STATS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != undefined && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function getNumericArray(value: unknown): number[] | undefined {
  return Array.isArray(value) && value.every(isFiniteNumber) ? value : undefined;
}

function getVector3(value: unknown): { x: number; y: number; z: number } | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const x = value.x;
  const y = value.y;
  const z = value.z;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) ? { x, y, z } : undefined;
}

function formatTriplet(value: { x: number; y: number; z: number }): string {
  return [value.x, value.y, value.z].map((item) => item.toFixed(3)).join(", ");
}

function buildCameraCalibrationSummary(message: Record<string, unknown>): SummaryEntry[] {
  const width = message.width;
  const height = message.height;
  const distortionModel = message.distortion_model;
  const intrinsics = getNumericArray(message.K);

  return [
    {
      key: "resolution",
      label: "Resolution",
      value:
        isFiniteNumber(width) && isFiniteNumber(height) && width > 0 && height > 0
          ? `${width} x ${height}`
          : "Unavailable",
    },
    {
      key: "distortion",
      label: "Distortion",
      value:
        typeof distortionModel === "string" && distortionModel.length > 0
          ? distortionModel
          : "Unavailable",
    },
    {
      key: "intrinsics",
      label: "Intrinsics",
      value:
        intrinsics &&
        isFiniteNumber(intrinsics[0]) &&
        isFiniteNumber(intrinsics[4]) &&
        isFiniteNumber(intrinsics[2]) &&
        isFiniteNumber(intrinsics[5])
          ? `fx=${intrinsics[0].toFixed(1)}, fy=${intrinsics[4].toFixed(1)}, cx=${intrinsics[2].toFixed(1)}, cy=${intrinsics[5].toFixed(1)}`
          : "Unavailable",
    },
  ];
}

function buildImuSummary(message: Record<string, unknown>): SummaryEntry[] {
  const angularVelocity = getVector3(message.angular_velocity);
  const linearAcceleration = getVector3(message.linear_acceleration);

  return [
    {
      key: "angular-velocity",
      label: "Angular vel.",
      value: angularVelocity ? formatTriplet(angularVelocity) : "Unavailable",
    },
    {
      key: "linear-acceleration",
      label: "Linear accel.",
      value: linearAcceleration ? formatTriplet(linearAcceleration) : "Unavailable",
    },
  ];
}

function buildMagneticEncoderSummary(message: Record<string, unknown>): SummaryEntry[] {
  const value = message.value;
  const header = isRecord(message.header) ? message.header : undefined;
  const sequenceNumber = header?.sequence_num;

  return [
    {
      key: "value",
      label: "Value",
      value: isFiniteNumber(value) ? value.toFixed(6) : "Unavailable",
    },
    {
      key: "sequence",
      label: "Sequence",
      value:
        typeof sequenceNumber === "number" || typeof sequenceNumber === "string"
          ? String(sequenceNumber)
          : "Unavailable",
    },
  ];
}

function buildRobotInfoSummary(message: Record<string, unknown>): SummaryEntry[] {
  const robotName = message.robot_name;
  const baseLink = isRecord(message.base_link) ? message.base_link : undefined;
  const baseLinkName = baseLink?.name;
  const baseLinkTransform = isRecord(baseLink?.transform) ? baseLink.transform : undefined;
  const baseLinkPosition = getVector3(baseLinkTransform?.position);

  return [
    {
      key: "robot-name",
      label: "Robot",
      value: typeof robotName === "string" && robotName.length > 0 ? robotName : "Unavailable",
    },
    {
      key: "base-link",
      label: "Base link",
      value:
        typeof baseLinkName === "string" && baseLinkName.length > 0 ? baseLinkName : "Unavailable",
    },
    {
      key: "base-position",
      label: "Base position",
      value: baseLinkPosition ? formatTriplet(baseLinkPosition) : "Unavailable",
    },
  ];
}

function buildSystemInfoSummary(message: Record<string, unknown>): SummaryEntry[] {
  const pid = message.pid;
  const cpuPercent = message.cpu_percent;
  const memoryPercent = message.memory_percent;
  const rssKb = message.rss_kb;

  return [
    {
      key: "pid",
      label: "PID",
      value: typeof pid === "string" && pid.length > 0 ? pid : "Unavailable",
    },
    {
      key: "cpu",
      label: "CPU",
      value: isFiniteNumber(cpuPercent) ? `${cpuPercent.toFixed(3)}%` : "Unavailable",
    },
    {
      key: "memory",
      label: "Memory",
      value:
        isFiniteNumber(memoryPercent) || typeof memoryPercent === "string"
          ? `${Number(memoryPercent).toFixed(3)}%`
          : "Unavailable",
    },
    {
      key: "rss",
      label: "RSS",
      value: typeof rssKb === "string" && rssKb.length > 0 ? `${rssKb} KB` : "Unavailable",
    },
  ];
}

function buildSummaryEntries(
  summaryKind: SummaryKind,
  message: Record<string, unknown>,
): SummaryEntry[] {
  switch (summaryKind) {
    case "cameraCalibration":
      return buildCameraCalibrationSummary(message);
    case "imu":
      return buildImuSummary(message);
    case "magneticEncoder":
      return buildMagneticEncoderSummary(message);
    case "robotInfo":
      return buildRobotInfoSummary(message);
    case "systemInfo":
      return buildSystemInfoSummary(message);
  }
}

function ExternalRobotStatusPanel({
  config,
  saveConfig: _saveConfig,
}: ExternalRobotStatusPanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);

  const resolvedCards = useMemo(
    () =>
      config.cards.map((card) => ({
        ...card,
        topicName: parseMessagePath(card.topicPath)?.topicName,
      })),
    [config.cards],
  );
  const topicsByName = useMemo(
    () => new Map(topics.map((topic) => [topic.name, topic])),
    [topics],
  );
  const topicNames = useMemo(
    () =>
      resolvedCards
        .flatMap((card) => (card.topicName ? [card.topicName] : []))
        .filter((topicName, index, allNames) => allNames.indexOf(topicName) === index),
    [resolvedCards],
  );
  const messagesByTopic = useMessagesByTopic({
    topics: topicNames,
    historySize: 1,
  });

  const cardStates = useMemo<CardState[]>(
    () =>
      resolvedCards.map((card) => {
        const topic = card.topicName ? topicsByName.get(card.topicName) : undefined;
        const topicHealthIssue =
          card.topicName && card.topicPath.length > 0
            ? getTopicHealthIssue({
                topicName: card.topicName,
                topic,
                expectedSchemaName: card.expectedSchemaName,
                datatypes,
                topicStats,
              })
            : undefined;
        const latestMessage = card.topicName ? messagesByTopic[card.topicName]?.[0] : undefined;
        const payload = latestMessage?.message;
        const summaryEntries =
          payload != undefined && isRecord(payload)
            ? buildSummaryEntries(card.summaryKind, payload)
            : [];

        return {
          ...card,
          topicName: card.topicName,
          topicHealthIssue,
          summaryEntries,
        };
      }),
    [datatypes, messagesByTopic, resolvedCards, topicStats, topicsByName],
  );

  const openRawPayload = useCallback(
    (cardState: CardState) => {
      if (!cardState.topicName) {
        return;
      }

      openSiblingPanel({
        panelType: "RawMessages",
        updateIfExists: true,
        siblingConfigCreator: (prevConfig) => ({
          ...prevConfig,
          topicPath: cardState.topicName,
          expectedSchemaName: cardState.expectedSchemaName,
          lichtblickPanelTitle: cardState.rawMessagesTitle ?? `${cardState.title} Raw Messages`,
        }),
      });
    },
    [openSiblingPanel],
  );

  if (config.cards.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No external robot status cards configured.</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.cardsGrid}>
          {cardStates.map((cardState) => (
            <Stack key={`${cardState.title}-${cardState.topicPath}`} className={classes.card} gap={1}>
              <Stack gap={0.25}>
                <Typography variant="subtitle2">{cardState.title}</Typography>
                <Typography variant="caption" color="text.secondary" className={classes.topicName}>
                  {cardState.topicName ?? cardState.topicPath}
                </Typography>
              </Stack>

              {cardState.topicHealthIssue ? (
                <Typography variant="body2" color="warning.main">
                  {cardState.topicHealthIssue.message}
                </Typography>
              ) : cardState.summaryEntries.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Waiting for next message…
                </Typography>
              ) : (
                <Stack gap={0.75}>
                  {cardState.summaryEntries.map((entry) => (
                    <div key={entry.key} className={classes.row}>
                      <Typography variant="caption" color="text.secondary">
                        {entry.label}
                      </Typography>
                      <Typography variant="body2">{entry.value}</Typography>
                    </div>
                  ))}
                </Stack>
              )}

              <Stack direction="row" justifyContent="flex-start">
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    openRawPayload(cardState);
                  }}
                >
                  Open raw payload
                </Button>
              </Stack>
            </Stack>
          ))}
        </Stack>
      </Stack>
    </>
  );
}

export const defaultConfig: ExternalRobotStatusPanelConfig = {
  lichtblickPanelTitle: "External Robot Status",
  cards: [],
};

export default Panel(
  Object.assign(ExternalRobotStatusPanel, {
    panelType: "ExternalRobotStatus",
    defaultConfig,
  }),
);
