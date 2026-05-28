// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { TFunction } from "i18next";

import { PanelInfo } from "@lichtblick/suite-base/context/PanelCatalogContext";

import { TAB_PANEL_TYPE } from "../util/constants";
import dataSourceInfoThumbnail from "./DataSourceInfo/thumbnail.png";
import mvpCoverageThumbnail from "./DataSourceInfo/thumbnail.png";
import diagnosticStatusThumbnail from "./DiagnosticStatus/assets/diagnostic-status.png";
import diagnosticSummaryThumbnail from "./DiagnosticSummary/assets/diagnostic-summary.png";
import gaugeThumbnail from "./Gauge/thumbnail.png";
import imageThumbnail from "./Image/thumbnail.png";
import indicatorThumbnail from "./Indicator/thumbnail.png";
import logThumbnail from "./Log/thumbnail.png";
import mapThumbnail from "./Map/thumbnail.png";
import parametersThumbnail from "./Parameters/thumbnail.png";
import pieChartThumbnail from "./PieChart/thumbnail.png";
import plotThumbnail from "./Plot/thumbnail.png";
import publishThumbnail from "./Publish/thumbnail.png";
import rawMessagesThumbnail from "./RawMessages/thumbnail.png";
import stateTransitionsThumbnail from "./StateTransitions/thumbnail.png";
import tabThumbnail from "./Tab/thumbnail.png";
import tableThumbnail from "./Table/thumbnail.png";
import teleopThumbnail from "./Teleop/thumbnail.png";
import threeDeeRenderThumbnail from "./ThreeDeeRender/thumbnail.png";
import topicGraphThumbnail from "./TopicGraph/thumbnail.png";
import userScriptEditorThumbnail from "./UserScriptEditor/thumbnail.png";
import variableSliderThumbnail from "./VariableSlider/thumbnail.png";

