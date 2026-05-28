// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

export function createImageObjectUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}

export function revokeImageObjectUrl(url: string): void {
  URL.revokeObjectURL(url);
}
