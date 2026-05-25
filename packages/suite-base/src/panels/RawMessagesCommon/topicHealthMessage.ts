// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { TopicHealthIssue } from "@lichtblick/suite-base/panels/RawMessagesCommon/types";

export function getTopicHealthMessage(
  topicHealthIssue: TopicHealthIssue,
  expectedSchemaName?: string,
): string {
  if (topicHealthIssue.status === "empty") {
    return `${topicHealthIssue.message}\nRaw payload inspection stays blank until this topic publishes messages.`;
  }

  if (topicHealthIssue.status === "missing") {
    return `${topicHealthIssue.message}\nRaw payload inspection stays blocked until this topic becomes available.`;
  }

  if (topicHealthIssue.status === "unsupported") {
    return `${topicHealthIssue.message}\nRaw payload inspection stays blocked until this topic resolves to a supported schema.`;
  }

  const expectedTarget = expectedSchemaName ?? "the expected schema";
  return `${topicHealthIssue.message}\nRaw payload inspection stays blocked until this topic resolves to ${expectedTarget}.`;
}
