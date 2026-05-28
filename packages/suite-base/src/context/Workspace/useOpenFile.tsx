// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { enqueueSnackbar } from "notistack";
import path from "path";
import { useCallback, useMemo } from "react";

import {
  IDataSourceFactory,
  usePlayerSelection,
} from "@lichtblick/suite-base/context/PlayerSelectionContext";
import { FILE_ACCEPT_TYPE } from "@lichtblick/suite-base/context/Workspace/constants";
import { normalizeExtensions } from "@lichtblick/suite-base/context/Workspace/utils";
import showOpenFilePicker from "@lichtblick/suite-base/util/showOpenFilePicker";

type OpenedFiles =
  | {
      files: File[];
      handles?: undefined;
    }
  | {
      files: File[];
      handles: FileSystemFileHandle[]; // foxglove-depcheck-used: @types/wicg-file-system-access
    };

const BROWSER_INPUT_FOCUS_SETTLE_DELAY_MS = 200;

function isUnavailableFilePickerError(error: unknown): boolean {
  return error instanceof TypeError && error.message.includes("showOpenFilePicker");
}

async function openFilesWithBrowserInput(accept: string): Promise<File[]> {
  return await new Promise<File[]>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = accept;
    input.style.display = "none";
    document.body.appendChild(input);

    let settled = false;

    const finalize = (files: File[]) => {
      if (settled) {
        return;
      }
      settled = true;
      input.removeEventListener("change", onChange);
      input.removeEventListener("cancel", onCancel);
      window.removeEventListener("focus", onFocus);
      input.remove();
      resolve(files);
    };

    const onChange = () => {
      finalize(Array.from(input.files ?? []));
    };
    const onCancel = () => {
      finalize([]);
    };
    const onFocus = () => {
      // Some browsers do not emit "cancel" for file inputs. Wait briefly after focus returns so
      // the "change" event can populate input.files before treating this as a cancel.
      window.setTimeout(() => {
        finalize(Array.from(input.files ?? []));
      }, BROWSER_INPUT_FOCUS_SETTLE_DELAY_MS);
    };

    input.addEventListener("change", onChange, { once: true });
    input.addEventListener("cancel", onCancel, { once: true });
    window.addEventListener("focus", onFocus, { once: true });
    input.click();
  });
}

export function useOpenFile(sources: readonly IDataSourceFactory[]): () => Promise<void> {
  const { selectSource } = usePlayerSelection();

  const throwErrorAndSnackbar = (message: string): void => {
    enqueueSnackbar(message, { variant: "error" });
    throw new Error(message);
  };

  const allExtensions = useMemo(() => {
    return sources.reduce<string[]>((all, source) => {
      if (!source.supportedFileTypes) {
        return all;
      }

      return [...all, ...source.supportedFileTypes];
    }, []);
  }, [sources]);

  const normalizeExtensionsArray = useMemo(
    () => normalizeExtensions(allExtensions),
    [allExtensions],
  );

  return useCallback(async () => {
    const pickerOptions: OpenFilePickerOptions = {
      multiple: true,
      types: [
        {
          description: normalizeExtensionsArray.join(", "),
          accept: {
            [FILE_ACCEPT_TYPE]: normalizeExtensionsArray,
          },
        },
      ],
    };

    let openedFiles: OpenedFiles;
    try {
      const handles = await showOpenFilePicker(pickerOptions);
      if (handles.length === 0) {
        return;
      }
      openedFiles = {
        handles,
        files: await Promise.all(handles.map(async (handle) => await handle.getFile())),
      };
    } catch (error) {
      if (!isUnavailableFilePickerError(error)) {
        throw error;
      }

      const files = await openFilesWithBrowserInput(normalizeExtensionsArray.join(","));
      if (files.length === 0) {
        return;
      }
      openedFiles = { files };
    }

    const processedFiles = openedFiles.files.map((file) => ({
      file,
      extension: path.extname(file.name),
    }));

    const uniqueExtensions = new Set(processedFiles.map(({ extension }) => extension));
    if (uniqueExtensions.size > 1) {
      throwErrorAndSnackbar(
        `Multiple file extensions detected: ${[...uniqueExtensions].join(
          ", ",
        )}. All files must have the same extension.`,
      );
    }

    const [extension] = uniqueExtensions;

    const matchingSources = sources.filter(
      (source) =>
        (source.supportedFileTypes &&
          source.type === "file" &&
          source.supportedFileTypes.includes(extension!)) ??
        false,
    );

    if (matchingSources.length === 0) {
      throwErrorAndSnackbar(`Cannot find a source to handle files with extension ${extension}`);
    }

    if (matchingSources.length > 1) {
      throwErrorAndSnackbar(
        `The file extension "${extension}" is not supported. Please select files with the following extensions: ${allExtensions.join(", ")}.`,
      );
    }

    /**
     * Should be removed when implement the rest of extensions.
     */
    if (extension !== ".mcap" && processedFiles.length > 1) {
      throwErrorAndSnackbar(`The application only support multiple files for MCAP extension.`);
    }
    selectSource(
      matchingSources[0]!.id,
      openedFiles.handles
        ? {
            type: "file",
            handles: openedFiles.handles,
          }
        : {
            type: "file",
            files: openedFiles.files,
          },
    );
  }, [allExtensions, normalizeExtensionsArray, selectSource, sources]);
}
