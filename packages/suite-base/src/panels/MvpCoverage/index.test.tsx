/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import {
  LayoutState,
  useCurrentLayoutActions,
  useCurrentLayoutSelector,
} from "@lichtblick/suite-base/context/CurrentLayoutContext";
import type { Topic } from "@lichtblick/suite-base/players/types";
import MockCurrentLayoutProvider from "@lichtblick/suite-base/providers/CurrentLayoutProvider/MockCurrentLayoutProvider";
import clipboard from "@lichtblick/suite-base/util/clipboard";

import MvpCoveragePanel from "./index";

jest.mock("@lichtblick/suite-base/components/Panel", () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
}));

jest.mock("@lichtblick/suite-base/components/PanelToolbar", () => ({
  __esModule: true,
  default: () => <div data-testid="panel-toolbar" />,
}));

jest.mock("@lichtblick/suite-base/util/clipboard", () => ({
  copy: jest.fn().mockResolvedValue(undefined),
}));

const FULL_MVP_TOPICS: Topic[] = [
  { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
  { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
  { name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" },
  { name: "/mvp/camera/fixed/depth", schemaName: "foxglove.RawImage" },
  { name: "/tf", schemaName: "foxglove.FrameTransform" },
  { name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" },
  { name: "/human/smplx/mesh", schemaName: "foxglove.SceneUpdate" },
  { name: "/human/smplx/keypoints", schemaName: "foxglove.PosesInFrame" },
  { name: "/human/mano/left/mesh", schemaName: "foxglove.SceneUpdate" },
  { name: "/human/mano/right/mesh", schemaName: "foxglove.SceneUpdate" },
  { name: "/object/main/pose", schemaName: "foxglove.PoseInFrame" },
  { name: "/object/main/mesh", schemaName: "foxglove.SceneUpdate" },
  { name: "/robot/dexhand/joint_states", schemaName: "genrobot.RobotJointState" },
  { name: "/robot/dexhand/mesh", schemaName: "foxglove.SceneUpdate" },
  { name: "/robot/eef/pose", schemaName: "foxglove.PoseInFrame" },
];

const FULL_MVP_TOPIC_STATS = new Map(
  FULL_MVP_TOPICS.map((topic) => [
    topic.name,
    {
      numMessages: 3,
      firstMessageTime: { sec: 10, nsec: 0 },
      lastMessageTime: { sec: 20, nsec: 0 },
    },
  ]),
);

const selectSharedCueState = (state: LayoutState) => state.sharedPanelState?.MvpCoverage;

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

function SharedCueStateProbe(): React.JSX.Element {
  const sharedState = useCurrentLayoutSelector(selectSharedCueState);
  return <pre data-testid="mvp-shared-cue-state">{JSON.stringify(sharedState ?? null)}</pre>;
}

function renderMvpCoverage(
  providerProps: React.ComponentProps<typeof MockMessagePipelineProvider>,
): ReturnType<typeof render> {
  return render(
    <MockCurrentLayoutProvider>
      <MockMessagePipelineProvider {...providerProps}>
        <MvpCoveragePanel />
      </MockMessagePipelineProvider>
      <SharedCueStateProbe />
    </MockCurrentLayoutProvider>,
  );
}

describe("MvpCoveragePanel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows missing coverage summary when required topics are absent", async () => {
    renderMvpCoverage({
      topics: [{ name: "/tf", schemaName: "foxglove.FrameTransform" }],
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    expect(await screen.findByText("MVP topic coverage")).toBeInTheDocument();
    expect(screen.getByText("1 / 15 required topics present")).toBeInTheDocument();
    expect(screen.getByText("Missing topics")).toBeInTheDocument();
    expect(screen.getByText("Fixed camera video · expected foxglove.CompressedImage")).toBeInTheDocument();
    expect(screen.getAllByText(/Inspection \/ Fixed Camera Calibration/).length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText(/Inspection \/ Fixed Camera Video/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ EgoView Video/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ Depth Image/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent('"blockedVisionSurfaces"');
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Vision / Fixed Camera");
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Vision / EgoView");
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Vision / Depth");
  });

  it("shows a ready state when the full contract is present", async () => {
    renderMvpCoverage({
      topics: FULL_MVP_TOPICS,
      topicStats: FULL_MVP_TOPIC_STATS,
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    expect(await screen.findByText("15 / 15 required topics present")).toBeInTheDocument();
    expect(screen.getByText("15 / 15 required topics with messages")).toBeInTheDocument();
    expect(screen.getByText("No schema mismatches detected")).toBeInTheDocument();
    expect(screen.getByText("Demo readiness")).toBeInTheDocument();
    expect(screen.getByText("Ready for milestone 1 demo")).toBeInTheDocument();
    expect(screen.getByText("Pipeline A: 5 present, 5 with messages, required 5")).toBeInTheDocument();
    expect(screen.getByText("Pipeline B: 7 present, 7 with messages, required 7")).toBeInTheDocument();
    expect(screen.getByText("Pipeline C: 3 present, 3 with messages, required 3")).toBeInTheDocument();
    expect(screen.getByText("Shared playback windows")).toBeInTheDocument();
    expect(screen.getByText("Milestone 1 demo")).toBeInTheDocument();
    expect(screen.getAllByText(/10\.000000000 -> 20\.000000000/).length).toBeGreaterThan(0);
    expect(screen.getByText("Demo cue sheet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to segment start" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to segment midpoint" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to segment end" })).toBeInTheDocument();
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Segment midpoint");
  });

  it("shows grouped pipeline readiness when the dataset is incomplete", async () => {
    renderMvpCoverage({
      topics: [
        { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
        { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
        { name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" },
        { name: "/mvp/camera/fixed/depth", schemaName: "foxglove.RawImage" },
        { name: "/tf", schemaName: "foxglove.FrameTransform" },
        { name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" },
      ],
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    expect(
      await screen.findByText("Pipeline A: 5 present, 5 with messages, required 5"),
    ).toBeInTheDocument();
    expect(screen.getByText("Pipeline B: 1 present, 1 with messages, required 7")).toBeInTheDocument();
    expect(screen.getByText("Pipeline C: 0 present, 0 with messages, required 3")).toBeInTheDocument();
    expect(screen.getByText(/Missing required coverage in Pipeline B, Pipeline C/)).toBeInTheDocument();
    expect(screen.getByText("Blocked demo surfaces")).toBeInTheDocument();
    expect(screen.getByText("Blocked comparison surfaces")).toBeInTheDocument();
    expect(screen.getByText("Blocked inspection surfaces")).toBeInTheDocument();
    expect(screen.getAllByText(/Comparison \/ Human/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ SMPL-X Mesh/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ SMPL-X Keypoints/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ Left MANO Mesh/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ Right MANO Mesh/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ Object Pose/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ Object Mesh/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ Robot Mesh/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ Robot Joint States/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Inspection \/ End-Effector Pose/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent('"blockedSurfaces"');
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent(
      '"blockedInspectionSurfaces"',
    );
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Comparison / Human");
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Comparison / Object");
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Comparison / Robot");
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent(
      "Inspection / SMPL-X Mesh",
    );
  });

  it("shows empty-topic warnings for calibration and tf risks", async () => {
    renderMvpCoverage({
      topics: FULL_MVP_TOPICS,
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 3 }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 0 }],
        ["/mvp/camera/egoview/compressed", { numMessages: 3 }],
        ["/mvp/camera/fixed/depth", { numMessages: 3 }],
        ["/tf", { numMessages: 0 }],
        ["/human/smplx/parameters", { numMessages: 3 }],
        ["/human/smplx/mesh", { numMessages: 3 }],
        ["/human/smplx/keypoints", { numMessages: 3 }],
        ["/human/mano/left/mesh", { numMessages: 3 }],
        ["/human/mano/right/mesh", { numMessages: 3 }],
        ["/object/main/pose", { numMessages: 3 }],
        ["/object/main/mesh", { numMessages: 3 }],
        ["/robot/dexhand/joint_states", { numMessages: 3 }],
        ["/robot/dexhand/mesh", { numMessages: 3 }],
        ["/robot/eef/pose", { numMessages: 3 }],
      ]),
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    expect(await screen.findByText("13 / 15 required topics with messages")).toBeInTheDocument();
    expect(screen.getByText("Critical sync risks")).toBeInTheDocument();
    expect(screen.getAllByText(/Fixed camera calibration/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Unified TF tree/).length).toBeGreaterThan(0);
    expect(screen.getByText("Empty topics")).toBeInTheDocument();
    expect(screen.getByText("Blocked vision surfaces")).toBeInTheDocument();
    expect(screen.getAllByText(/Vision \/ Fixed Camera/).length).toBeGreaterThan(0);
    expect(screen.getByText("Blocked comparison surfaces")).toBeInTheDocument();
    expect(screen.getAllByText(/Inspection \/ Unified TF Tree/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("/mvp/camera/fixed/camera_info").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/empty \/mvp\/camera\/fixed\/camera_info/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent(
      '"blockedInspectionSurfaces"',
    );
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent(
      "Inspection / Unified TF Tree",
    );
  });

  it("shows timing evidence gaps when shared playback windows cannot be proven", async () => {
    renderMvpCoverage({
      topics: FULL_MVP_TOPICS,
      topicStats: new Map([
        ["/mvp/camera/fixed/compressed", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/mvp/camera/fixed/camera_info", { numMessages: 0, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/mvp/camera/egoview/compressed", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/mvp/camera/fixed/depth", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/tf", { numMessages: 0, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/human/smplx/parameters", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/human/smplx/mesh", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/human/smplx/keypoints", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/human/mano/left/mesh", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/human/mano/right/mesh", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/object/main/pose", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/object/main/mesh", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/robot/dexhand/joint_states", { numMessages: 3 }],
        ["/robot/dexhand/mesh", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
        ["/robot/eef/pose", { numMessages: 3, firstMessageTime: { sec: 10, nsec: 0 }, lastMessageTime: { sec: 20, nsec: 0 } }],
      ]),
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    expect(await screen.findByText("Shared playback windows")).toBeInTheDocument();
    expect(screen.getByText("Milestone 1 demo")).toBeInTheDocument();
    expect(screen.getAllByText(/Timing evidence missing/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\/robot\/dexhand\/joint_states/).length).toBeGreaterThan(0);
    expect(screen.getByText("Demo cue sheet")).toBeInTheDocument();
    expect(
      screen.getAllByText(/Demo cue sheet will unlock after the milestone 1 overlap window is proven/)
        .length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent(
      '"reason":"Demo cue sheet will unlock after the milestone 1 overlap window is proven"',
    );
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent('"ready":false');
    expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("Fixed camera calibration");
  });

  it("clears shared cue state while waiting for data", async () => {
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
          <MvpCoveragePanel />
        </MockMessagePipelineProvider>
        <SharedCueStateProbe />
      </MockCurrentLayoutProvider>,
    );

    expect(await screen.findByText("Waiting for data…")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("mvp-shared-cue-state")).toHaveTextContent("{}");
    });
  });

  it("seeks to a cue time when a demo jump button is clicked", async () => {
    const pausePlayback = jest.fn();
    const seekPlayback = jest.fn();
    const user = userEvent.setup();

    renderMvpCoverage({
      topics: FULL_MVP_TOPICS,
      topicStats: FULL_MVP_TOPIC_STATS,
      pausePlayback,
      seekPlayback,
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    await user.click(await screen.findByRole("button", { name: "Jump to segment midpoint" }));

    expect(pausePlayback).toHaveBeenCalledTimes(1);
    expect(seekPlayback).toHaveBeenCalledWith({ sec: 15, nsec: 0 });
  });

  it("copies a ready demo cue sheet for milestone 1 walkthroughs", async () => {
    const user = userEvent.setup();

    renderMvpCoverage({
      topics: FULL_MVP_TOPICS,
      topicStats: FULL_MVP_TOPIC_STATS,
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    await user.click(await screen.findByRole("button", { name: "Copy demo cue sheet" }));

    expect(clipboard.copy).toHaveBeenCalledTimes(1);
    const cueSheet = (clipboard.copy as jest.Mock).mock.calls[0]?.[0] as string;
    expect(cueSheet).toContain("MVP demo cue sheet");
    expect(cueSheet).toContain("Demo readiness: Ready for milestone 1 demo");
    expect(cueSheet).toContain("Coverage: 15 / 15 present, 15 / 15 with messages");
    expect(cueSheet).toContain("Pipeline A: 5 present, 5 with messages, required 5");
    expect(cueSheet).toContain("Pipeline B: 7 present, 7 with messages, required 7");
    expect(cueSheet).toContain("Pipeline C: 3 present, 3 with messages, required 3");
    expect(cueSheet).toContain("Milestone 1 timeline: Shared window 10.000000000 -> 20.000000000 (0:00:10.000)");
    expect(cueSheet).toContain("Recommended segment: 10.000000000 -> 20.000000000 (0:00:10.000)");
    expect(cueSheet).toContain("- Segment start: Vision bundle at 10.000000000");
    expect(cueSheet).toContain("- Segment midpoint: Comparison bundle at 15.000000000");
    expect(cueSheet).toContain("- Segment end: Inspection bundle at 20.000000000");
  });

  it("copies a demo asset checklist aligned to the recommended segment and checkpoints", async () => {
    const user = userEvent.setup();

    renderMvpCoverage({
      topics: FULL_MVP_TOPICS,
      topicStats: FULL_MVP_TOPIC_STATS,
      activeData: {
        startTime: { sec: 1, nsec: 0 },
        currentTime: { sec: 1, nsec: 0 },
        endTime: { sec: 2, nsec: 0 },
      },
    });

    await user.click(await screen.findByRole("button", { name: "Copy demo asset checklist" }));

    expect(clipboard.copy).toHaveBeenCalledTimes(1);
    const checklist = (clipboard.copy as jest.Mock).mock.calls[0]?.[0] as string;
    expect(checklist).toContain("MVP demo asset checklist");
    expect(checklist).toContain("Recommended segment: 10.000000000 -> 20.000000000 (0:00:10.000)");
    expect(checklist).toContain("Screenshot targets");
    expect(checklist).toContain("- Opening overview: Segment start at 10.000000000");
    expect(checklist).toContain("- Human comparison: Segment midpoint at 15.000000000");
    expect(checklist).toContain("- Robot comparison: Segment end at 20.000000000");
    expect(checklist).toContain("Recording targets");
    expect(checklist).toContain("- Full demo segment: 10.000000000 -> 20.000000000 (0:00:10.000)");
    expect(checklist).toContain("- Clip Segment midpoint: Comparison bundle at 15.000000000");
    expect(checklist).toContain("Risk notes");
    expect(checklist).toContain("- No critical sync risks detected.");
    expect(checklist).toContain("- No blocked demo surfaces.");
  });
});
