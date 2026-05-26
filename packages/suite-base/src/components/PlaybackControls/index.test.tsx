/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import { useCurrentLayoutActions } from "@lichtblick/suite-base/context/CurrentLayoutContext";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";
import BroadcastManager from "@lichtblick/suite-base/util/broadcast/BroadcastManager";
import MockBroadcastChannel from "@lichtblick/suite-base/util/broadcast/MockBroadcastChannel";

import PlaybackControls from "./index";

(global as any).BroadcastChannel = MockBroadcastChannel;

jest.mock("@lichtblick/suite-base/context/BaseUserContext", () => ({
  useCurrentUser: () => ({ currentUserType: "unauthenticated" }),
}));

jest.mock("@lichtblick/suite-base/context/EventsContext", () => ({
  useEvents: (selector: (store: { eventsSupported: boolean }) => unknown) =>
    selector({ eventsSupported: false }),
}));

jest.mock("@lichtblick/suite-base/context/Workspace/WorkspaceContext", () => ({
  useWorkspaceStore: (selector: (store: { playbackControls: { repeat: boolean } }) => unknown) =>
    selector({ playbackControls: { repeat: false } }),
}));

jest.mock("@lichtblick/suite-base/context/Workspace/useWorkspaceActions", () => ({
  useWorkspaceActions: () => ({
    playbackControlActions: {
      setRepeat: jest.fn(),
    },
  }),
}));

jest.mock("@lichtblick/suite-base/components/CreateEventDialog", () => ({
  __esModule: true,
  CreateEventDialog: () => <div data-testid="create-event-dialog" />,
}));

jest.mock("@lichtblick/suite-base/components/DataSourceInfoView", () => ({
  __esModule: true,
  DataSourceInfoView: () => <div data-testid="data-source-info-view" />,
}));

jest.mock("@lichtblick/suite-base/components/KeyListener", () => ({
  __esModule: true,
  default: () => <></>,
}));

jest.mock("@lichtblick/suite-base/components/PlaybackControls/PlaybackTimeDisplay", () => ({
  __esModule: true,
  default: () => <div data-testid="playback-time-display" />,
}));

jest.mock("@lichtblick/suite-base/components/PlaybackControls/RepeatAdapter", () => ({
  __esModule: true,
  RepeatAdapter: () => <></>,
}));

jest.mock("@lichtblick/suite-base/components/PlaybackControls/useDirectionalSeek", () => ({
  useDirectionalSeek: () => ({
    seekForwardAction: jest.fn(),
    seekBackwardAction: jest.fn(),
  }),
}));

jest.mock("@lichtblick/suite-base/components/PlaybackSpeedControls", () => ({
  __esModule: true,
  default: () => <div data-testid="playback-speed-controls" />,
}));

jest.mock("@lichtblick/suite-base/components/PlaybackControls/Scrubber", () => ({
  __esModule: true,
  default: () => <div data-testid="scrubber" />,
}));

