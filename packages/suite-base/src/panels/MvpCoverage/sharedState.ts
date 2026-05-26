// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { Time } from "@lichtblick/rostime";

export const MVP_COVERAGE_PANEL_TYPE = "MvpCoverage";

export type MvpCoverageCheckpoint = {
  key: string;
  label: string;
  time: Time;
  focusLabel: string;
};

export type MvpCoverageCriticalWarning = {
  label: string;
  reason: string;
  topics: readonly string[];
};

export type MvpCoverageBlockedSurface = {
  label: string;
  missingTopics: readonly string[];
  invalidTopics: readonly string[];
  emptyTopics: readonly string[];
};

export type MvpCoverageSharedState = {
  demoCues?: {
    ready: boolean;
    reason: string;
    recommendedWindow?: {
      start: Time;
      end: Time;
      duration: Time;
    };
    checkpoints: readonly MvpCoverageCheckpoint[];
  };
  criticalWarnings?: readonly MvpCoverageCriticalWarning[];
  blockedSurfaces?: readonly MvpCoverageBlockedSurface[];
  blockedVisionSurfaces?: readonly MvpCoverageBlockedSurface[];
  blockedInspectionSurfaces?: readonly MvpCoverageBlockedSurface[];
};

export const EMPTY_MVP_COVERAGE_SHARED_STATE: MvpCoverageSharedState = {};

export function getAllBlockedSurfaces(
  state: MvpCoverageSharedState | undefined,
): readonly MvpCoverageBlockedSurface[] {
  return [
    ...(state?.blockedSurfaces ?? []),
    ...(state?.blockedVisionSurfaces ?? []),
    ...(state?.blockedInspectionSurfaces ?? []),
  ];
}
