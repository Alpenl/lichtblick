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
const INSPECTION_SURFACE_LABEL = "Inspection / Fixed Camera Calibration";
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

type FixedCameraCalibrationPanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  lichtblickPanelTitle?: string;
};

type FixedCameraCalibrationPanelProps = {
  config: Immutable<FixedCameraCalibrationPanelConfig>;
  saveConfig: SaveConfig<FixedCameraCalibrationPanelConfig>;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
};

type CalibrationIssue = {
  summary: string;
  details: string;
};

function getTopicHealthMessage(
  topicHealthIssue: { status: string; message: string },
  expectedSchemaName?: string,
): string {
  if (topicHealthIssue.status !== "empty") {
    const expectedTarget = expectedSchemaName ?? "the expected camera calibration schema";
    return `${topicHealthIssue.message}\nFixed camera and depth views stay blocked until this topic resolves to ${expectedTarget}.`;
  }

  return `${topicHealthIssue.message}\nFixed camera and depth views stay blocked until camera calibration messages arrive.`;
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

function getNumericArray(value: unknown): number[] | undefined {
  return Array.isArray(value) && value.every(isFiniteNumber) ? value : undefined;
}

function formatFixed(value: number): string {
  return value.toFixed(3);
}

function buildSummaryEntries(message: Record<string, unknown>): SummaryEntry[] {
  const width = message.width;
  const height = message.height;
  const distortionModel = message.distortion_model;
  const frameId = message.frame_id;
  const intrinsics = getNumericArray(message.K);
  const distortion = getNumericArray(message.D);

  const resolution =
    isFiniteNumber(width) && width > 0 && isFiniteNumber(height) && height > 0
      ? `${width} x ${height}`
      : "Unavailable";
  const intrinsicsValue =
    intrinsics &&
    isFiniteNumber(intrinsics[0]) &&
    isFiniteNumber(intrinsics[4]) &&
    isFiniteNumber(intrinsics[2]) &&
    isFiniteNumber(intrinsics[5])
      ? `fx=${formatFixed(intrinsics[0])}, fy=${formatFixed(intrinsics[4])}, cx=${formatFixed(
          intrinsics[2],
        )}, cy=${formatFixed(intrinsics[5])}`
      : "Unavailable";

  return [
    {
      key: "frame",
      label: "Frame",
      value: typeof frameId === "string" && frameId.length > 0 ? frameId : "Unavailable",
    },
    {
      key: "resolution",
      label: "Resolution",
      value: resolution,
    },
    {
      key: "distortion-model",
      label: "Distortion model",
      value:
        typeof distortionModel === "string" && distortionModel.length > 0
          ? distortionModel
          : "Unavailable",
    },
    {
      key: "intrinsics",
      label: "Intrinsics",
      value: intrinsicsValue,
    },
    {
      key: "distortion-coefficients",
      label: "Distortion coefficients",
      value: distortion ? `${distortion.length} coeffs` : "Unavailable",
    },
  ];
}

function buildCalibrationIssues(message: Record<string, unknown>): CalibrationIssue[] {
  const issues: CalibrationIssue[] = [];
  const missingFields: string[] = [];

  if (typeof message.frame_id !== "string" || message.frame_id.length === 0) {
    missingFields.push("frame_id");
  }
  if (!isFiniteNumber(message.width) || message.width <= 0) {
    missingFields.push("width");
  }
  if (!isFiniteNumber(message.height) || message.height <= 0) {
    missingFields.push("height");
  }
  if (typeof message.distortion_model !== "string" || message.distortion_model.length === 0) {
    missingFields.push("distortion_model");
  }

  if (missingFields.length > 0) {
    issues.push({
      summary: "Calibration payload is incomplete.",
      details: `missing ${missingFields.join(", ")}`,
    });
  }

  const matrixSizes: string[] = [];
  if (Array.isArray(message.K) && message.K.length !== 9) {
    matrixSizes.push(`K=${message.K.length}`);
  }
  if (Array.isArray(message.P) && message.P.length !== 12) {
    matrixSizes.push(`P=${message.P.length}`);
  }
  if (Array.isArray(message.R) && message.R.length !== 9) {
    matrixSizes.push(`R=${message.R.length}`);
  }
  if (matrixSizes.length > 0) {
    issues.push({
      summary: "Calibration matrices have unexpected sizes.",
      details: matrixSizes.join(", "),
    });
  }

  if (Array.isArray(message.D) && message.D.length === 0) {
    issues.push({
      summary: "Distortion coefficients are empty.",
      details: "D=[]",
    });
  }

  return issues;
}

function FixedCameraCalibrationPanel(_props: FixedCameraCalibrationPanelProps): React.JSX.Element {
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
    return buildSummaryEntries(payload as Record<string, unknown>);
  }, [latestMessage]);
  const calibrationIssues = useMemo(() => {
    const payload = latestMessage?.message;
    if (payload == undefined || typeof payload !== "object" || Array.isArray(payload)) {
      return [];
    }
    return buildCalibrationIssues(payload as Record<string, unknown>);
  }, [latestMessage]);
  const downstreamBlockedSurfaces = useMemo(() => {
    if (!topicName) {
      return [];
    }

    return getAllBlockedSurfaces(mvpCoverageState).filter(
      (surface) =>
        surface.label !== INSPECTION_SURFACE_LABEL && surfaceTouchesTopic(surface, topicName),
    );
  }, [mvpCoverageState, topicName]);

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
        lichtblickPanelTitle: "Fixed Camera Calibration Raw Messages",
      }),
    });
  }, [expectedSchemaName, openSiblingPanel, topicName]);

  if (topicPath.length === 0) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No fixed camera calibration topic configured.</EmptyState>
      </>
    );
  }

  if (topicHealthIssue) {
    if (downstreamBlockedSurfaces.length === 0) {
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
        <EmptyState>Waiting for fixed camera calibration…</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">Fixed camera calibration summary</Typography>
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

        {calibrationIssues.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Calibration warnings</Typography>
            {calibrationIssues.map((issue) => (
              <Stack key={issue.summary} gap={0.25}>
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

export const defaultConfig: FixedCameraCalibrationPanelConfig = {
  topicPath: "/mvp/camera/fixed/camera_info",
  expectedSchemaName: "foxglove.CameraCalibration",
  lichtblickPanelTitle: "Fixed Camera Calibration",
};

export default Panel(
  Object.assign(FixedCameraCalibrationPanel, {
    panelType: "FixedCameraCalibration",
    defaultConfig,
  }),
);