jest.mock(
  "@lichtblick/suite-base/components/PlaybackControls/SwitchSyncInstances/SyncInstanceToggle",
  () => ({
    __esModule: true,
    default: () => <div data-testid="sync-instance-toggle" />,
  }),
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

describe("PlaybackControls", () => {
  afterEach(() => {
    BroadcastManager.getInstance().close();
    BroadcastManager.setShouldSync({ shouldSync: false });
  });

  const getTimeInfo = () => ({
    startTime: { sec: 10, nsec: 0 },
    currentTime: { sec: 12, nsec: 0 },
    endTime: { sec: 20, nsec: 0 },
  });

  it("renders runtime MVP status badges when cue guidance or default surfaces are blocked", async () => {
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
                label: "Vision / Depth",
                missingTopics: [],
                invalidTopics: ["/mvp/camera/fixed/depth/image"],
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
              {
                label: "Inspection / Unified TF Tree",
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
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={jest.fn()}
            getTimeInfo={getTimeInfo}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mvp-playback-status")).toBeInTheDocument();
    });

    expect(screen.getByTestId("mvp-playback-status-cues")).toHaveTextContent(
      "Cue guidance unavailable",
    );
    expect(screen.getByTestId("mvp-playback-status-cues")).toHaveAttribute(
      "title",
      "Demo cue sheet will unlock after the milestone 1 overlap window is proven",
    );
    expect(screen.getByTestId("mvp-playback-status-risks")).toHaveTextContent(
      "2 sync risks",
    );
    expect(screen.getByTestId("mvp-playback-status-risks")).toHaveAttribute(
      "title",
      "Fixed camera calibration: empty /mvp/camera/fixed/camera_info blocks fixed camera and depth surfaces. | Unified TF tree: empty /tf breaks the shared human/object/robot alignment.",
    );
    expect(screen.getByTestId("mvp-playback-status-comparison")).toHaveTextContent(
      "2 comparison surfaces blocked",
    );
    expect(screen.getByTestId("mvp-playback-status-comparison")).toHaveAttribute(
      "title",
      "Comparison / Human: missing /human/smplx/mesh, /human/smplx/keypoints · empty /tf | Comparison / Robot: empty /tf",
    );
    expect(screen.getByTestId("mvp-playback-status-vision")).toHaveTextContent(
      "1 vision surface blocked",
    );
    expect(screen.getByTestId("mvp-playback-status-vision")).toHaveAttribute(
      "title",
      "Vision / Depth: invalid /mvp/camera/fixed/depth/image · empty /mvp/camera/fixed/camera_info",
    );
    expect(screen.getByTestId("mvp-playback-status-inspection")).toHaveTextContent(
      "2 inspection surfaces blocked",
    );
    expect(screen.getByTestId("mvp-playback-status-inspection")).toHaveAttribute(
      "title",
      "Inspection / SMPL-X Mesh: missing /human/smplx/mesh | Inspection / Unified TF Tree: empty /tf",
    );
  });

  it("stays quiet when MVP cue guidance and default surfaces are healthy", async () => {
    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Cue sheet is ready",
              recommendedWindow: {
                start: { sec: 10, nsec: 0 },
                end: { sec: 20, nsec: 0 },
                duration: { sec: 10, nsec: 0 },
              },
              checkpoints: [],
            },
            criticalWarnings: [],
            blockedSurfaces: [],
            blockedVisionSurfaces: [],
            blockedInspectionSurfaces: [],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={jest.fn()}
            getTimeInfo={getTimeInfo}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("scrubber")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("mvp-playback-status")).not.toBeInTheDocument();
  });

  it("jumps directly to the recommended MVP segment from playback controls", async () => {
    const seek = jest.fn();
    const broadcastSpy = jest.spyOn(BroadcastManager.getInstance(), "postMessage");

    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Cue sheet is ready",
              recommendedWindow: {
                start: { sec: 10, nsec: 0 },
                end: { sec: 20, nsec: 0 },
                duration: { sec: 10, nsec: 0 },
              },
              checkpoints: [],
            },
            criticalWarnings: [],
            blockedSurfaces: [],
            blockedVisionSurfaces: [],
            blockedInspectionSurfaces: [],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={seek}
            playUntil={jest.fn()}
            getTimeInfo={getTimeInfo}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Jump to demo segment" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Jump to demo segment" }));

    expect(seek).toHaveBeenCalledWith({ sec: 10, nsec: 0 });
    expect(broadcastSpy).toHaveBeenCalledWith({
      type: "seek",
      time: { sec: 10, nsec: 0 },
    });
  });

  it("jumps to the previous and next demo cues from playback controls", async () => {
    const seek = jest.fn();
    const broadcastSpy = jest.spyOn(BroadcastManager.getInstance(), "postMessage");

    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Cue sheet is ready",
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
                {
                  key: "end",
                  label: "Segment end",
                  time: { sec: 20, nsec: 0 },
                  focusLabel: "Robot contact",
                },
              ],
            },
            criticalWarnings: [],
            blockedSurfaces: [],
            blockedVisionSurfaces: [],
            blockedInspectionSurfaces: [],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={seek}
            playUntil={jest.fn()}
            getTimeInfo={getTimeInfo}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Previous demo cue" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Previous demo cue" }));
    fireEvent.click(screen.getByRole("button", { name: "Next demo cue" }));

    expect(seek).toHaveBeenNthCalledWith(1, { sec: 10, nsec: 0 });
    expect(seek).toHaveBeenNthCalledWith(2, { sec: 15, nsec: 0 });
    expect(broadcastSpy).toHaveBeenNthCalledWith(1, {
      type: "seek",
      time: { sec: 10, nsec: 0 },
    });
    expect(broadcastSpy).toHaveBeenNthCalledWith(2, {
      type: "seek",
      time: { sec: 15, nsec: 0 },
    });
  });

  it("plays forward to the next demo cue from playback controls", async () => {
    const playUntil = jest.fn();
    const broadcastSpy = jest.spyOn(BroadcastManager.getInstance(), "postMessage");

    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Cue sheet is ready",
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
                {
                  key: "end",
                  label: "Segment end",
                  time: { sec: 20, nsec: 0 },
                  focusLabel: "Robot contact",
                },
              ],
            },
            criticalWarnings: [],
            blockedSurfaces: [],
            blockedVisionSurfaces: [],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 12, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={jest.fn()}
            playUntil={playUntil}
            getTimeInfo={getTimeInfo}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Play to next demo cue" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Play to next demo cue" }));

    expect(playUntil).toHaveBeenCalledWith({ sec: 15, nsec: 0 });
    expect(broadcastSpy).toHaveBeenCalledWith({
      type: "playUntil",
      time: { sec: 15, nsec: 0 },
    });
  });

  it("disables demo cue navigation buttons at the playback range boundaries", async () => {
    const getTimeInfoAtStart = () => ({
      startTime: { sec: 10, nsec: 0 },
      currentTime: { sec: 10, nsec: 0 },
      endTime: { sec: 20, nsec: 0 },
    });
    const getTimeInfoAtEnd = () => ({
      startTime: { sec: 10, nsec: 0 },
      currentTime: { sec: 20, nsec: 0 },
      endTime: { sec: 20, nsec: 0 },
    });

    const { rerender } = render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Cue sheet is ready",
              checkpoints: [
                {
                  key: "start",
                  label: "Segment start",
                  time: { sec: 10, nsec: 0 },
                  focusLabel: "Human/object/robot sync",
                },
                {
                  key: "end",
                  label: "Segment end",
                  time: { sec: 20, nsec: 0 },
                  focusLabel: "Robot contact",
                },
              ],
            },
            criticalWarnings: [],
            blockedSurfaces: [],
            blockedVisionSurfaces: [],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 10, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={jest.fn()}
            playUntil={jest.fn()}
            getTimeInfo={getTimeInfoAtStart}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Previous demo cue" })).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: "Previous demo cue" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next demo cue" })).not.toBeDisabled();

    rerender(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Cue sheet is ready",
              checkpoints: [
                {
                  key: "start",
                  label: "Segment start",
                  time: { sec: 10, nsec: 0 },
                  focusLabel: "Human/object/robot sync",
                },
                {
                  key: "end",
                  label: "Segment end",
                  time: { sec: 20, nsec: 0 },
                  focusLabel: "Robot contact",
                },
              ],
            },
            criticalWarnings: [],
            blockedSurfaces: [],
            blockedVisionSurfaces: [],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 20, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={jest.fn()}
            playUntil={jest.fn()}
            getTimeInfo={getTimeInfoAtEnd}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Next demo cue" })).toBeDisabled();
    });

    expect(screen.getByRole("button", { name: "Previous demo cue" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Next demo cue" })).toBeDisabled();
  });

  it("disables play-to-next-demo-cue when there is no future cue", async () => {
    const getTimeInfoAtEnd = () => ({
      startTime: { sec: 10, nsec: 0 },
      currentTime: { sec: 20, nsec: 0 },
      endTime: { sec: 20, nsec: 0 },
    });

    render(
      <MockCurrentLayoutProvider>
        <SeedMvpCueState
          sharedState={{
            demoCues: {
              ready: true,
              reason: "Cue sheet is ready",
              checkpoints: [
                {
                  key: "start",
                  label: "Segment start",
                  time: { sec: 10, nsec: 0 },
                  focusLabel: "Human/object/robot sync",
                },
                {
                  key: "end",
                  label: "Segment end",
                  time: { sec: 20, nsec: 0 },
                  focusLabel: "Robot contact",
                },
              ],
            },
            criticalWarnings: [],
            blockedSurfaces: [],
            blockedVisionSurfaces: [],
          }}
        />
        <MockMessagePipelineProvider
          activeData={{
            startTime: { sec: 10, nsec: 0 },
            currentTime: { sec: 20, nsec: 0 },
            endTime: { sec: 20, nsec: 0 },
            isPlaying: false,
          }}
        >
          <PlaybackControls
            play={jest.fn()}
            pause={jest.fn()}
            seek={jest.fn()}
            playUntil={jest.fn()}
            getTimeInfo={getTimeInfoAtEnd}
            isPlaying={false}
          />
        </MockMessagePipelineProvider>
      </MockCurrentLayoutProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Play to next demo cue" })).toBeDisabled();
    });
  });
});
