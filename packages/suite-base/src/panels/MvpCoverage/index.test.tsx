/** @jest-environment jsdom */

// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import MockMessagePipelineProvider from "@lichtblick/suite-base/components/MessagePipeline/MockMessagePipelineProvider";
import type { Topic } from "@lichtblick/suite-base/players/types";

import MvpCoveragePanel from "./index";

jest.mock("@lichtblick/suite-base/components/Panel", () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
}));

jest.mock("@lichtblick/suite-base/components/PanelToolbar", () => ({
  __esModule: true,
  default: () => <div data-testid="panel-toolbar" />,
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

describe("MvpCoveragePanel", () => {
  it("shows missing coverage summary when required topics are absent", async () => {
    render(
      <MockMessagePipelineProvider
        topics={[{ name: "/tf", schemaName: "foxglove.FrameTransform" }]}
        activeData={{
          startTime: { sec: 1, nsec: 0 },
          currentTime: { sec: 1, nsec: 0 },
          endTime: { sec: 2, nsec: 0 },
        }}
      >
        <MvpCoveragePanel />
      </MockMessagePipelineProvider>,
    );

    expect(await screen.findByText("MVP topic coverage")).toBeInTheDocument();
    expect(screen.getByText("1 / 15 required topics present")).toBeInTheDocument();
    expect(screen.getByText("Missing topics")).toBeInTheDocument();
    expect(screen.getByText("Fixed camera video · expected foxglove.CompressedImage")).toBeInTheDocument();
  });

  it("shows a ready state when the full contract is present", async () => {
    render(
      <MockMessagePipelineProvider
        topics={FULL_MVP_TOPICS}
        activeData={{
          startTime: { sec: 1, nsec: 0 },
          currentTime: { sec: 1, nsec: 0 },
          endTime: { sec: 2, nsec: 0 },
        }}
      >
        <MvpCoveragePanel />
      </MockMessagePipelineProvider>,
    );

    expect(await screen.findByText("15 / 15 required topics present")).toBeInTheDocument();
    expect(screen.getByText("No schema mismatches detected")).toBeInTheDocument();
    expect(screen.getByText("Demo readiness")).toBeInTheDocument();
    expect(screen.getByText("Ready for milestone 1 demo")).toBeInTheDocument();
    expect(screen.getByText("Pipeline A: 5 / 5")).toBeInTheDocument();
    expect(screen.getByText("Pipeline B: 7 / 7")).toBeInTheDocument();
    expect(screen.getByText("Pipeline C: 3 / 3")).toBeInTheDocument();
  });

  it("shows grouped pipeline readiness when the dataset is incomplete", async () => {
    render(
      <MockMessagePipelineProvider
        topics={[
          { name: "/mvp/camera/fixed/compressed", schemaName: "foxglove.CompressedImage" },
          { name: "/mvp/camera/fixed/camera_info", schemaName: "foxglove.CameraCalibration" },
          { name: "/mvp/camera/egoview/compressed", schemaName: "foxglove.CompressedImage" },
          { name: "/mvp/camera/fixed/depth", schemaName: "foxglove.RawImage" },
          { name: "/tf", schemaName: "foxglove.FrameTransform" },
          { name: "/human/smplx/parameters", schemaName: "genrobot.SmplxParameters" },
        ]}
        activeData={{
          startTime: { sec: 1, nsec: 0 },
          currentTime: { sec: 1, nsec: 0 },
          endTime: { sec: 2, nsec: 0 },
        }}
      >
        <MvpCoveragePanel />
      </MockMessagePipelineProvider>,
    );

    expect(await screen.findByText("Pipeline A: 5 / 5")).toBeInTheDocument();
    expect(screen.getByText("Pipeline B: 1 / 7")).toBeInTheDocument();
    expect(screen.getByText("Pipeline C: 0 / 3")).toBeInTheDocument();
    expect(screen.getByText(/Missing required coverage in Pipeline B, Pipeline C/)).toBeInTheDocument();
    expect(screen.getByText("Blocked demo surfaces")).toBeInTheDocument();
    expect(screen.getByText(/Comparison \/ Human/)).toBeInTheDocument();
    expect(screen.getByText(/Inspection \/ Robot Joint States/)).toBeInTheDocument();
  });
});
