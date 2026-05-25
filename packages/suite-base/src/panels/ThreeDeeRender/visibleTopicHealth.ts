// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { Topic, TopicStats } from "@lichtblick/suite";

import { topicIsConvertibleToSchema } from "./topicIsConvertibleToSchema";

export const VISIBLE_TOPIC_HEALTH_HUD_GROUP_ID = "VISIBLE_TOPIC_HEALTH";

export type VisibleTopicHealthIssue = {
  topicName: string;
  status: "missing" | "unsupported" | "empty";
};

export function getVisibleTopicHealthIssues(args: {
  configTopics: Readonly<Record<string, { visible?: boolean } | undefined>>;
  topicsByName: ReadonlyMap<string, Topic> | undefined;
  topicStats: ReadonlyMap<string, TopicStats> | undefined;
  schemaSubscriptions: ReadonlyMap<string, unknown>;
  topicSubscriptions: ReadonlyMap<string, unknown>;
}): VisibleTopicHealthIssue[] {
  const { configTopics, topicsByName, topicStats, schemaSubscriptions, topicSubscriptions } = args;
  if (!topicsByName) {
    return [];
  }

  const supportedSchemaNames = new Set(schemaSubscriptions.keys());
  const issues: VisibleTopicHealthIssue[] = [];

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

    if (topicStats?.get(topicName)?.numMessages === 0) {
      issues.push({ topicName, status: "empty" });
    }
  }

  return issues;
}
