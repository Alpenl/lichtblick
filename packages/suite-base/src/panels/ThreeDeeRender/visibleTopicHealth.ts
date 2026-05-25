// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { Topic, TopicStats } from "@lichtblick/suite";

import { FRAME_TRANSFORMS_DATATYPES, FRAME_TRANSFORM_DATATYPES } from "./foxglove";
import { TF_DATATYPES, TRANSFORM_STAMPED_DATATYPES } from "./ros";
import { topicIsConvertibleToSchema } from "./topicIsConvertibleToSchema";

export const VISIBLE_TOPIC_HEALTH_HUD_GROUP_ID = "VISIBLE_TOPIC_HEALTH";

const CANONICAL_TRANSFORM_TOPICS = new Set(["/tf", "/tf_static"]);
const FOLLOW_TF_PATH = ["general", "followTf"];
const SUPPORTED_TRANSFORM_SCHEMAS = new Set<string>([
  ...FRAME_TRANSFORM_DATATYPES,
  ...FRAME_TRANSFORMS_DATATYPES,
  ...TF_DATATYPES,
  ...TRANSFORM_STAMPED_DATATYPES,
]);

export type VisibleTopicHealthIssue = {
  topicName: string;
  status:
    | "missing"
    | "unsupported"
    | "empty"
    | "runtime-error"
    | "display-frame-error"
    | "transform-missing"
    | "transform-unsupported"
    | "transform-empty"
    | "transform-runtime-error";
  message?: string;
};

function isTransformTopic(topic: Topic): boolean {
  return (
    CANONICAL_TRANSFORM_TOPICS.has(topic.name) ||
    topicIsConvertibleToSchema(topic, SUPPORTED_TRANSFORM_SCHEMAS)
  );
}

export function getVisibleTopicHealthIssues(args: {
  configTopics: Readonly<Record<string, { visible?: boolean } | undefined>>;
  topicsByName: ReadonlyMap<string, Topic> | undefined;
  topicStats: ReadonlyMap<string, TopicStats> | undefined;
  schemaSubscriptions: ReadonlyMap<string, unknown>;
  topicSubscriptions: ReadonlyMap<string, unknown>;
  layerErrors?: {
    errorAtPath(path: readonly string[]): string | undefined;
    aggregatedErrorAtPath?(path: readonly string[]): string | undefined;
  };
}): VisibleTopicHealthIssue[] {
  const {
    configTopics,
    topicsByName,
    topicStats,
    schemaSubscriptions,
    topicSubscriptions,
    layerErrors,
  } = args;
  if (!topicsByName) {
    return [];
  }

  const supportedSchemaNames = new Set(schemaSubscriptions.keys());
  const issues: VisibleTopicHealthIssue[] = [];
  let hasVisibleTransformDependentTopic = false;

  for (const [topicName, topicConfig] of Object.entries(configTopics)) {
    if (topicConfig?.visible !== true) {
      continue;
    }

    const topic = topicsByName.get(topicName);
    if (!topic) {
      issues.push({ topicName, status: "missing" });
      continue;
    }

    const isSupported =
      topicSubscriptions.has(topicName) || topicIsConvertibleToSchema(topic, supportedSchemaNames);
    if (!isSupported) {
      issues.push({ topicName, status: "unsupported" });
      continue;
    }

    if (!isTransformTopic(topic)) {
      hasVisibleTransformDependentTopic = true;
    }

    if (topicStats?.get(topicName)?.numMessages === 0) {
      issues.push({ topicName, status: "empty" });
    }

    const runtimeError = layerErrors?.errorAtPath(["topics", topicName]);
    if (runtimeError) {
      issues.push({ topicName, status: "runtime-error", message: runtimeError });
    }
  }

  if (!hasVisibleTransformDependentTopic) {
    return issues;
  }

  const transformCandidates = [...topicsByName.values()].filter(isTransformTopic);
  const supportedTransformTopics = transformCandidates.filter((topic) =>
    topicIsConvertibleToSchema(topic, SUPPORTED_TRANSFORM_SCHEMAS),
  );

  if (transformCandidates.length === 0) {
    issues.push({ topicName: "/tf or /tf_static", status: "transform-missing" });
    return issues;
  }

  if (supportedTransformTopics.length === 0) {
    issues.push({
      topicName: transformCandidates.map((topic) => topic.name).join(", "),
      status: "transform-unsupported",
    });
    return issues;
  }

  if (supportedTransformTopics.every((topic) => topicStats?.get(topic.name)?.numMessages === 0)) {
    issues.push({
      topicName: supportedTransformTopics.map((topic) => topic.name).join(", "),
      status: "transform-empty",
    });
  }

  const transformRuntimeError = layerErrors?.aggregatedErrorAtPath?.(["transforms"]);
  if (transformRuntimeError) {
    issues.push({
      topicName: supportedTransformTopics.map((topic) => topic.name).join(", "),
      status: "transform-runtime-error",
      message: transformRuntimeError,
    });
  }

  const displayFrameError = layerErrors?.errorAtPath(FOLLOW_TF_PATH);
  if (displayFrameError) {
    issues.push({
      topicName: "display-frame",
      status: "display-frame-error",
      message: displayFrameError,
    });
  }

  return issues;
}
