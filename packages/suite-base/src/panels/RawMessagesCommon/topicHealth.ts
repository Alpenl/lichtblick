// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { TopicHealthIssue } from "./types";

type TopicLike = {
  name: string;
  schemaName?: string;
};

type TopicStatsLike = ReadonlyMap<string, { numMessages: number }>;

export function getTopicHealthIssue({
  topicName,
  topic,
  expectedSchemaName,
  datatypes,
  topicStats,
}: {
  topicName?: string;
  topic?: TopicLike;
  expectedSchemaName?: string;
  datatypes: ReadonlyMap<string, unknown>;
  topicStats: TopicStatsLike;
}): TopicHealthIssue | undefined {
  if (!topicName) {
    return undefined;
  }

  if (!topic) {
    return {
      status: "missing",
      topicName,
      message: `Configured topic ${topicName} does not exist.`,
    };
  }

  if (expectedSchemaName != undefined && topic.schemaName !== expectedSchemaName) {
    return {
      status: "schema-mismatch",
      topicName: topic.name,
      message: `Configured topic ${topic.name} uses schema ${topic.schemaName ?? "unknown"}, expected ${expectedSchemaName}.`,
    };
  }

  if (topic.schemaName != undefined && datatypes.size > 0 && !datatypes.has(topic.schemaName)) {
    return {
      status: "unsupported",
      topicName: topic.name,
      message: `Configured topic ${topic.name} uses unsupported schema ${topic.schemaName}.`,
    };
  }

  if (topicStats.get(topic.name)?.numMessages === 0) {
    return {
      status: "empty",
      topicName: topic.name,
      message: `Topic ${topic.name} has no messages.`,
    };
  }

  return undefined;
}
