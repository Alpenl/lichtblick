/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import {
  LayoutState,
  useCurrentLayoutActions,
  useCurrentLayoutSelector,
} from "@lichtblick/suite-base/context/CurrentLayoutContext";
import { PlayerPresence, Topic, TopicStats } from "@lichtblick/suite-base/players/types";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";
import clipboard from "@lichtblick/suite-base/util/clipboard";

import { MVP_TOPIC_CONTRACT } from "../MvpCoverage/contract";
import MvpCoveragePanel from "../MvpCoverage/index";
import PlaybackPerformance, { UnconnectedPlaybackPerformance } from "./index";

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

jest.mock("@lichtblick/suite-base/util/clipboard", () => ({
  copy: jest.fn().mockResolvedValue(undefined),
}));

const FULL_MVP_TOPICS: Topic[] = MVP_TOPIC_CONTRACT.map(({ topic, schemaName }) => ({
  name: topic,
  schemaName,
}));

const FULL_MVP_TOPIC_STATS = new Map<string, TopicStats>(
  FULL_MVP_TOPICS.map((topic) => [
    topic.name,
    {
      numMessages: 3,
      firstMessageTime: { sec: 10, nsec: 0 },
      lastMessageTime: { sec: 20, nsec: 0 },
    },
  ]),
);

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

const selectSharedCueState = (state: LayoutState) => state.sharedPanelState?.MvpCoverage;

function SharedCueStateProbe(): React.JSX.Element {
  const sharedState = useCurrentLayoutSelector(selectSharedCueState);
  return <pre data-testid="mvp-shared-cue-state">{JSON.stringify(sharedState ?? null)}</pre>;
}

