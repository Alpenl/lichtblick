/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";

import { Time } from "@lichtblick/rostime";
import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import { useCurrentLayoutActions } from "@lichtblick/suite-base/context/CurrentLayoutContext";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";

import Scrubber from "./Scrubber";

jest.mock("@lichtblick/suite-base/context/TimelineInteractionStateContext", () => ({
  useClearHoverValue: () => jest.fn(),
  useSetHoverValue: () => jest.fn(),
}));

jest.mock("./EventsOverlay", () => ({
  __esModule: true,
  EventsOverlay: () => <div data-testid="events-overlay" />,
}));

jest.mock("./PlaybackBarHoverTicks", () => ({
  __esModule: true,
  default: () => <div data-testid="playback-hover-ticks" />,
}));

jest.mock("./ProgressPlot", () => ({
  __esModule: true,
  ProgressPlot: () => <div data-testid="progress-plot" />,
}));

jest.mock("./Slider", () => ({
  __esModule: true,
  default: () => <div data-testid="slider" />,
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

function checkpoint(key: string, label: string, time: Time) {
  return {
    key,
    label,
    time,
    focusLabel: `Focus ${label}`,
  };
}

describe("Scrubber", () => {
  it("renders the MVP recommended playback window within the active playback range", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              recommendedWindow: {
                start: { sec: 12, nsec: 0 },
                end: { sec: 16, nsec: 0 },
                duration: { sec: 4, nsec: 0 },
              },
              checkpoints: [],
            },
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
          }}
        >
          <Scrubber onSeek={jest.fn()} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-demo-window")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-demo-window")).toHaveStyle({
      left: "20%",
      width: "40%",
    });
  });

  it("clamps the MVP recommended playback window to the active playback range", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              recommendedWindow: {
                start: { sec: 8, nsec: 0 },
                end: { sec: 14, nsec: 0 },
                duration: { sec: 6, nsec: 0 },
              },
              checkpoints: [],
            },
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
          }}
        >
          <Scrubber onSeek={jest.fn()} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-demo-window")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-demo-window")).toHaveStyle({
      left: "0%",
      width: "40%",
    });
  });

  it("hides the MVP recommended playback window when it does not overlap the active range", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              recommendedWindow: {
                start: { sec: 21, nsec: 0 },
                end: { sec: 24, nsec: 0 },
                duration: { sec: 3, nsec: 0 },
              },
              checkpoints: [],
            },
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
          }}
        >
          <Scrubber onSeek={jest.fn()} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("slider")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("mvp-demo-window")).not.toBeInTheDocument();
  });

  it("renders MVP cue markers for demo checkpoints within the playback window", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              checkpoints: [
                checkpoint("start", "Segment start", { sec: 10, nsec: 0 }),
                checkpoint("midpoint", "Segment midpoint", { sec: 15, nsec: 0 }),
                checkpoint("end", "Segment end", { sec: 20, nsec: 0 }),
              ],
            },
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
          }}
        >
          <Scrubber onSeek={jest.fn()} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-demo-cue-start")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-demo-cue-start")).toHaveStyle({ left: "0%" });
    expect(screen.getByTestId("mvp-demo-cue-midpoint")).toHaveStyle({ left: "50%" });
    expect(screen.getByTestId("mvp-demo-cue-end")).toHaveStyle({ left: "100%" });
  });

  it("hides MVP cue markers that fall outside the active playback window", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              checkpoints: [
                checkpoint("before", "Before window", { sec: 9, nsec: 0 }),
                checkpoint("inside", "Inside window", { sec: 12, nsec: 0 }),
                checkpoint("after", "After window", { sec: 21, nsec: 0 }),
              ],
            },
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
          }}
        >
          <Scrubber onSeek={jest.fn()} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-demo-cue-inside")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("mvp-demo-cue-before")).not.toBeInTheDocument();
    expect(screen.getByTestId("mvp-demo-cue-inside")).toHaveStyle({ left: "20%" });
    expect(screen.queryByTestId("mvp-demo-cue-after")).not.toBeInTheDocument();
  });
});
