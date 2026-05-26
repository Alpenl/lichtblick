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
import { Shared3DPanelState } from "@lichtblick/suite-base/panels/ThreeDeeRender/types";
import { TopicStats } from "@lichtblick/suite-base/players/types";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const selectMvpCoverageState = (state: {
  sharedPanelState?: Record<string, unknown>;
}): MvpCoverageSharedState | undefined =>
  state.sharedPanelState?.[MVP_COVERAGE_PANEL_TYPE] as MvpCoverageSharedState | undefined;
const selectThreeDeeSharedState = (state: {
  sharedPanelState?: Record<string, unknown>;
}): Shared3DPanelState | undefined =>
  state.sharedPanelState?.["3D"] as Shared3DPanelState | undefined;
const PREVIEW_LIMIT = 5;
const PRIMITIVE_KEYS = [
  "models",
  "cubes",
  "spheres",
  "cylinders",
  "lines",
  "triangles",
  "texts",
  "arrows",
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
  previewHeader: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.7fr)",
    gap: theme.spacing(1),
    alignItems: "center",
  },
  previewRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.7fr)",
    gap: theme.spacing(1),
    alignItems: "start",
    paddingTop: theme.spacing(0.5),
    paddingBottom: theme.spacing(0.5),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
}));

export type SceneUpdateSummaryPanelConfig = {
  topicPath: string;
  expectedSchemaName?: string;
  lichtblickPanelTitle?: string;
};

export type SceneUpdateSummaryPanelDefinition = {
  panelTitle: string;
  rawMessagesTitle: string;
  noTopicMessage: string;
  waitingMessage: string;
  blockedTopicHealthMessage?: string;
  emptyTopicHealthMessage?: string;
};

type SceneUpdateSummaryPanelProps = {
  config: Immutable<SceneUpdateSummaryPanelConfig>;
  saveConfig: SaveConfig<SceneUpdateSummaryPanelConfig>;
  definition: SceneUpdateSummaryPanelDefinition;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
  preview?: string;
};

type MeshIssue = {
  key: string;
  summary: string;
  details: string;
};

type ModelResourceRow = {
  key: string;
  entityId: string;
  mediaType: string;
  source: string;
  isEmpty: boolean;
};

function getTopicHealthMessage(
  topicHealthIssue: { status: string; message: string },
  expectedSchemaName?: string,
  definition?: Pick<
    SceneUpdateSummaryPanelDefinition,
    "blockedTopicHealthMessage" | "emptyTopicHealthMessage"
  >,
): string {
  if (topicHealthIssue.status !== "empty") {
    const expectedTarget = expectedSchemaName ?? "the expected scene update schema";
    return `${topicHealthIssue.message}\n${
      definition?.blockedTopicHealthMessage ??
      `Comparison and inspection views stay blocked until this topic resolves to ${expectedTarget}.`
    }`;
  }

  return `${topicHealthIssue.message}\n${
    definition?.emptyTopicHealthMessage ??
    "Comparison and inspection views stay blank until this topic publishes scene entities."
  }`;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != undefined && typeof value === "object" && !Array.isArray(value);
}

function getRecordArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isRecord);
}

function getByteLength(value: unknown): number {
  if (value instanceof Uint8Array) {
    return value.length;
  }
  if (Array.isArray(value)) {
    return value.length;
  }
  return 0;
}