export const getBuiltin: (t: TFunction<"panels">) => PanelInfo[] = (t) => [
  {
    title: t("3D"),
    type: "3D",
    description: t("3DPanelDescription"),
    thumbnail: threeDeeRenderThumbnail,
    module: async () => await import("./ThreeDeeRender"),
  },
  {
    title: t("ROSDiagnosticsDetail"),
    type: "DiagnosticStatusPanel",
    description: t("ROSDiagnosticsDetailDescription"),
    thumbnail: diagnosticStatusThumbnail,
    module: async () => await import("./DiagnosticStatus"),
    hasCustomToolbar: true,
  },
  {
    title: t("ROSDiagnosticSummary"),
    type: "DiagnosticSummary",
    description: t("ROSDiagnosticSummaryDescription"),
    thumbnail: diagnosticSummaryThumbnail,
    module: async () => await import("./DiagnosticSummary"),
    hasCustomToolbar: true,
  },
  {
    title: t("image"),
    type: "Image",
    description: t("imageDescription"),
    thumbnail: imageThumbnail,
    module: async () => await import("./Image"),
  },
  {
    title: t("indicator"),
    type: "Indicator",
    description: t("indicatorDescription"),
    thumbnail: indicatorThumbnail,
    module: async () => await import("./Indicator"),
  },
  {
    title: t("gauge"),
    type: "Gauge",
    description: t("gaugeDescription"),
    thumbnail: gaugeThumbnail,
    module: async () => await import("./Gauge"),
  },
  {
    title: t("teleop"),
    type: "Teleop",
    description: t("teleopDescription"),
    thumbnail: teleopThumbnail,
    module: async () => await import("./Teleop"),
  },
  {
    title: t("map"),
    type: "map",
    description: t("mapDescription"),
    thumbnail: mapThumbnail,
    module: async () => await import("./Map"),
  },
  {
    title: "MVP Coverage",
    type: "MvpCoverage",
    description: "Validate whether the loaded file satisfies the 15-channel MVP topic/schema contract.",
    thumbnail: mvpCoverageThumbnail,
    module: async () => await import("./MvpCoverage"),
  },
  {
    title: "Fixed Camera Calibration",
    type: "FixedCameraCalibration",
    description: "Summarize the latest fixed camera calibration payload and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./FixedCameraCalibration"),
  },
  {
    title: "External Robot Status",
    type: "ExternalRobotStatus",
    description:
      "Render grouped status cards for camera calibration, IMU, magnetic encoder, robot info, and system info topics.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./ExternalRobotStatus"),
  },
  {
    title: "Teleop Monitor",
    type: "ExternalTeleopMonitor",
    description:
      "Render a combined teleop monitor with both camera previews, pose summaries, and grouped robot telemetry.",
    thumbnail: threeDeeRenderThumbnail,
    module: async () => await import("./ExternalTeleopMonitor"),
  },
  {
    title: "Fixed Camera Video",
    type: "FixedCameraVideo",
    description:
      "Summarize the latest fixed camera video payload alongside calibration dependency issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./FixedCameraVideo"),
  },
  {
    title: "EgoView Video",
    type: "EgoViewVideo",
    description: "Summarize the latest EgoView video payload and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./EgoViewVideo"),
  },
  {
    title: "Depth Image",
    type: "DepthImage",
    description:
      "Summarize the latest depth image payload alongside fixed camera calibration dependency issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./DepthImage"),
  },
  {
    title: "Unified TF Tree",
    type: "UnifiedTfTree",
    description: "Summarize the latest unified TF payload and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./UnifiedTfTree"),
  },
  {
    title: "SMPL-X Parameters",
    type: "SmplxParameters",
    description: "Summarize the latest SMPL-X parameter payload and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./SmplxParameters"),
  },
  {
    title: "SMPL-X Mesh",
    type: "SmplxMesh",
    description: "Summarize the latest SMPL-X mesh scene update and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./SmplxMesh"),
  },
  {
    title: "SMPL-X Keypoints",
    type: "SmplxKeypoints",
    description: "Summarize the latest SMPL-X keypoint pose array and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./SmplxKeypoints"),
  },
  {
    title: "Left MANO Mesh",
    type: "LeftManoMesh",
    description: "Summarize the latest left MANO mesh scene update and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./LeftManoMesh"),
  },
  {
    title: "Right MANO Mesh",
    type: "RightManoMesh",
    description: "Summarize the latest right MANO mesh scene update and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./RightManoMesh"),
  },
  {
    title: "Object Pose",
    type: "ObjectPose",
    description: "Summarize the latest object pose payload and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./ObjectPose"),
  },
  {
    title: "Object Mesh",
    type: "ObjectMesh",
    description: "Summarize the latest object mesh scene update and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./ObjectMesh"),
  },
  {
    title: "Robot Mesh",
    type: "RobotMesh",
    description: "Summarize the latest robot mesh scene update and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./RobotMesh"),
  },
  {
    title: t("parameters"),
    type: "Parameters",
    description: t("parametersDescription"),
    thumbnail: parametersThumbnail,
    module: async () => await import("./Parameters"),
  },
  {
    title: "Robot Joint States",
    type: "RobotJointStates",
    description: "Summarize the latest robot joint state payload and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./RobotJointStates"),
  },
  {
    title: "End-Effector Pose",
    type: "EndEffectorPose",
    description: "Summarize the latest retargeted end-effector pose payload and surface inspection health issues.",
    thumbnail: parametersThumbnail,
    module: async () => await import("./EndEffectorPose"),
  },
  {
    title: t("plot"),
    type: "Plot",
    description: t("plotDescription"),
    thumbnail: plotThumbnail,
    module: async () => await import("./Plot"),
  },
  {
    title: t("pieChart"),
    type: "PieChart",
    description: t("pieChartDescription"),
    thumbnail: pieChartThumbnail,
    module: async () => await import("./PieChart"),
  },
  {
    title: t("publish"),
    type: "Publish",
    description: t("publishDescription"),
    thumbnail: publishThumbnail,
    module: async () => await import("./Publish"),
  },
  {
    title: t("callService"),
    type: "CallService",
    description: t("callServiceDescription"),
    thumbnail: publishThumbnail,
    module: async () => await import("./CallService"),
  },
  {
    title: t("rawMessages"),
    type: "RawMessages",
    description: t("rawMessagesDescription"),
    thumbnail: rawMessagesThumbnail,
    module: async () => await import("./RawMessages"),
    hasCustomToolbar: true,
  },
  {
    title: "Raw Messages Virtual",
    type: "RawMessagesVirtual",
    description: "Virtualized Raw Messages panel",
    module: async () => await import("./RawMessagesVirtual"),
    hasCustomToolbar: true,
  },
  {
    title: t("log"),
    type: "RosOut",
    description: t("logDescription"),
    thumbnail: logThumbnail,
    module: async () => await import("./Log"),
  },
  {
    title: t("stateTransitions"),
    type: "StateTransitions",
    description: t("stateTransitionsDescription"),
    thumbnail: stateTransitionsThumbnail,
    module: async () => await import("./StateTransitions"),
  },
  {
    title: t("table"),
    type: "Table",
    description: t("tableDescription"),
    thumbnail: tableThumbnail,
    module: async () => await import("./Table"),
    hasCustomToolbar: true,
  },
  {
    title: t("topicGraph"),
    type: "TopicGraph",
    description: t("topicGraphDescription"),
    thumbnail: topicGraphThumbnail,
    module: async () => await import("./TopicGraph"),
  },
  {
    title: t("dataSourceInfo"),
    type: "SourceInfo",
    description: t("dataSourceInfoDescription"),
    thumbnail: dataSourceInfoThumbnail,
    module: async () => await import("./DataSourceInfo"),
  },
  {
    title: t("variableSlider"),
    type: "GlobalVariableSliderPanel",
    description: t("variableSliderDescription"),
    thumbnail: variableSliderThumbnail,
    module: async () => await import("./VariableSlider"),
  },
  {
    title: t("userScripts"),
    type: "NodePlayground",
    description: t("userScriptsDescription"),
    thumbnail: userScriptEditorThumbnail,
    module: async () => await import("./UserScriptEditor"),
  },
  {
    title: t("tab"),
    type: TAB_PANEL_TYPE,
    description: t("tabDescription"),
    thumbnail: tabThumbnail,
    module: async () => await import("./Tab"),
    hasCustomToolbar: true,
  },
  {
    title: "Playback Performance",
    type: "PlaybackPerformance",
    description: t("studioPlaybackPerformanceDescription"),
    thumbnail: plotThumbnail,
    module: async () => await import("./PlaybackPerformance"),
  },
];
