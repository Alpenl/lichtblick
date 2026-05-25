/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import { useCurrentLayoutActions } from "@lichtblick/suite-base/context/CurrentLayoutContext";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";

import PlaybackPerformance from "./index";

jest.mock("@lichtblick/suite-base/components/Panel", () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
}));

jest.mock("@lichtblick/suite-base/components/PanelToolbar", () => ({
  __esModule: true,
  default: () => <div data-testid="panel-toolbar" />,
}));

jest.mock("@lichtblick/suite-base/components/Sparkline", () => ({
  __esModule: true,
  Sparkline: () => <div data-testid="sparkline" />,
}));

function SeedMvpCueState({
  sharedState,
}: {
  sharedState: Record<string, unknown>;
}): React.JSX.Element {
  const { updateSharedPanelState } = useCurrentLayoutActions();

  useEffect(() => {
    updateSharedPanelState("MvpCoverage", sharedState);
  }, [sharedState, updateSharedPanelState]);

  return <></>;
}

describe("PlaybackPerformance", () => {
  it("renders the shared MVP demo window and cue checkpoints from MvpCoverage state", async () => {
    const pausePlayback = jest.fn();
    const seekPlayback = jest.fn();
    const user = userEvent.setup();

    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              recommendedWindow: {
                start: { sec: 10, nsec: 0 },
                end: { sec: 20, nsec: 0 },
                duration: { sec: 10, nsec: 0 },
              },
              checkpoints: [
                {
                  key: "start",
                  label: "Segment start",
                  time: { sec: 10, nsec: 0 },
                  focusLabel: "Human/object/robot sync",
                },
                {
                  key: "midpoint",
                  label: "Segment midpoint",
                  time: { sec: 15, nsec: 0 },
                  focusLabel: "Retarget stability",
                },
              ],
            },
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
            speed: 1,
            totalBytesReceived: 0,
            messages: [],
          }}
          pausePlayback={pausePlayback}
          seekPlayback={seekPlayback}
        >
          <PlaybackPerformance />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("MVP performance baseline")).toBeInTheDocument();
    });

    expect(
      screen.getByText("Observe recommended segment 10.000000000 -> 20.000000000 (0:00:10.000)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Segment start")).toBeInTheDocument();
    expect(screen.getByText("Human/object/robot sync at 10.000000000")).toBeInTheDocument();
    expect(screen.getByText("Segment midpoint")).toBeInTheDocument();
    expect(screen.getByText("Retarget stability at 15.000000000")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Jump to segment start" }));

    expect(pausePlayback).toHaveBeenCalledTimes(1);
    expect(seekPlayback).toHaveBeenCalledWith({ sec: 10, nsec: 0 });
  });

  it("explains why MVP cue guidance is unavailable and surfaces critical sync risks", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: false,
              reason: "Demo cue sheet will unlock after the milestone 1 overlap window is proven",
              checkpoints: [],
            },
            criticalWarnings: [
              {
                label: "Fixed camera calibration",
                reason:
                  "empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces.",
                topics: ["/mvp/camera/fixed/camera_info"],
              },
              {
                label: "Unified TF tree",
                reason: "empty /tf breaks the shared human/object/robot alignment.",
                topics: ["/tf"],
              },
            ],
            blockedSurfaces: [
              {
                label: "Comparison / Human",
                missingTopics: ["/human/smplx/mesh", "/human/smplx/keypoints"],
                invalidTopics: [],
                emptyTopics: ["/tf"],
              },
              {
                label: "Comparison / Robot",
                missingTopics: [],
                invalidTopics: [],
                emptyTopics: ["/tf"],
              },
            ],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
            speed: 1,
            totalBytesReceived: 0,
            messages: [],
          }}
        >
          <PlaybackPerformance />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("MVP performance baseline")).toBeInTheDocument();
    });

    expect(screen.getByText("Cue guidance unavailable for this sample")).toBeInTheDocument();
    expect(
      screen.getByText("Demo cue sheet will unlock after the milestone 1 overlap window is proven"),
    ).toBeInTheDocument();
    expect(screen.getByText("Critical sync risks")).toBeInTheDocument();
    expect(screen.getByText("Fixed camera calibration")).toBeInTheDocument();
    expect(
      screen.getByText("empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces."),
    ).toBeInTheDocument();
    expect(screen.getByText("Unified TF tree")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Jump to segment/i }),
    ).not.toBeInTheDocument();

    expect(screen.getByText("Comparison surface readiness")).toBeInTheDocument();
    expect(screen.getByText("Comparison / Human")).toBeInTheDocument();
    expect(
      screen.getByText("missing /human/smplx/mesh, /human/smplx/keypoints · empty /tf"),
    ).toBeInTheDocument();
    expect(screen.getByText("Comparison / Robot")).toBeInTheDocument();
    expect(screen.getByText("empty /tf")).toBeInTheDocument();
  });
});
