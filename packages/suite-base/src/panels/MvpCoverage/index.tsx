// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { Button, Divider, Typography } from "@mui/material";
import { useEffect, useMemo } from "react";
import { makeStyles } from "tss-react/mui";

import { useDataSourceInfo } from "@lichtblick/suite-base/PanelAPI";
import CopyButton from "@lichtblick/suite-base/components/CopyButton";
import {
  MessagePipelineContext,
  useMessagePipeline,
} from "@lichtblick/suite-base/components/MessagePipeline";
import EmptyState from "@lichtblick/suite-base/components/EmptyState";
import Panel from "@lichtblick/suite-base/components/Panel";
import PanelToolbar from "@lichtblick/suite-base/components/PanelToolbar";
import Stack from "@lichtblick/suite-base/components/Stack";
import { useCurrentLayoutActions } from "@lichtblick/suite-base/context/CurrentLayoutContext";
import { TopicStats } from "@lichtblick/suite-base/players/types";
import { formatDuration } from "@lichtblick/suite-base/util/formatTime";
import { formatTimeRaw } from "@lichtblick/suite-base/util/time";

import { MVP_TOPIC_CONTRACT, MvpStage, summarizeMvpCoverage } from "./contract";
import { MVP_COVERAGE_PANEL_TYPE, MvpCoverageSharedState } from "./sharedState";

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
  list: {
    margin: 0,
    paddingLeft: theme.spacing(2.5),
  },
  row: {
    display: "grid",
    gridTemplateColumns: "72px 1fr",
    gap: theme.spacing(1),
    alignItems: "start",
  },
  stageTag: {
    color: theme.palette.text.secondary,
    fontVariantNumeric: "tabular-nums",
  },
}));

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();

function selectTopicStats(ctx: MessagePipelineContext) {
  return ctx.playerState.activeData?.topicStats ?? EMPTY_TOPIC_STATS;
}

function Section({
  title,
  emptyText,
  items,
}: {
  title: string;
  emptyText: string;
  items: React.ReactNode[];
}): React.JSX.Element {
  const { classes } = useStyles();

  return (
    <Stack gap={1}>
      <Typography variant="subtitle2">{title}</Typography>
      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {emptyText}
        </Typography>
      ) : (
        <ul className={classes.list}>
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      )}
    </Stack>
  );
}

function stageSummary(stage: MvpStage): string {
  if (stage === "A") {
    return "Pipeline A";
  }
  if (stage === "B") {
    return "Pipeline B";
  }
  return "Pipeline C";
}

