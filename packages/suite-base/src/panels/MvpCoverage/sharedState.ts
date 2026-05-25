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

export type MvpCoverageSharedState = {
  demoCues?: {
    recommendedWindow?: {
      start: Time;
      end: Time;
      duration: Time;
    };
    checkpoints: readonly MvpCoverageCheckpoint[];
  };
};
