/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";

import { Time } from "@lichtblick/rostime";
import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import { useCurrentLayoutActions } from "@lichtblick/suite-base/context/CurrentLayoutContext";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";
import BroadcastManager from "@lichtblick/suite-base/util/broadcast/BroadcastManager";
import MockBroadcastChannel from "@lichtblick/suite-base/util/broadcast/MockBroadcastChannel";

import Scrubber from "./Scrubber";

(global as any).BroadcastChannel = MockBroadcastChannel;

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
  afterEach(() => {
    BroadcastManager.getInstance().close();
    BroadcastManager.setShouldSync({ shouldSync: false });
  });

  it("renders a fallback MVP cue overlay when cue guidance is unavailable", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: false,
              reason: "Demo cue sheet will unlock after the milestone 1 overlap window is proven",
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
      expect(screen.getByTestId("mvp-demo-window-unavailable")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-demo-window-unavailable")).toHaveStyle({
      left: "0%",
      width: "100%",
    });
    expect(screen.getByTestId("mvp-demo-window-unavailable")).toHaveAttribute(
      "title",
      "Demo cue sheet will unlock after the milestone 1 overlap window is proven",
    );
  });

  it("renders a critical sync risk overlay on the scrubber when shared warnings are present", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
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
      expect(screen.getByTestId("mvp-sync-risk-overlay")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-sync-risk-overlay")).toHaveStyle({
      left: "0%",
      width: "100%",
    });
    expect(screen.getByTestId("mvp-sync-risk-overlay")).toHaveAttribute(
      "title",
      "Fixed camera calibration: empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces. | Unified TF tree: empty /tf breaks the shared human/object/robot alignment.",
    );
  });

  it("prioritizes the critical sync risk overlay over the generic cue-unavailable overlay", async () => {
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
                label: "Unified TF tree",
                reason: "empty /tf breaks the shared human/object/robot alignment.",
                topics: ["/tf"],
              },
            ],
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
      expect(screen.getByTestId("mvp-sync-risk-overlay")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("mvp-demo-window-unavailable")).not.toBeInTheDocument();
  });

  it("renders a blocked vision overlay on the scrubber when MVP vision surfaces are unavailable", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Milestone 1 overlap window proven",
              recommendedWindow: {
                start: { sec: 12, nsec: 0 },
                end: { sec: 16, nsec: 0 },
                duration: { sec: 4, nsec: 0 },
              },
              checkpoints: [],
            },
            blockedVisionSurfaces: [
              {
                label: "Vision / Depth",
                missingTopics: [],
                invalidTopics: ["/mvp/camera/fixed/depth/image"],
                emptyTopics: ["/mvp/camera/fixed/camera_info"],
              },
            ],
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
      expect(screen.getByTestId("mvp-vision-blocked-overlay")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-vision-blocked-overlay")).toHaveStyle({
      left: "0%",
      width: "100%",
    });
    expect(screen.getByTestId("mvp-vision-blocked-overlay")).toHaveAttribute(
      "title",
      "Vision / Depth: invalid /mvp/camera/fixed/depth/image · empty /mvp/camera/fixed/camera_info",
    );
    expect(screen.queryByTestId("mvp-demo-window")).not.toBeInTheDocument();
  });

  it("prioritizes the critical sync risk overlay over blocked vision overlays", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            criticalWarnings: [
              {
                label: "Fixed camera calibration",
                reason:
                  "empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces.",
                topics: ["/mvp/camera/fixed/camera_info"],
              },
            ],
            blockedVisionSurfaces: [
              {
                label: "Vision / Depth",
                missingTopics: [],
                invalidTopics: [],
                emptyTopics: ["/mvp/camera/fixed/camera_info"],
              },
            ],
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
      expect(screen.getByTestId("mvp-sync-risk-overlay")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("mvp-vision-blocked-overlay")).not.toBeInTheDocument();
  });

  it("renders a blocked comparison overlay on the scrubber when MVP comparison surfaces are unavailable", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Milestone 1 overlap window proven",
              recommendedWindow: {
                start: { sec: 12, nsec: 0 },
                end: { sec: 16, nsec: 0 },
                duration: { sec: 4, nsec: 0 },
              },
              checkpoints: [],
            },
            blockedSurfaces: [
              {
                label: "Comparison / Human",
                missingTopics: ["/human/smplx/mesh", "/human/smplx/keypoints"],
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
          }}
        >
          <Scrubber onSeek={jest.fn()} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-comparison-blocked-overlay")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-comparison-blocked-overlay")).toHaveStyle({
      left: "0%",
      width: "100%",
    });
    expect(screen.getByTestId("mvp-comparison-blocked-overlay")).toHaveAttribute(
      "title",
      "Comparison / Human: missing /human/smplx/mesh, /human/smplx/keypoints · empty /tf",
    );
    expect(screen.queryByTestId("mvp-demo-window")).not.toBeInTheDocument();
  });

  it("prioritizes blocked vision overlays over blocked comparison overlays", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            blockedVisionSurfaces: [
              {
                label: "Vision / Depth",
                missingTopics: [],
                invalidTopics: [],
                emptyTopics: ["/mvp/camera/fixed/camera_info"],
              },
            ],
            blockedSurfaces: [
              {
                label: "Comparison / Human",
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
          }}
        >
          <Scrubber onSeek={jest.fn()} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-vision-blocked-overlay")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("mvp-comparison-blocked-overlay")).not.toBeInTheDocument();
  });

  it("renders a blocked inspection overlay on the scrubber when MVP inspection surfaces are unavailable", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Milestone 1 overlap window proven",
              recommendedWindow: {
                start: { sec: 12, nsec: 0 },
                end: { sec: 16, nsec: 0 },
                duration: { sec: 4, nsec: 0 },
              },
              checkpoints: [],
            },
            blockedInspectionSurfaces: [
              {
                label: "Inspection / SMPL-X Parameters",
                missingTopics: [],
                invalidTopics: [],
                emptyTopics: ["/human/smplx/parameters"],
              },
            ],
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
      expect(screen.getByTestId("mvp-inspection-blocked-overlay")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-inspection-blocked-overlay")).toHaveStyle({
      left: "0%",
      width: "100%",
    });
    expect(screen.getByTestId("mvp-inspection-blocked-overlay")).toHaveAttribute(
      "title",
      "Inspection / SMPL-X Parameters: empty /human/smplx/parameters",
    );
    expect(screen.queryByTestId("mvp-demo-window")).not.toBeInTheDocument();
  });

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

  it("lets users jump directly to a cue marker from the playback scrubber", async () => {
    const onSeek = jest.fn();
    const broadcastSpy = jest.spyOn(BroadcastManager.getInstance(), "postMessage");

    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              checkpoints: [
                checkpoint("start", "Segment start", { sec: 10, nsec: 0 }),
                checkpoint("midpoint", "Segment midpoint", { sec: 15, nsec: 0 }),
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
          <Scrubber onSeek={onSeek} />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-demo-cue-midpoint")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("mvp-demo-cue-midpoint"));

    expect(onSeek).toHaveBeenCalledWith({ sec: 15, nsec: 0 });
    expect(broadcastSpy).toHaveBeenCalledWith({
      type: "seek",
      time: { sec: 15, nsec: 0 },
    });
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