describe("PlaybackPerformance", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders player memory usage from progress info", async () => {
    render(
      <MockCurrentLayoutProvider>
        <MockMessagePipelineProvider
          progress={{
            memoryInfo: {
              "Preloaded messages": 4 * 1024 * 1024,
              "Buffered messages": 2 * 1024 * 1024,
            },
          }}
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
      expect(screen.getByText("Player memory footprint")).toBeInTheDocument();
    });

    expect(screen.getByText("Total player cache")).toBeInTheDocument();
    expect(screen.getByText("6.0 MiB current · 6.0 MiB peak")).toBeInTheDocument();
    expect(screen.getByText("Preloaded messages")).toBeInTheDocument();
    expect(screen.getByText("4.0 MiB current · 4.0 MiB peak")).toBeInTheDocument();
    expect(screen.getByText("Buffered messages")).toBeInTheDocument();
    expect(screen.getByText("2.0 MiB current · 2.0 MiB peak")).toBeInTheDocument();
  });

  it("retains peak player memory usage after current cache size drops", async () => {
    const { rerender } = render(
      <UnconnectedPlaybackPerformance
        timestamp={1000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 12, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: false,
          speed: 1,
          totalBytesReceived: 0,
          messages: [],
        }}
        memoryInfo={{
          "Preloaded messages": 4 * 1024 * 1024,
          "Buffered messages": 2 * 1024 * 1024,
        }}
      />,
    );

    expect(screen.getByText("6.0 MiB current · 6.0 MiB peak")).toBeInTheDocument();

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={2000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 15, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: false,
          speed: 1,
          totalBytesReceived: 0,
          messages: [],
        }}
        memoryInfo={{
          "Preloaded messages": 1 * 1024 * 1024,
          "Buffered messages": 3 * 1024 * 1024,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("4.0 MiB current · 6.0 MiB peak")).toBeInTheDocument();
    });

    expect(screen.getByText("1.0 MiB current · 4.0 MiB peak")).toBeInTheDocument();
    expect(screen.getByText("3.0 MiB current · 3.0 MiB peak")).toBeInTheDocument();
  });

  it("captures first active frame latency after loading starts", async () => {
    const { rerender } = render(
      <UnconnectedPlaybackPerformance
        timestamp={1000}
        presence={PlayerPresence.INITIALIZING}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={1500}
        presence={PlayerPresence.BUFFERING}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={2500}
        presence={PlayerPresence.PRESENT}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 10, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: false,
          speed: 1,
          totalBytesReceived: 0,
          messages: [],
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Load timing")).toBeInTheDocument();
    });

    const loadTimingSection = screen.getByText("Load timing").parentElement;
    expect(loadTimingSection).not.toBeNull();

    const loadTiming = within(loadTimingSection!);
    expect(loadTiming.getByText("First active frame")).toBeInTheDocument();
    expect(loadTiming.getByText("1.50 s after load start")).toBeInTheDocument();
  });

  it("summarizes runtime extrema across playback updates", async () => {
    const pausePlayback = jest.fn();
    const seekPlayback = jest.fn();
    const { rerender } = render(
      <UnconnectedPlaybackPerformance
        timestamp={1000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 10, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: true,
          speed: 1,
          lastSeekTime: 1,
          totalBytesReceived: 0,
          messages: [],
        }}
        pausePlayback={pausePlayback}
        seekPlayback={seekPlayback}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={2000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 11, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: true,
          speed: 1,
          lastSeekTime: 1,
          totalBytesReceived: 1_000_000,
          messages: [],
        }}
        pausePlayback={pausePlayback}
        seekPlayback={seekPlayback}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={4000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 12, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: true,
          speed: 1,
          lastSeekTime: 1,
          totalBytesReceived: 1_250_000,
          messages: [],
        }}
        pausePlayback={pausePlayback}
        seekPlayback={seekPlayback}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Runtime extrema")).toBeInTheDocument();
    });

    const runtimeExtremaSection = screen.getByText("Runtime extrema").parentElement;
    expect(runtimeExtremaSection).not.toBeNull();

    const runtimeExtrema = within(runtimeExtremaSection!);
    expect(runtimeExtrema.getByText("Slowest realtime")).toBeInTheDocument();
    expect(runtimeExtrema.getByText("0.50× realtime at 12.000000000")).toBeInTheDocument();
    expect(runtimeExtrema.getByText("Lowest fps")).toBeInTheDocument();
    expect(runtimeExtrema.getByText("0.5 fps at 12.000000000")).toBeInTheDocument();
    expect(runtimeExtrema.getByText("Largest bag frame")).toBeInTheDocument();
    expect(runtimeExtrema.getByText("1000 ms at 11.000000000")).toBeInTheDocument();
    expect(runtimeExtrema.getByText("Highest throughput")).toBeInTheDocument();
    expect(runtimeExtrema.getByText("8.0 Mbps at 11.000000000")).toBeInTheDocument();

    await userEvent.setup().click(runtimeExtrema.getByRole("button", { name: "Jump to slowest realtime" }));

    expect(pausePlayback).toHaveBeenCalledTimes(1);
    expect(seekPlayback).toHaveBeenCalledWith({ sec: 12, nsec: 0 });
  });

  it("clears runtime extrema after seeking to a different playback segment", async () => {
    const { rerender } = render(
      <UnconnectedPlaybackPerformance
        timestamp={1000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 10, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: true,
          speed: 1,
          lastSeekTime: 1,
          totalBytesReceived: 0,
          messages: [],
        }}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={2000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 11, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: true,
          speed: 1,
          lastSeekTime: 1,
          totalBytesReceived: 1_000_000,
          messages: [],
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Runtime extrema")).toBeInTheDocument();
    });
    expect(screen.getByText("8.0 Mbps at 11.000000000")).toBeInTheDocument();

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={3000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 15, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: true,
          speed: 1,
          lastSeekTime: 2,
          totalBytesReceived: 1_250_000,
          messages: [],
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.queryByText("Runtime extrema")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("8.0 Mbps at 11.000000000")).not.toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={4000}
        activeData={{
          startTime: { sec: 10, nsec: 0 },
          currentTime: { sec: 16, nsec: 0 },
          endTime: { sec: 20, nsec: 0 },
          isPlaying: true,
          speed: 1,
          lastSeekTime: 2,
          totalBytesReceived: 1_500_000,
          messages: [],
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Runtime extrema")).toBeInTheDocument();
    });
    expect(screen.getByText("1.00× realtime at 16.000000000")).toBeInTheDocument();
    expect(screen.getByText("2.0 Mbps at 16.000000000")).toBeInTheDocument();
  });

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

  it("keeps MVP cue state when switching from coverage to playback baseline views", async () => {
    const playbackProps = {
      topics: FULL_MVP_TOPICS,
      topicStats: FULL_MVP_TOPIC_STATS,
      progress: {
        memoryInfo: {
          "Preloaded messages": 4 * 1024 * 1024,
        },
      },
      activeData: {
        startTime: { sec: 10, nsec: 0 },
        currentTime: { sec: 12, nsec: 0 },
        endTime: { sec: 20, nsec: 0 },
        isPlaying: false,
        speed: 1,
        totalBytesReceived: 0,
        messages: [],
      },
    } satisfies React.ComponentProps<typeof MockMessagePipelineProvider>;

    const { rerender } = render(
      <MockCurrentLayoutProvider>
        <MockMessagePipelineProvider {...playbackProps}>
          <MvpCoveragePanel />
        </MockMessagePipelineProvider>
        <SharedCueStateProbe />
      </MockCurrentLayoutProvider>,
    );

    expect(await screen.findByText("15 / 15 required topics present")).toBeInTheDocument();
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent('"recommendedWindow"');

    rerender(
      <MockCurrentLayoutProvider>
        <MockMessagePipelineProvider {...playbackProps}>
          <PlaybackPerformance />
        </MockMessagePipelineProvider>
        <SharedCueStateProbe />
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Player memory footprint")).toBeInTheDocument();
    });

    expect(screen.getByText("MVP performance baseline")).toBeInTheDocument();
    expect(
      screen.getByText("Observe recommended segment 10.000000000 -> 20.000000000 (0:00:10.000)"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent('"recommendedWindow"');
  });

  it("self-seeds MVP cue state when playback performance is the first baseline tab to mount", async () => {
    render(
      <MockCurrentLayoutProvider>
        <MockMessagePipelineProvider
          topics={FULL_MVP_TOPICS}
          topicStats={FULL_MVP_TOPIC_STATS}
          progress={{
            memoryInfo: {
              "Preloaded messages": 4 * 1024 * 1024,
            },
          }}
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
        <SharedCueStateProbe />
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Player memory footprint")).toBeInTheDocument();
    });

    expect(screen.getByText("MVP performance baseline")).toBeInTheDocument();
    expect(
      screen.getByText("Observe recommended segment 10.000000000 -> 20.000000000 (0:00:10.000)"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to segment start" })).toBeInTheDocument();
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent('"recommendedWindow"');
  });

  it("clears stale MVP cue state and stays quiet before data loads", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "ready",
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
              ],
            },
          }}
        />
        <MockMessagePipelineProvider noActiveData>
          <PlaybackPerformance />
        </MockMessagePipelineProvider>
        <SharedCueStateProbe />
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("{}");
    });
    expect(screen.queryByText("MVP performance baseline")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jump to segment start" })).not.toBeInTheDocument();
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
            blockedVisionSurfaces: [
              {
                label: "Vision / Fixed Camera",
                missingTopics: [],
                invalidTopics: [],
                emptyTopics: ["/mvp/camera/fixed/camera_info"],
              },
            ],
            blockedInspectionSurfaces: [
              {
                label: "Inspection / SMPL-X Mesh",
                missingTopics: ["/human/smplx/mesh"],
                invalidTopics: [],
                emptyTopics: [],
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
    expect(screen.getByText("Vision surface readiness")).toBeInTheDocument();
    expect(screen.getByText("Vision / Fixed Camera")).toBeInTheDocument();
    expect(
      screen.getByText("empty /mvp/camera/fixed/camera_info"),
    ).toBeInTheDocument();
    expect(screen.getByText("Inspection surface readiness")).toBeInTheDocument();
    expect(screen.getByText("Inspection / SMPL-X Mesh")).toBeInTheDocument();
    expect(screen.getByText("missing /human/smplx/mesh")).toBeInTheDocument();
  });

  it("copies a performance snapshot with cue, timing, memory, and extrema summaries", async () => {
    const user = userEvent.setup();
    const snapshotCoverageState = {
      demoCues: {
        ready: true,
        reason: "ready",
        recommendedWindow: {
          start: { sec: 10, nsec: 0 },
          end: { sec: 20, nsec: 0 },
          duration: { sec: 10, nsec: 0 },
        },
        checkpoints: [
          {
            key: "start" as const,
            label: "Segment start",
            time: { sec: 10, nsec: 0 },
            focusLabel: "Human/object/robot sync",
          },
          {
            key: "midpoint" as const,
            label: "Segment midpoint",
            time: { sec: 15, nsec: 0 },
            focusLabel: "Retarget stability",
          },
        ],
      },
      criticalWarnings: [
        {
          label: "Fixed camera calibration",
          reason: "empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces.",
          topics: ["/mvp/camera/fixed/camera_info"],
        },
      ],
      blockedSurfaces: [
        {
          label: "Comparison / Human",
          missingTopics: ["/human/smplx/mesh"],
          invalidTopics: [],
          emptyTopics: ["/tf"],
        },
      ],
      blockedVisionSurfaces: [
        {
          label: "Vision / Fixed Camera",
          missingTopics: [],
          invalidTopics: [],
          emptyTopics: ["/mvp/camera/fixed/camera_info"],
        },
      ],
      blockedInspectionSurfaces: [
        {
          label: "Inspection / SMPL-X Mesh",
          missingTopics: ["/human/smplx/mesh"],
          invalidTopics: [],
          emptyTopics: [],
        },
      ],
    };
    const initialMemoryInfo = {
      "Preloaded messages": 4 * 1024 * 1024,
      "Buffered messages": 2 * 1024 * 1024,
    };
    const reducedMemoryInfo = {
      "Preloaded messages": 1 * 1024 * 1024,
      "Buffered messages": 3 * 1024 * 1024,
    };
    const activeDataAt = (currentTimeSec: number, totalBytesReceived: number) => ({
      startTime: { sec: 10, nsec: 0 },
      currentTime: { sec: currentTimeSec, nsec: 0 },
      endTime: { sec: 20, nsec: 0 },
      isPlaying: true,
      speed: 1,
      lastSeekTime: 1,
      totalBytesReceived,
      messages: [],
    });

    const { rerender } = render(
      <UnconnectedPlaybackPerformance
        timestamp={1000}
        presence={PlayerPresence.INITIALIZING}
        memoryInfo={initialMemoryInfo}
        mvpCoverageState={snapshotCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={2500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(10, 0)}
        memoryInfo={initialMemoryInfo}
        mvpCoverageState={snapshotCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={3500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(11, 1_000_000)}
        memoryInfo={reducedMemoryInfo}
        mvpCoverageState={snapshotCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={5500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(12, 1_250_000)}
        memoryInfo={reducedMemoryInfo}
        mvpCoverageState={snapshotCoverageState}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Copy performance snapshot" }));

    expect(clipboard.copy).toHaveBeenCalledTimes(1);
    const snapshot = (clipboard.copy as jest.Mock).mock.calls[0]?.[0] as string;
    expect(snapshot).toContain("Playback performance snapshot");
    expect(snapshot).toContain("Playback time: 12.000000000");
    expect(snapshot).toContain("Recommended segment");
    expect(snapshot).toContain("- 10.000000000 -> 20.000000000 (0:00:10.000)");
    expect(snapshot).toContain("- Segment midpoint: Retarget stability at 15.000000000");
    expect(snapshot).toContain(
      "- Fixed camera calibration: empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces.",
    );
    expect(snapshot).toContain("- Comparison / Human: missing /human/smplx/mesh · empty /tf");
    expect(snapshot).toContain("Vision surface readiness");
    expect(snapshot).toContain("- Vision / Fixed Camera: empty /mvp/camera/fixed/camera_info");
    expect(snapshot).toContain("Inspection surface readiness");
    expect(snapshot).toContain("- Inspection / SMPL-X Mesh: missing /human/smplx/mesh");
    expect(snapshot).toContain("- First active frame: 1.50 s after load start");
    expect(snapshot).toContain("- Total player cache: 4.0 MiB current · 6.0 MiB peak");
    expect(snapshot).toContain("- Buffered messages: 3.0 MiB current · 3.0 MiB peak");
    expect(snapshot).toContain("- Slowest realtime: 0.50× realtime at 12.000000000");
    expect(snapshot).toContain("- Highest throughput: 8.0 Mbps at 11.000000000");
  });

  it("treats blocked vision surfaces as freeze blockers in the copied summary", async () => {
    const user = userEvent.setup();
    const freezeCoverageState = {
      demoCues: {
        ready: true,
        reason: "ready",
        recommendedWindow: {
          start: { sec: 10, nsec: 0 },
          end: { sec: 20, nsec: 0 },
          duration: { sec: 10, nsec: 0 },
        },
        checkpoints: [
          {
            key: "start" as const,
            label: "Segment start",
            time: { sec: 10, nsec: 0 },
            focusLabel: "Human/object/robot sync",
          },
          {
            key: "midpoint" as const,
            label: "Segment midpoint",
            time: { sec: 15, nsec: 0 },
            focusLabel: "Retarget stability",
          },
        ],
      },
      criticalWarnings: [],
      blockedSurfaces: [],
      blockedVisionSurfaces: [
        {
          label: "Vision / Fixed Camera",
          missingTopics: [],
          invalidTopics: [],
          emptyTopics: ["/mvp/camera/fixed/camera_info"],
        },
      ],
    };
    const initialMemoryInfo = {
      "Preloaded messages": 4 * 1024 * 1024,
      "Buffered messages": 2 * 1024 * 1024,
    };
    const reducedMemoryInfo = {
      "Preloaded messages": 1 * 1024 * 1024,
      "Buffered messages": 3 * 1024 * 1024,
    };
    const activeDataAt = (currentTimeSec: number, totalBytesReceived: number) => ({
      startTime: { sec: 10, nsec: 0 },
      currentTime: { sec: currentTimeSec, nsec: 0 },
      endTime: { sec: 20, nsec: 0 },
      isPlaying: true,
      speed: 1,
      lastSeekTime: 1,
      totalBytesReceived,
      messages: [],
    });

    const { rerender } = render(
      <UnconnectedPlaybackPerformance
        timestamp={1000}
        presence={PlayerPresence.INITIALIZING}
        memoryInfo={initialMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={2500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(10, 0)}
        memoryInfo={initialMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={3500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(11, 1_000_000)}
        memoryInfo={reducedMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={5500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(12, 1_250_000)}
        memoryInfo={reducedMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Copy demo freeze summary" }));

    expect(clipboard.copy).toHaveBeenCalledTimes(1);
    const summary = (clipboard.copy as jest.Mock).mock.calls[0]?.[0] as string;
    expect(summary).toContain("MVP demo freeze summary");
    expect(summary).toContain("Playback time: 12.000000000");
    expect(summary).toContain("Freeze readiness: Needs follow-up");
    expect(summary).toContain(
      "Recommended segment: 10.000000000 -> 20.000000000 (0:00:10.000)",
    );
    expect(summary).toContain("- Segment midpoint: Retarget stability at 15.000000000");
    expect(summary).toContain("Open freeze blockers");
    expect(summary).toContain(
      "- Blocked vision surface: Vision / Fixed Camera: empty /mvp/camera/fixed/camera_info",
    );
    expect(summary).toContain("Performance baseline");
    expect(summary).toContain("- First active frame: 1.50 s after load start");
    expect(summary).toContain("- Total player cache: 4.0 MiB current · 6.0 MiB peak");
    expect(summary).toContain("- Slowest realtime: 0.50× realtime at 12.000000000");
    expect(summary).toContain("- Highest throughput: 8.0 Mbps at 11.000000000");
  });

  it("treats blocked inspection surfaces as freeze blockers in the copied summary", async () => {
    const user = userEvent.setup();
    const freezeCoverageState = {
      demoCues: {
        ready: true,
        reason: "ready",
        recommendedWindow: {
          start: { sec: 10, nsec: 0 },
          end: { sec: 20, nsec: 0 },
          duration: { sec: 10, nsec: 0 },
        },
        checkpoints: [
          {
            key: "start" as const,
            label: "Segment start",
            time: { sec: 10, nsec: 0 },
            focusLabel: "Human/object/robot sync",
          },
        ],
      },
      criticalWarnings: [],
      blockedSurfaces: [],
      blockedVisionSurfaces: [],
      blockedInspectionSurfaces: [
        {
          label: "Inspection / SMPL-X Mesh",
          missingTopics: ["/human/smplx/mesh"],
          invalidTopics: [],
          emptyTopics: [],
        },
      ],
    };
    const initialMemoryInfo = {
      "Preloaded messages": 4 * 1024 * 1024,
      "Buffered messages": 2 * 1024 * 1024,
    };
    const reducedMemoryInfo = {
      "Preloaded messages": 1 * 1024 * 1024,
      "Buffered messages": 3 * 1024 * 1024,
    };
    const activeDataAt = (currentTimeSec: number, totalBytesReceived: number) => ({
      startTime: { sec: 10, nsec: 0 },
      currentTime: { sec: currentTimeSec, nsec: 0 },
      endTime: { sec: 20, nsec: 0 },
      isPlaying: true,
      speed: 1,
      lastSeekTime: 1,
      totalBytesReceived,
      messages: [],
    });

    const { rerender } = render(
      <UnconnectedPlaybackPerformance
        timestamp={1000}
        presence={PlayerPresence.INITIALIZING}
        memoryInfo={initialMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={2500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(10, 0)}
        memoryInfo={initialMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={3500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(11, 1_000_000)}
        memoryInfo={reducedMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    rerender(
      <UnconnectedPlaybackPerformance
        timestamp={5500}
        presence={PlayerPresence.PRESENT}
        activeData={activeDataAt(12, 1_250_000)}
        memoryInfo={reducedMemoryInfo}
        mvpCoverageState={freezeCoverageState}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Copy demo freeze summary" }));

    expect(clipboard.copy).toHaveBeenCalledTimes(1);
    const summary = (clipboard.copy as jest.Mock).mock.calls[0]?.[0] as string;
    expect(summary).toContain("Freeze readiness: Needs follow-up");
    expect(summary).toContain("Open freeze blockers");
    expect(summary).toContain(
      "- Blocked inspection surface: Inspection / SMPL-X Mesh: missing /human/smplx/mesh",
    );
  });
});