function describeBlockedSurface(surface: {
  missingTopics: readonly string[];
  invalidTopics: readonly string[];
  emptyTopics: readonly string[];
}): string {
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

function appendCueSheetSection(lines: string[], title: string, entries: string[]): void {
  if (entries.length === 0) {
    return;
  }

  lines.push(title);
  lines.push(...entries.map((entry) => `- ${entry}`));
  lines.push("");
}

function groupBlockedSurfaces(
  blockedSurfaces: ReturnType<typeof summarizeMvpCoverage>["layoutReadiness"]["blockedSurfaces"],
): Array<{
  title: string;
  items: typeof blockedSurfaces;
}> {
  const groups = [
    {
      title: "Blocked vision surfaces",
      items: blockedSurfaces.filter((surface) => surface.label.startsWith("Vision / ")),
    },
    {
      title: "Blocked comparison surfaces",
      items: blockedSurfaces.filter((surface) => surface.label.startsWith("Comparison / ")),
    },
    {
      title: "Blocked inspection surfaces",
      items: blockedSurfaces.filter((surface) => surface.label.startsWith("Inspection / ")),
    },
    {
      title: "Other blocked surfaces",
      items: blockedSurfaces.filter(
        (surface) =>
          !surface.label.startsWith("Vision / ") &&
          !surface.label.startsWith("Comparison / ") &&
          !surface.label.startsWith("Inspection / "),
      ),
    },
  ];

  return groups.filter((group) => group.items.length > 0);
}

function buildDemoCueSheet(summary: ReturnType<typeof summarizeMvpCoverage>): string {
  const lines = [
    "MVP demo cue sheet",
    `Demo readiness: ${summary.demoReadiness.reason}`,
    `Coverage: ${summary.coverage.present} / ${summary.coverage.required} present, ${summary.coverage.withMessages} / ${summary.coverage.required} with messages`,
  ];

  for (const stage of ["A", "B", "C"] as const) {
    const entry = summary.stageCoverage[stage];
    lines.push(
      `${entry.label}: ${entry.present} present, ${entry.withMessages} with messages, required ${entry.required}`,
    );
  }

  const demoTimelineGroup = summary.timelineReadiness.groups.find(
    (group) => group.label === "Milestone 1 demo",
  );
  if (demoTimelineGroup) {
    lines.push(`Milestone 1 timeline: ${demoTimelineGroup.reason}`);
  }
  lines.push("");

  if (summary.demoCues.recommendedWindow) {
    lines.push(
      `Recommended segment: ${formatTimeRaw(summary.demoCues.recommendedWindow.start)} -> ${formatTimeRaw(summary.demoCues.recommendedWindow.end)} (${formatDuration(summary.demoCues.recommendedWindow.duration)})`,
    );
    lines.push("Checkpoints");
    lines.push(
      ...summary.demoCues.checkpoints.map(
        (cue) => `- ${cue.label}: ${cue.focusLabel} at ${formatTimeRaw(cue.time)}`,
      ),
    );
    lines.push("");
  } else {
    lines.push(`Cue guidance: ${summary.demoCues.reason}`);
    lines.push("");
  }

  appendCueSheetSection(
    lines,
    "Shared playback windows",
    summary.timelineReadiness.groups.map((group) => `${group.label}: ${group.reason}`),
  );
  appendCueSheetSection(
    lines,
    "Critical sync risks",
    summary.criticalWarnings.map((warning) => `${warning.label}: ${warning.reason}`),
  );
  appendCueSheetSection(
    lines,
    "Blocked demo surfaces",
    summary.layoutReadiness.blockedSurfaces.map(
      (surface) => `${surface.label}: ${describeBlockedSurface(surface)}`,
    ),
  );

  return lines.join("\n").trimEnd();
}

function buildDemoAssetChecklist(summary: ReturnType<typeof summarizeMvpCoverage>): string {
  const lines = ["MVP demo asset checklist"];

  if (summary.demoCues.recommendedWindow) {
    lines.push(
      `Recommended segment: ${formatTimeRaw(summary.demoCues.recommendedWindow.start)} -> ${formatTimeRaw(summary.demoCues.recommendedWindow.end)} (${formatDuration(summary.demoCues.recommendedWindow.duration)})`,
    );
  } else {
    lines.push(`Recommended segment unavailable: ${summary.demoCues.reason}`);
  }
  lines.push("");

  const startCue = summary.demoCues.checkpoints[0];
  const midpointCue = summary.demoCues.checkpoints[1];
  const endCue = summary.demoCues.checkpoints[summary.demoCues.checkpoints.length - 1];

  appendCueSheetSection(lines, "Screenshot targets", [
    startCue ? `Opening overview: ${startCue.label} at ${formatTimeRaw(startCue.time)}` : "",
    midpointCue
      ? `Human comparison: ${midpointCue.label} at ${formatTimeRaw(midpointCue.time)}`
      : "",
    midpointCue
      ? `Object comparison: ${midpointCue.label} at ${formatTimeRaw(midpointCue.time)}`
      : "",
    endCue ? `Robot comparison: ${endCue.label} at ${formatTimeRaw(endCue.time)}` : "",
    startCue ? `Vision reference: ${startCue.label} at ${formatTimeRaw(startCue.time)}` : "",
  ].filter(Boolean));

  appendCueSheetSection(lines, "Recording targets", [
    summary.demoCues.recommendedWindow
      ? `Full demo segment: ${formatTimeRaw(summary.demoCues.recommendedWindow.start)} -> ${formatTimeRaw(summary.demoCues.recommendedWindow.end)} (${formatDuration(summary.demoCues.recommendedWindow.duration)})`
      : "",
    ...summary.demoCues.checkpoints.map(
      (cue) => `Clip ${cue.label}: ${cue.focusLabel} at ${formatTimeRaw(cue.time)}`,
    ),
  ].filter(Boolean));

  appendCueSheetSection(lines, "Risk notes", [
    ...(summary.criticalWarnings.length > 0
      ? summary.criticalWarnings.map((warning) => `${warning.label}: ${warning.reason}`)
      : ["No critical sync risks detected."]),
    ...(summary.layoutReadiness.blockedSurfaces.length > 0
      ? summary.layoutReadiness.blockedSurfaces.map(
          (surface) => `${surface.label}: ${describeBlockedSurface(surface)}`,
        )
      : ["No blocked demo surfaces."]),
  ]);

  return lines.join("\n").trimEnd();
}

function MvpCoveragePanel(): React.JSX.Element {
  const { classes } = useStyles();
  const { topics, startTime } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const pausePlayback = useMessagePipeline((ctx) => ctx.pausePlayback);
  const seekPlayback = useMessagePipeline((ctx) => ctx.seekPlayback);
  const { updateSharedPanelState } = useCurrentLayoutActions();
  const summary = useMemo(() => summarizeMvpCoverage(topics, topicStats), [topicStats, topics]);
  const stageCoverageEntries = useMemo(
    () => (["A", "B", "C"] as const).map((stage) => summary.stageCoverage[stage]),
    [summary.stageCoverage],
  );
  const demoCueSheet = useMemo(() => buildDemoCueSheet(summary), [summary]);
  const demoAssetChecklist = useMemo(() => buildDemoAssetChecklist(summary), [summary]);
  const blockedSurfaceGroups = useMemo(
    () => groupBlockedSurfaces(summary.layoutReadiness.blockedSurfaces),
    [summary.layoutReadiness.blockedSurfaces],
  );
  const sharedCueState = useMemo<MvpCoverageSharedState>(
    () => ({
      demoCues: {
        ready: summary.demoCues.ready,
        reason: summary.demoCues.reason,
        recommendedWindow: summary.demoCues.recommendedWindow,
        checkpoints: summary.demoCues.checkpoints,
      },
      criticalWarnings: summary.criticalWarnings,
      blockedSurfaces: summary.layoutReadiness.blockedSurfaces.filter((surface) =>
        surface.label.startsWith("Comparison / "),
      ),
      blockedVisionSurfaces: summary.layoutReadiness.blockedSurfaces.filter((surface) =>
        surface.label.startsWith("Vision / "),
      ),
      blockedInspectionSurfaces: summary.layoutReadiness.blockedSurfaces.filter((surface) =>
        surface.label.startsWith("Inspection / "),
      ),
    }),
    [summary.criticalWarnings, summary.demoCues, summary.layoutReadiness.blockedSurfaces],
  );

  useEffect(() => {
    updateSharedPanelState(MVP_COVERAGE_PANEL_TYPE, sharedCueState);
  }, [sharedCueState, updateSharedPanelState]);

  useEffect(
    () => () => {
      updateSharedPanelState(MVP_COVERAGE_PANEL_TYPE, {});
    },
    [updateSharedPanelState],
  );

  if (!startTime) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>Waiting for data…</EmptyState>
      </>
    );
  }

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.card} gap={1}>
          <Typography variant="h6">MVP topic coverage</Typography>
          <Typography variant="body1">
            {summary.coverage.present} / {summary.coverage.required} required topics present
          </Typography>
          <Typography variant="body2">
            {summary.coverage.withMessages} / {summary.coverage.required} required topics with
            messages
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Validates the current `merged_episode.mcap` against the 15-channel MVP contract defined
            in `docs/项目/MVP阶段开工清单.md`.
          </Typography>
        </Stack>

        <Stack className={classes.card} gap={1}>
          <Typography variant="subtitle2">Demo readiness</Typography>
          <Typography
            variant="body2"
            color={summary.demoReadiness.ready ? "success.main" : "text.primary"}
          >
            {summary.demoReadiness.reason}
          </Typography>
          {stageCoverageEntries.map((stage) => (
            <Typography key={stage.label} variant="body2">
              {stage.label}: {stage.present} present, {stage.withMessages} with messages, required{" "}
              {stage.required}
            </Typography>
          ))}
        </Stack>

        <Stack className={classes.card} gap={1}>
          <Section
            title="Shared playback windows"
            emptyText="No timing evidence available yet."
            items={summary.timelineReadiness.groups.map((group) => (
              <Stack key={group.label} gap={0.25}>
                <Typography variant="body2">{group.label}</Typography>
                <Typography
                  variant="caption"
                  color={group.status === "ready" ? "success.main" : "text.secondary"}
                >
                  {group.reason}
                </Typography>
              </Stack>
            ))}
          />
        </Stack>

        <Stack className={classes.card} gap={1}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
            <Typography variant="subtitle2">Demo cue sheet</Typography>
            <Stack direction="row" gap={1}>
              <CopyButton size="small" getText={() => demoCueSheet}>
                Copy demo cue sheet
              </CopyButton>
              <CopyButton size="small" getText={() => demoAssetChecklist}>
                Copy demo asset checklist
              </CopyButton>
            </Stack>
          </Stack>
          {summary.demoCues.ready && summary.demoCues.recommendedWindow ? (
            <>
              <Typography variant="caption" color="text.secondary">
                Recommended segment {formatTimeRaw(summary.demoCues.recommendedWindow.start)} -&gt;{" "}
                {formatTimeRaw(summary.demoCues.recommendedWindow.end)} (
                {formatDuration(summary.demoCues.recommendedWindow.duration)})
              </Typography>
              {summary.demoCues.checkpoints.map((cue) => (
                <Stack
                  key={cue.key}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  gap={1}
                >
                  <Stack gap={0.25}>
                    <Typography variant="body2">{cue.label}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {cue.focusLabel} at {formatTimeRaw(cue.time)}
                    </Typography>
                  </Stack>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      pausePlayback?.();
                      seekPlayback?.(cue.time);
                    }}
                  >
                    {`Jump to ${cue.label.toLowerCase()}`}
                  </Button>
                </Stack>
              ))}
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {summary.demoCues.reason}
            </Typography>
          )}
        </Stack>

        <Stack className={classes.card} gap={1}>
          <Section
            title="Critical sync risks"
            emptyText="No critical calibration or TF risks detected."
            items={summary.criticalWarnings.map((warning) => (
              <Stack key={warning.label} gap={0.25}>
                <Typography variant="body2">{warning.label}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {warning.reason}
                </Typography>
              </Stack>
            ))}
          />
        </Stack>

        <Stack className={classes.card} gap={1}>
          <Typography variant="subtitle2">Blocked demo surfaces</Typography>
          {blockedSurfaceGroups.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              All default demo surfaces have the required topics.
            </Typography>
          ) : (
            blockedSurfaceGroups.map((group) => (
              <Section
                key={group.title}
                title={group.title}
                emptyText=""
                items={group.items.map((surface) => {
                  return (
                    <Stack key={surface.label} gap={0.25}>
                      <Typography variant="body2">{surface.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {describeBlockedSurface(surface)}
                      </Typography>
                    </Stack>
                  );
                })}
              />
            ))
          )}
        </Stack>

        <Stack className={classes.card} gap={1}>
          <Typography variant="subtitle2">Canonical contract topics</Typography>
          {MVP_TOPIC_CONTRACT.map((entry) => (
            <div key={entry.key} className={classes.row}>
              <Typography variant="body2" className={classes.stageTag}>
                {stageSummary(entry.stage)}
              </Typography>
              <Stack gap={0.25}>
                <Typography variant="body2">{entry.topic}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {entry.label} · {entry.schemaName}
                </Typography>
              </Stack>
            </div>
          ))}
        </Stack>

        <Stack className={classes.card} gap={2}>
          <Section
            title="Missing topics"
            emptyText="No required topics are missing."
            items={summary.missing.map((entry) => (
              <Stack key={entry.key} gap={0.25}>
                <Typography variant="body2">{entry.topic}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {entry.label} · expected {entry.schemaName}
                </Typography>
              </Stack>
            ))}
          />
          <Section
            title="Schema mismatches"
            emptyText="No schema mismatches detected"
            items={summary.invalid.map((entry) => (
              <Stack key={entry.key} gap={0.25}>
                <Typography variant="body2">{entry.topic}</Typography>
                <Typography variant="caption" color="text.secondary">
                  expected {entry.expectedSchema} · actual {entry.actualSchema ?? "unknown"}
                </Typography>
              </Stack>
            ))}
          />
          <Section
            title="Empty topics"
            emptyText="No required topics are present with zero messages."
            items={summary.empty.map((entry) => (
              <Stack key={entry.key} gap={0.25}>
                <Typography variant="body2">{entry.topic}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {entry.label} · expected {entry.schemaName}
                </Typography>
              </Stack>
            ))}
          />
        </Stack>
      </Stack>
    </>
  );
}

MvpCoveragePanel.panelType = MVP_COVERAGE_PANEL_TYPE;
MvpCoveragePanel.defaultConfig = {};

export default Panel(MvpCoveragePanel);