function buildSummary(message: Record<string, unknown>): {
  summaryEntries: SummaryEntry[];
  modelResources: ModelResourceRow[];
  issues: MeshIssue[];
} {
  const entities = getRecordArray(message.entities);
  const deletions = getRecordArray(message.deletions);
  const uniqueFrames = Array.from(
    new Set(
      entities
        .map((entity) => entity.frame_id)
        .filter((frameId): frameId is string => typeof frameId === "string" && frameId.length > 0),
    ),
  );
  const uniqueIds = Array.from(
    new Set(
      entities
        .map((entity) => entity.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  );

  const primitiveCounts = Object.fromEntries(
    PRIMITIVE_KEYS.map((key) => [key, 0]),
  ) as Record<(typeof PRIMITIVE_KEYS)[number], number>;
  const modelResources: ModelResourceRow[] = [];
  let missingIdentityCount = 0;
  let emptyGeometryCount = 0;

  entities.forEach((entity, entityIndex) => {
    const missingFrameId = typeof entity.frame_id !== "string" || entity.frame_id.length === 0;
    const missingId = typeof entity.id !== "string" || entity.id.length === 0;
    if (missingFrameId || missingId) {
      missingIdentityCount += 1;
    }

    let entityPrimitiveCount = 0;
    for (const key of PRIMITIVE_KEYS) {
      const values = getRecordArray(entity[key]);
      primitiveCounts[key] += values.length;
      entityPrimitiveCount += values.length;

      if (key === "models") {
        values.forEach((model, modelIndex) => {
          const url = typeof model.url === "string" ? model.url : "";
          const mediaType =
            typeof model.media_type === "string" && model.media_type.length > 0
              ? model.media_type
              : "unknown";
          const dataLength = getByteLength(model.data);
          const source =
            url.length > 0 ? url : dataLength > 0 ? `embedded ${dataLength} bytes` : "";
          modelResources.push({
            key: `${entityIndex}-${modelIndex}`,
            entityId:
              typeof entity.id === "string" && entity.id.length > 0 ? entity.id : `entity#${entityIndex}`,
            mediaType,
            source: source.length > 0 ? source : "(empty)",
            isEmpty: source.length === 0,
          });
        });
      }
    }

    if (entityPrimitiveCount === 0) {
      emptyGeometryCount += 1;
    }
  });

  const nonZeroPrimitiveCounts = PRIMITIVE_KEYS.filter((key) => primitiveCounts[key] > 0).map(
    (key) => `${key}=${primitiveCounts[key]}`,
  );
  const totalPrimitiveCount = PRIMITIVE_KEYS.reduce((sum, key) => sum + primitiveCounts[key], 0);

  const summaryEntries: SummaryEntry[] = [
    {
      key: "entity-count",
      label: "Entity count",
      value: `${entities.length} entities`,
      preview: uniqueIds.slice(0, 3).join(", ") || undefined,
    },
    {
      key: "deletion-count",
      label: "Deletion count",
      value: `${deletions.length} deletions`,
    },
    {
      key: "frame-ids",
      label: "Frame IDs",
      value: `${uniqueFrames.length} frames`,
      preview: uniqueFrames.slice(0, 3).join(", ") || undefined,
    },
    {
      key: "entity-ids",
      label: "Entity IDs",
      value: `${uniqueIds.length} ids`,
      preview: uniqueIds.slice(0, 3).join(", ") || undefined,
    },
    {
      key: "model-primitives",
      label: "Model primitives",
      value: `${primitiveCounts.models} models`,
      preview: modelResources.length > 0 ? `${modelResources.length} resource refs` : undefined,
    },
    {
      key: "primitive-mix",
      label: "Primitive mix",
      value: nonZeroPrimitiveCounts.join(", ") || "no geometry primitives",
      preview: `${totalPrimitiveCount} primitives`,
    },
  ];

  const issues: MeshIssue[] = [];
  if (entities.length === 0) {
    issues.push({
      key: "no-entities",
      summary: "Scene update contains no mesh entities.",
      details: "entities=[]",
    });
  }
  if (missingIdentityCount > 0) {
    issues.push({
      key: "missing-identity",
      summary: "Scene entity metadata is incomplete.",
      details: `missing frame_id, id on ${missingIdentityCount} entities`,
    });
  }
  const emptyModelCount = modelResources.filter((resource) => resource.isEmpty).length;
  if (emptyModelCount > 0) {
    issues.push({
      key: "empty-model-resource",
      summary: "Mesh model has no embedded data or URL.",
      details: `${emptyModelCount} model resources are empty`,
    });
  }
  if (emptyGeometryCount > 0) {
    issues.push({
      key: "no-geometry",
      summary: "Mesh entities contain no geometry primitives.",
      details: `${emptyGeometryCount} entities have no models or scene primitives`,
    });
  }

  return {
    summaryEntries,
    modelResources: modelResources.slice(0, PREVIEW_LIMIT),
    issues,
  };
}

export function SceneUpdateSummaryPanel({
  config,
  definition,
}: SceneUpdateSummaryPanelProps): React.JSX.Element {
  const { classes } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const mvpCoverageState = useCurrentLayoutSelector(selectMvpCoverageState);
  const threeDeeSharedState = useCurrentLayoutSelector(selectThreeDeeSharedState);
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
        modelResources: [] as ModelResourceRow[],
        issues: [] as MeshIssue[],
      };
    }
    return buildSummary(payload);
  }, [latestMessage]);
  const tfSyncRisks = useMemo(
    () =>
      (mvpCoverageState?.criticalWarnings ?? []).filter((warning) => warning.topics.includes("/tf")),
    [mvpCoverageState?.criticalWarnings],
  );
  const blockedMvpSurfaces = useMemo(() => {
    if (!topicName) {
      return [];
    }

    return (mvpCoverageState?.blockedSurfaces ?? []).filter((surface) =>
      surfaceTouchesTopic(surface, topicName),
    );
  }, [mvpCoverageState?.blockedSurfaces, topicName]);
  const inspectionBlockers = useMemo(() => {
    if (!topicName) {
      return [];
    }

    return (mvpCoverageState?.blockedInspectionSurfaces ?? []).filter((surface) =>
      surfaceTouchesTopic(surface, topicName),
    );
  }, [mvpCoverageState?.blockedInspectionSurfaces, topicName]);
  const comparisonRuntimeWarnings = useMemo(() => {
    if (!topicName) {
      return [];
    }

    return threeDeeSharedState?.comparisonSceneRuntimeWarningsByTopic?.[topicName] ?? [];
  }, [threeDeeSharedState?.comparisonSceneRuntimeWarningsByTopic, topicName]);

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
    if (blockedMvpSurfaces.length === 0 && inspectionBlockers.length === 0) {
      return (
        <>
          <PanelToolbar />
          <EmptyState>
            {getTopicHealthMessage(topicHealthIssue, expectedSchemaName, definition)}
          </EmptyState>
        </>
      );
    }

    return (
      <>
        <PanelToolbar />
        <Stack className={classes.body} fullHeight padding={2} gap={2}>
          <EmptyState>
            {getTopicHealthMessage(topicHealthIssue, expectedSchemaName, definition)}
          </EmptyState>
          {blockedMvpSurfaces.length > 0 ? (
            <Stack className={classes.card} gap={1}>
              <Typography variant="subtitle2">Blocked MVP surfaces</Typography>
              {blockedMvpSurfaces.map((surface) => (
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
          {inspectionBlockers.length > 0 ? (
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
          ) : undefined}
        </Stack>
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

        {comparisonRuntimeWarnings.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">3D runtime warnings</Typography>
            {comparisonRuntimeWarnings.map((warning) => (
              <Stack key={warning} gap={0.25}>
                <Typography variant="body2" color="warning.main">
                  {warning}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Comparison mesh rendering is degraded even though this topic is publishing.
                </Typography>
              </Stack>
            ))}
          </Stack>
        ) : undefined}

        {summary.modelResources.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Model resource preview</Typography>
            <div className={classes.previewHeader}>
              <Typography variant="caption" color="text.secondary">
                Entity
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Media type
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Resource
              </Typography>
            </div>
            {summary.modelResources.map((row) => (
              <div key={row.key} className={classes.previewRow}>
                <Typography variant="body2">{row.entityId}</Typography>
                <Typography variant="body2">{row.mediaType}</Typography>
                <Typography variant="body2">{row.source}</Typography>
              </div>
            ))}
          </Stack>
        ) : undefined}

        {summary.issues.length > 0 ? (
          <Stack className={classes.card} gap={1}>
            <Typography variant="subtitle2">Mesh integrity checks</Typography>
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
