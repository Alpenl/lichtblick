// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { MvpCoverageResult } from "./contract";
import { MvpCoverageSharedState } from "./sharedState";

export function buildMvpCoverageSharedState(
  summary: Pick<MvpCoverageResult, "demoCues" | "criticalWarnings" | "layoutReadiness">,
): MvpCoverageSharedState {
  return {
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
  };
}
