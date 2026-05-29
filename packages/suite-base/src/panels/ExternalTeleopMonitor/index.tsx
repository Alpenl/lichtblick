// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { alpha, Button, Divider, Typography } from "@mui/material";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { makeStyles } from "tss-react/mui";

import { parseMessagePath } from "@lichtblick/message-path";
import { Time } from "@lichtblick/rostime";
import { Immutable } from "@lichtblick/suite";
import {
  useBlocksSubscriptions,
  useDataSourceInfo,
  useMessagesByTopic,
} from "@lichtblick/suite-base/PanelAPI";
import EmptyState from "@lichtblick/suite-base/components/EmptyState";
import {
  MessagePipelineContext,
  useMessagePipeline,
} from "@lichtblick/suite-base/components/MessagePipeline";
import Panel from "@lichtblick/suite-base/components/Panel";
import { usePanelContext } from "@lichtblick/suite-base/components/PanelContext";
import PanelToolbar from "@lichtblick/suite-base/components/PanelToolbar";
import Stack from "@lichtblick/suite-base/components/Stack";
import { getTopicHealthIssue } from "@lichtblick/suite-base/panels/RawMessagesCommon/topicHealth";
import { MessageEvent, SubscribePayload, TopicStats } from "@lichtblick/suite-base/players/types";
import { SaveConfig } from "@lichtblick/suite-base/types/panels";

import { createImageObjectUrl, revokeImageObjectUrl } from "./imageUrls";
import { RobotModelSeries, TrajectoryScene, TrajectorySeries } from "./TrajectoryScene";

const EMPTY_TOPIC_STATS = new Map<string, TopicStats>();
const TRAJECTORY_HISTORY_SIZE = 2500;

const REFERENCE_MONITOR_ASSETS = [
  "https://monitor.genrobot.com/assets/index-9f574e69.css",
  "https://monitor.genrobot.com/css/font-awesome_5.15.1_all.min.css",
  "https://monitor.genrobot.com/css/6.0.0-beta3_all.min.css",
] as const;

const NOTE_ICON_NOTEPAD =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJUAAACUCAYAAACa/mvqAAAACXBIWXMAABYlAAAWJQFJUiTwAAAEvklEQVR4nO3d71UiVwCG8UdOvmsHkgqWrWDZCiQVBCuIHazpgO3A7UA7wAqCHWgHUAH5cJnIEo2BeWEG5vmdwwdR51zvebj8G7lny+WSdwyA0XvfPAHT1WVfRpQ5PEVz4B54fuubZ29ENQTugMs9DqotXoAbygSl3K6OeR48Zls9Uv7W2fqVm1HdAt8ON6bW+AGMax7jgrLyfao7mCN0TVmIgJ+juqWbQVXqhjWjm0FVfmO14ldRDYC/mhxRS/wzMVu6pds3SIAF0AfmvdUVt40NpV0mO/zOBeVxRdeds5qHHmVSrhodTntcsv0zthHdeFD+f4yhRHWqT3t3te3LKMN9DOJIXQL9Hk5KXf2mB9Ay/d7HPyNtx6gUZ1SKMyrFGZXijEpxRqU4o1KcUSnOqBRnVIozKsUZleKMSnFGpTijUpxRKc6oFGdUijMqxRmV4oxKcUalOKNSnFEpzqgUZ1SKMyrFGZXijEpxRqU4o1KcUSnOqBRnVIozKsUZleKMSnFGpTijUpxRKc6oFGdU9T03PYCWmRlVfdOmB9AiL6zt96fd3VM2UNRqy1ujqm+Om3BCWaUmYFQpE8oezF21oOyTOAejShrTzbAWlD0jZ9UVRpU1pmzu/dTwOA5hQbkR9VkLCuCXJkZz4u5Xl8Hq0m90NPsxpYQ0f+ubRrU/MzZuwV3h3Z/ijEpxRqU4o1KcUSnOqBRnVIozKsUZleJ6vPNSu7SrHh19K+E/eCOr6Wy5XAIsmx5Ii/xK/fPOx5TziwbAZc1jtdEjZTGa8MZcVVHdAb8fclQt9Ug5N2hXA8pcfkoM5kj8ycaZr1VUfUp55wcfUrt8Zfd/ZBisfreLc/iDsjoDr8/+noGbBgbTJtfsHlSf7gYF5V5uUn1RrVSVEWX57trkXLP6T5AdTYEvkZEct6/AdPN1quqMxa6ca/1AeWB+V+MYAwyqcgP/Xqk2DSmTdnGAAR3KnNezMhMvH9wC3wLHORVnH0Wlj01xpVr32bdplHZhVIozKsUZleKMSnFGpTijUpxRKc6oFGdUijMqxb0X1ZDyzv0z5VTjU7vMKWdkjLadMH1s8/OpLigxXR1+KAd1TvkbryinEI/x89Bj1leqC8o77qce1KYvlNNgBk0P5FSsRzWlWyfsrzun3B2e0nljjamiuqG7QVUu8fPQI9ajEvyBq1VtPU73Hx53NWx6AMeuikqvnI+aepzm53yrQb6irjijUpxRKc6oFGdUijMqxRmV4oxKcUalOKNSnFEpzqgUZ1SKMyrFGZXijEpxRqU4o1KcUSnOqBRnVIozKsUZleKMSnFGpTijUpxRKc6oFGdUijMqxRmV4oxKcUalOKNSnFEpzqgUZ1SKMyrFGZXijEpxRqW4Hm6eqLAeZQNFvdp2Pqb7GMQRm1ZRvTQ9khaZbvnz9/sYxJF6gNfHVJMGB9Im3ymbdm9jRtmHWauOzpbLZXXFjG7vTvpC2ZZt26hY/d6Usm1uV/2gbHD+07O/IfDUwGDaYAGM2C0oKDfILu/u+sTa378e1ZwS1sOBB9S0R8pKU/cJyx3wme49Pv3Oxgq/fve3bkhZyoac5la4C8rd1R37eaA9pqx8V3s4dhu8UOZtwhsvSf0NLQDrHreePj8AAAAASUVORK5CYII=";

const NOTE_ICON_TEXT =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAZAAAAGQCAYAAACAvzbMAAAACXBIWXMAABYlAAAWJQFJUiTwAAAKWUlEQVR4nO3d0VEcxwKF4QPld5GBlIFxBFpHcHEGOAOHgDOQI7AzuHIEFyIwysDKQETAfWhhVpgF9rC7swPf96IqJHbbVa75q6d7eg6ur6+z5xZJjpO8+/rnUZLvJxwPwDZ8SvIlyWWSv7/+eT7heB51sIcBOcmIxiJCAfApIyTnST5OOpI79iEgRxnROEnyn4nHArDv/swIyceMGctkpgzIcZJfMsLxZqpBAMzUVUZEPmTc7tq5KQKySHKW5P2uvxjghbrIuK6e7/JLD3f4XYuM/7j/RTwANul9xrX1PONauxO7mIEcZ0yxRANgNy4ylgi2emtrmzOQo4xw/BXxANil9xnX3g8Z1+Kt2NYMZJHkjyRvt/HhADzZ5ySn2cL6yDZmIGcZ9+LEA2B6bzOuyWeb/uBNzkCOMraUuV0FsJ8uMh6d2MjzI5sKyHHG9MjzHAD77SpjmeHZC+ybuIV1EvEAmIs3Gdfsk+d+0HMDcprkvxEPgDl5k3HtPn3OhzwnIKdJfn/OlwMwqd/zjIi0ATmNeAC8BHVEmkX0k4ypDwAvx09Z87j4dQNitxXAy7T27qx1AnKU8ZYs8QB4ma4y3v76pOdE1lkD+RjxAHjJ3mSN21hPDchZPGEO8Bq8zxOPPXnKLaxFxjkqALweP+aRAxgfC8hRxoKKgxEBXpfPGRunVq6HPHYL6yziAfAavc0jt7IemoEcZ7yQBIDX64es2Nr70Azkw3bGAsCMrGzBqoAsYtcVAKMFi/v+YlVAzrY1EgBm5+y+H94XkEXMPgC4de8s5L6AnG17JADMztndH9zdhWXnFQCrfLMj6+4M5JfdjgWAGfmmEcszEKftAvCQb07rXZ6BnEQ8AFjtTUYrkvw7IADwkH9asXwLa+132wLwKh0ktzMQsw8AnuokuQ3IYrpxADAzi0RAAFjfIrldA7H+AcA6Dg5j9gHA+haHGceXAMA6jg8znioEgHW8MwMBoHF8mHEGFgCs4+jg+s557gDwFKteaQsADxIQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoPLd1AOYmYOpBwBs3fXUA5gLMxAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKt9NPYCZuZ56AHzjYOoBbIj/r5glMxAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVL6begDwDNdTDwBeMzMQACoCAkBFQACoCAgAFQEBoCIgAFQEBICKgABQERAAKgICQEVAAKgICAAVAQGgIiAAVAQEgIqAAFAREAAqAgJARUAAqAgIABUBAaAiIABUBASAioAAUBEQACoCAkBFQACoCAgAFQEBoHKY5NPUgwBgdi4Ok3yZehQAzM9hksupBwHA7FweJvl76lEAMDt/m4EA0Lg8uL6+TpLrqUcCwKwc3GzjtRMLgKf6lNw+B3I+3TgAmJnzREAAWN95ktysgSTWQQB4moPk26NM/pxoIADMxz+tWA7IxwkGAsC8/NOK5VtYRxkPFb6ZYEAA7L+rJO/y9Qis5RnIl5iFALDaxyydn7g8A0mS4yR/7XpEAMzCD1k6veTu+0Auk1zsdDgAzMFF7hx9dd8Lpc52MhQA5uTs7g/uC8h5zEIAuHWRex44X/VK27NtjgSAWTm774erAnIesxAAVsw+kn/vwlpmRxYA3+y8WrZqBpKvv/DbVoYDwBz8lgdeOvjQDCQZT6dfJnm74UEBsN8+Z9yJ+rLqHzw0A8nXXzzd4IAAmIfTPBCP5PGAJGPx5NcNDAaAefg1T3hP1GO3sJadJ3nfjweAGbhIsnjKP1wnIE7rBXjZvjlt9zFPuYV140tGla7WHhIA++4q4xr/pHgk6wUkGTuyTtf8HQD232ke2LJ7n3UDkozz4H8ufg+A/fRzivdBNQFJkj8iIgAvwc8Z1/S1tQFJRARg7up4JM8LSL5+8U+xsA4wJ1cZ1+4/nvMh62zjfchxxnMitvgC7Leb3VZrLZjf57kzkBuXGXuHHQEPsL8uMq7Vz45HsrmAJLfPiTj2BGD//Jo1n/N4zKZuYd21yLi35hRfgGl9znjG43zTH7zJGciy84x1Ee8TAZjOb7ldo964bc1Alh0n+RAHMQLsykWSX7KhtY5VtjUDWXaZcUvrx1hkB9imi4xr7SJbjkeym4DcOI+QAGzDcjjOd/Wlu7iFtcpxxhTrJJ4fAVjXVcb5VR+yg9nGfaYMyI2jjIicJPnPxGMB2Hd/ZoTjYza4JbexDwG56yRjGrZI8v2kIwGY3qeM21LnKU7M3aZ9DMhdi4zbXe++/pnY0QW8PDdrw5cZb3+9zA7XMxr/B619O6+Z7v87AAAAAElFTkSuQmCC";

const EMPTY_TOPIC = "";
const LOWER_LEFT_SPLIT_FLEX = "0 0 calc(50.1861% - 1px)";
const LOWER_RIGHT_TOP_FLEX = "0 0 calc(50% - 1px)";
const LOWER_CANVAS_MIN_HEIGHT = 308;
const SLIDER_MAX = 10;
const SLIDER_MIN = 1;
const SLIDER_TICK_COUNT = 45;

function scaleBorderRadius(radius: number | string, factor: number): number | string {
  return typeof radius === "number" ? radius * factor : `calc(${radius} * ${factor})`;
}

const useStyles = makeStyles()((theme) => ({
  body: {
    overflowY: "auto",
  },
  sectionSurface: {
    borderRadius: scaleBorderRadius(theme.shape.borderRadius, 1.5),
    border: `1px solid ${alpha(theme.palette.info.light, 0.16)}`,
    backgroundImage: `linear-gradient(180deg, ${alpha(theme.palette.background.paper, 0.98)}, ${alpha(
      theme.palette.background.default,
      0.96,
    )})`,
    boxShadow: `inset 0 1px 0 ${alpha(theme.palette.common.white, 0.04)}`,
    padding: theme.spacing(1.5),
  },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: theme.spacing(1.5),
    flexWrap: "wrap",
  },
  sectionEyebrow: {
    display: "block",
    color: alpha(theme.palette.info.light, 0.92),
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    fontWeight: 700,
    lineHeight: 1.4,
  },
  sectionLead: {
    fontWeight: 700,
    lineHeight: 1.2,
  },
  badgeRow: {
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(0.75),
    flexWrap: "wrap",
  },
  infoBadge: {
    display: "inline-flex",
    alignItems: "center",
    borderRadius: 999,
    border: `1px solid ${alpha(theme.palette.info.light, 0.24)}`,
    backgroundColor: alpha(theme.palette.info.light, 0.1),
    color: alpha(theme.palette.info.light, 0.96),
    padding: theme.spacing(0.375, 1),
    fontSize: theme.typography.caption.fontSize,
    fontWeight: 600,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
  },
  videoGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: theme.spacing(2),
    [`@media (max-width: ${theme.breakpoints.values.md}px)`]: {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
  videoCard: {
    borderRadius: scaleBorderRadius(theme.shape.borderRadius, 1.25),
    border: `1px solid ${alpha(theme.palette.info.light, 0.16)}`,
    backgroundImage: `linear-gradient(180deg, ${alpha(theme.palette.background.paper, 0.92)}, ${alpha(
      theme.palette.background.default,
      0.9,
    )})`,
    padding: theme.spacing(1.25),
    minWidth: 0,
  },
  panelHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: theme.spacing(1),
  },
  panelTitle: {
    fontWeight: 700,
  },
  topicName: {
    wordBreak: "break-all",
  },
  videoFrame: {
    width: "100%",
    aspectRatio: "4 / 3",
    objectFit: "contain",
    backgroundColor: "#000",
    borderRadius: theme.shape.borderRadius,
    overflow: "hidden",
    border: `1px solid ${alpha(theme.palette.common.white, 0.08)}`,
  },
  metaTileGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: theme.spacing(1),
    [`@media (max-width: ${theme.breakpoints.values.sm}px)`]: {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
  metaTile: {
    minWidth: 0,
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${alpha(theme.palette.common.white, 0.08)}`,
    backgroundColor: alpha(theme.palette.common.black, 0.18),
    padding: theme.spacing(0.875, 1),
  },
  metaLabel: {
    display: "block",
    color: theme.palette.text.secondary,
    marginBottom: theme.spacing(0.375),
  },
  metaValue: {
    fontWeight: 600,
    fontFamily: '"IBM Plex Mono", "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace',
    fontVariantNumeric: "tabular-nums",
    overflowWrap: "anywhere",
  },
  rawButton: {
    alignSelf: "flex-start",
    borderColor: alpha(theme.palette.info.light, 0.28),
    backgroundColor: alpha(theme.palette.info.light, 0.08),
    color: theme.palette.info.light,
    textTransform: "none",
    fontWeight: 600,
    "&:hover": {
      borderColor: alpha(theme.palette.info.light, 0.42),
      backgroundColor: alpha(theme.palette.info.light, 0.14),
    },
  },
  statusChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: theme.spacing(0.625),
    borderRadius: 999,
    padding: theme.spacing(0.375, 0.875),
    fontSize: theme.typography.caption.fontSize,
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    border: `1px solid transparent`,
    whiteSpace: "nowrap",
  },
  statusChipLive: {
    borderColor: alpha(theme.palette.success.light, 0.28),
    backgroundColor: alpha(theme.palette.success.light, 0.12),
    color: theme.palette.success.light,
  },
  statusChipWaiting: {
    borderColor: alpha(theme.palette.warning.light, 0.28),
    backgroundColor: alpha(theme.palette.warning.light, 0.12),
    color: theme.palette.warning.light,
  },
  statusChipWarning: {
    borderColor: alpha(theme.palette.error.light, 0.28),
    backgroundColor: alpha(theme.palette.error.light, 0.12),
    color: theme.palette.error.light,
  },
  statusLamp: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    flex: "0 0 auto",
  },
  statusLampLive: {
    backgroundColor: theme.palette.success.light,
    boxShadow: `0 0 10px ${alpha(theme.palette.success.light, 0.5)}`,
  },
  statusLampWaiting: {
    backgroundColor: theme.palette.warning.light,
    boxShadow: `0 0 10px ${alpha(theme.palette.warning.light, 0.5)}`,
  },
  statusLampWarning: {
    backgroundColor: theme.palette.error.light,
    boxShadow: `0 0 10px ${alpha(theme.palette.error.light, 0.5)}`,
  },
  issueText: {
    color: theme.palette.warning.light,
  },
  emptyText: {
    color: theme.palette.text.secondary,
  },
  lowerSurface: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    minHeight: `calc(${LOWER_CANVAS_MIN_HEIGHT}px + ${theme.spacing(2)})`,
    borderRadius: scaleBorderRadius(theme.shape.borderRadius, 1.5),
    border: `1px solid ${alpha(theme.palette.common.white, 0.06)}`,
    backgroundColor: "#111214",
    padding: theme.spacing(1),
    overflow: "hidden",
  },
  referenceSplit: {
    position: "relative",
    display: "flex",
    flex: `0 0 ${LOWER_CANVAS_MIN_HEIGHT}px`,
    width: "100%",
    height: LOWER_CANVAS_MIN_HEIGHT,
    minHeight: LOWER_CANVAS_MIN_HEIGHT,
    gap: 0,
  },
  referenceSplitPane: {
    minWidth: 0,
    minHeight: 0,
    display: "flex",
  },
  splitNode: {
    width: "100%",
    minWidth: 0,
    minHeight: 0,
  },
  leafPane: {
    width: "100%",
    height: "100%",
    minWidth: 0,
    minHeight: 0,
  },
  nodeContent: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    height: "100%",
    minWidth: 0,
    minHeight: 0,
    overflow: "hidden",
    position: "relative",
    borderRadius: 0,
    boxShadow: "0 8px 22px rgba(0,0,0,0.45)",
  },
  toolbarContainer: {
    position: "sticky",
    top: 0,
    zIndex: 10,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    boxSizing: "border-box",
    width: "100%",
    height: 35,
    minHeight: 35,
    backgroundColor: "rgba(0,0,0,0.7)",
    opacity: 0,
    transition: "opacity 0.3s",
    padding: "0 8px 0 27px",
    borderBottom: "1px solid rgba(0,0,0,0.25)",
    boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
    "&:hover": {
      opacity: 1,
    },
  },
  referenceToolbar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    gap: theme.spacing(1),
  },
  toolbarLeading: {
    flex: "1 1 0%",
    display: "flex",
    justifyContent: "flex-start",
    alignItems: "center",
  },
  toolbarCenter: {
    textAlign: "center",
    flex: "revert",
    minWidth: 52,
    display: "flex",
    justifyContent: "center",
  },
  toolbarTrailing: {
    flex: "1 1 0%",
    display: "flex",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: theme.spacing(0.5),
  },
  iconInnerImage: {
    width: 18,
    height: "auto",
    display: "block",
  },
  selectShell: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 28,
    borderRadius: 6,
    paddingInline: theme.spacing(1),
    backgroundColor: "rgba(255, 254, 254, 0.02)",
    border: `1px solid ${alpha(theme.palette.common.white, 0.08)}`,
    color: "#d9dde3",
    fontSize: 12,
    lineHeight: 1.2,
    maxWidth: "100%",
    gap: theme.spacing(0.75),
  },
  topicSelectLabel: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "#d9dde3",
    fontSize: 12,
  },
  toolbarDropdownIcon: {
    width: 12,
    height: 12,
    color: alpha(theme.palette.common.white, 0.72),
    flex: "0 0 auto",
  },
  iconButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 24,
    height: 24,
    border: `1px solid ${alpha(theme.palette.common.white, 0.08)}`,
    borderRadius: 4,
    backgroundColor: alpha(theme.palette.common.white, 0.04),
    color: alpha(theme.palette.common.white, 0.88),
    cursor: "pointer",
    transition: "background-color 120ms ease, border-color 120ms ease",
    "&:hover": {
      backgroundColor: alpha(theme.palette.common.white, 0.1),
      borderColor: alpha(theme.palette.common.white, 0.2),
    },
  },
  iconButtonSecondary: {
    backgroundColor: alpha(theme.palette.common.white, 0.05),
  },
  contentBody: {
    position: "relative",
    minHeight: 0,
    flex: 1,
  },
  fillToolbarBody: {
    backgroundColor: "#1a1a1a",
  },
  pane3d: {
    position: "absolute",
    inset: "-35px 0 0",
    width: "100%",
    overflow: "hidden",
    backgroundColor: "#1a1a1a",
    zIndex: 1,
  },
  controlPanel: {
    position: "absolute",
    top: 35,
    left: 0,
    display: "flex",
    alignItems: "center",
    padding: 8,
    borderRadius: 4,
    zIndex: 11,
  },
  dashboardBoard: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  toolPanel: {
    position: "absolute",
    top: 35,
    right: 11,
    display: "flex",
    flexDirection: "column",
    padding: 4,
    borderRadius: 4,
    backgroundColor: "#605f5f",
    boxShadow: "0 8px 8px rgba(173,172,172,0.1)",
    zIndex: 10,
  },
  infoPanel: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 90,
    height: 57,
    zIndex: 10,
  },
  infoPanelInner: {
    position: "absolute",
    top: 0,
    left: 0,
    cursor: "pointer",
    opacity: 0.9,
    zIndex: 10000,
  },
  sliderPanel: {
    position: "absolute",
    bottom: 0,
    left: 0,
    display: "flex",
    flexDirection: "column",
    width: 22,
    padding: 8,
    borderRadius: 4,
    backgroundColor: "rgba(235, 240, 242, 0)",
    zIndex: 10,
  },
  gridSliderWrapper: {
    cursor: "pointer",
    userSelect: "none",
  },
  gridUnitLabel: {
    cursor: "pointer",
    fontSize: 11,
    fontWeight: 700,
    color: alpha(theme.palette.common.white, 0.84),
  },
  sliderShell: {
    position: "relative",
    width: 22,
    height: 190,
  },
  sliderTrack: {
    position: "absolute",
    inset: 0,
    borderRadius: 999,
    backgroundColor: alpha(theme.palette.common.white, 0.08),
  },
  sliderBar: {
    position: "absolute",
    left: 0,
    right: 0,
    borderRadius: 999,
    background: "linear-gradient(180deg, rgba(108,177,255,0.95), rgba(46,115,223,0.75))",
  },
  sliderTicks: {
    position: "absolute",
    inset: 0,
  },
  sliderTick: {
    position: "absolute",
    left: "50%",
    width: 8,
    height: 1.5,
    borderRadius: 999,
    transform: "translateX(-50%)",
    backgroundColor: alpha(theme.palette.common.white, 0.16),
  },
  sliderTickActive: {
    backgroundColor: "#77b9ff",
  },
  sliderDots: {
    position: "absolute",
    inset: 0,
  },
  sliderDotWrapper: {
    position: "absolute",
    left: "50%",
    transform: "translateX(-50%)",
  },
  sliderDot: {
    width: 6,
    height: 6,
    borderRadius: "50%",
    backgroundColor: alpha(theme.palette.common.white, 0.35),
  },
  sliderDotActive: {
    backgroundColor: "#77b9ff",
  },
  sliderMarks: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
  },
  sliderMark: {
    position: "absolute",
    left: "100%",
    transform: "translate(8px, 50%)",
    fontSize: 10,
    color: alpha(theme.palette.common.white, 0.7),
  },
  sliderButton: {
    position: "absolute",
    left: "50%",
    width: 16,
    height: 16,
    borderRadius: "50%",
    border: `2px solid ${alpha(theme.palette.common.white, 0.8)}`,
    backgroundColor: "#77b9ff",
    transform: "translate(-50%, 50%)",
    boxShadow: "0 0 0 3px rgba(23,24,26,0.6)",
    cursor: "pointer",
  },
  threeDContainer: {
    position: "relative",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    backgroundColor: "transparent",
    borderRadius: 0,
  },
 threeDPanelHost: {
    position: "absolute",
    inset: 0,
    "& > div": {
      width: "100%",
      height: "100%",
    },
    "& canvas": {
      display: "block",
      width: "100%",
      height: "100%",
      touchAction: "none",
    },
  },
  toolButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 32,
    height: 32,
    borderRadius: 4,
    border: "none",
    padding: 8,
    cursor: "pointer",
    color: alpha(theme.palette.common.white, 0.88),
    backgroundColor: "#333 !important",
    transition: "background-color 120ms ease, color 120ms ease",
    "&:hover": {
      backgroundColor: "#555 !important",
    },
    "& i": {
      color: "#fff",
      fontSize: 16,
    },
    "& svg": {
      color: "#fff",
      width: 16,
      height: 16,
      display: "block",
    },
  },
  toolButtonSecondary: {
    backgroundColor: "#333 !important",
    color: "rgb(78, 89, 105)",
    "& i": {
      color: "rgb(78, 89, 105)",
    },
    "& svg": {
      color: "rgb(78, 89, 105)",
    },
  },
  toolButtonActive: {
    color: "rgb(77, 158, 246)",
    "& i": {
      color: "rgb(77, 158, 246)",
      transform: "scale(1.5)",
    },
    "& svg": {
      color: "rgb(77, 158, 246)",
      transform: "scale(1.5)",
    },
  },
  splitTriggerVertical: {
    width: 10,
  },
  splitTriggerHorizontal: {
    height: 10,
    width: "100%",
    flex: "0 0 10px",
  },
  splitTriggerIconWrapper: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
  },
  splitTriggerIcon: {
    width: 12,
    height: 12,
  },
  rightVerticalSplit: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    height: "100%",
  },
  textPaneBody: {
    flex: 1,
    backgroundColor: "#0e0e0f",
    overflow: "auto",
  },
  textPaneInner: {
    display: "grid",
    gap: theme.spacing(1),
    padding: theme.spacing(1.25),
    color: "#d4dae3",
    fontFamily: '"IBM Plex Mono", "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace',
    fontSize: 12,
    lineHeight: 1.5,
  },
  textPaneSummaryRow: {
    display: "grid",
    gridTemplateColumns: "120px minmax(0, 1fr)",
    gap: theme.spacing(1),
    alignItems: "start",
  },
  textPaneSummaryLabel: {
    color: alpha(theme.palette.common.white, 0.56),
  },
  textPaneSummaryValue: {
    color: alpha(theme.palette.common.white, 0.92),
    overflowWrap: "anywhere",
  },
  textPaneCode: {
    margin: 0,
    borderRadius: 8,
    border: `1px solid ${alpha(theme.palette.common.white, 0.08)}`,
    backgroundColor: "#111214",
    padding: theme.spacing(1),
    color: "#b9c4d1",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  },
  sceneOverlayMask: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    background:
      "radial-gradient(circle at 50% 20%, rgba(58,123,213,0.14), rgba(15,18,24,0) 38%)",
    zIndex: 1,
  },
}));

type TopicHealthIssue = {
  status: string;
  message: string;
};

type SummaryEntry = {
  key: string;
  label: string;
  value: string;
};

type SummaryKind = "cameraCalibration" | "imu" | "magneticEncoder" | "robotInfo" | "systemInfo";

type Vector3 = {
  x: number;
  y: number;
  z: number;
};

type Quaternion = {
  x: number;
  y: number;
  z: number;
  w: number;
};

type TopicTone = "live" | "waiting" | "warning";

type ImageStreamConfig = {
  title: string;
  topicPath: string;
  expectedSchemaName?: string;
  rawMessagesTitle?: string;
};

type PoseCardConfig = {
  title: string;
  topicPath: string;
  expectedSchemaName?: string;
  rawMessagesTitle?: string;
};

type StatusCardConfig = {
  title: string;
  topicPath: string;
  expectedSchemaName?: string;
  rawMessagesTitle?: string;
  summaryKind: SummaryKind;
};

type StatusGroupConfig = {
  title: string;
  cards: StatusCardConfig[];
};

type ExternalTeleopMonitorPanelConfig = {
  lichtblickPanelTitle?: string;
  fixedCamera: ImageStreamConfig;
  egoView: ImageStreamConfig;
  objectPose: PoseCardConfig;
  endEffectorPose: PoseCardConfig;
  robot0Status: StatusGroupConfig;
  robot1Status: StatusGroupConfig;
};

type ExternalTeleopMonitorPanelProps = {
  config: Immutable<ExternalTeleopMonitorPanelConfig>;
  saveConfig: SaveConfig<ExternalTeleopMonitorPanelConfig>;
};

type ResolvedImageState = ImageStreamConfig & {
  topicName?: string;
  topicHealthIssue?: TopicHealthIssue;
  payload?: Record<string, unknown>;
  summaryEntries: SummaryEntry[];
};

type ResolvedPoseState = PoseCardConfig & {
  topicName?: string;
  topicHealthIssue?: TopicHealthIssue;
  payload?: Record<string, unknown>;
  position?: Vector3;
  orientation?: Quaternion;
  receiveTime?: Time;
};

type ResolvedStatusCardState = StatusCardConfig & {
  topicName?: string;
  topicHealthIssue?: TopicHealthIssue;
  payload?: Record<string, unknown>;
  summaryEntries: SummaryEntry[];
};

type ResolvedStatusGroupState = {
  title: string;
  cards: ResolvedStatusCardState[];
};

type SceneToolbarState = {
  showModel: boolean;
  showList: boolean;
  showHandTopics: boolean;
  measureMode: boolean;
  followDevice: boolean;
  showAxes: boolean;
};

function selectTopicStats(ctx: MessagePipelineContext) {
  return ctx.playerState.activeData?.topicStats ?? EMPTY_TOPIC_STATS;
}

function selectCurrentTime(ctx: MessagePipelineContext) {
  return ctx.playerState.activeData?.currentTime;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != undefined && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function getNumericArray(value: unknown): number[] | undefined {
  return Array.isArray(value) && value.every(isFiniteNumber) ? value : undefined;
}

function getVector3(value: unknown): Vector3 | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const x = value.x;
  const y = value.y;
  const z = value.z;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) ? { x, y, z } : undefined;
}

function getQuaternion(value: unknown): Quaternion | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const x = value.x;
  const y = value.y;
  const z = value.z;
  const w = value.w;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) && isFiniteNumber(w)
    ? { x, y, z, w }
    : undefined;
}

function getByteLength(value: unknown): number | undefined {
  if (ArrayBuffer.isView(value)) {
    return value.byteLength;
  }
  if (value instanceof ArrayBuffer) {
    return value.byteLength;
  }
  if (Array.isArray(value)) {
    return value.length;
  }
  return undefined;
}

function getBinaryData(value: unknown): Uint8Array | undefined {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (Array.isArray(value) && value.every((item) => typeof item === "number")) {
    return Uint8Array.from(value);
  }
  return undefined;
}

function getLatestMessage(messages: readonly MessageEvent[] | undefined): MessageEvent | undefined {
  return messages?.at(-1);
}

function getPosePositionFromPayload(payload: unknown): Vector3 | undefined {
  if (!isRecord(payload)) {
    return undefined;
  }
  const pose = isRecord(payload.pose) ? payload.pose : undefined;
  return getVector3(pose?.position);
}

function getPosePositionFromMessageEvent(messageEvent: MessageEvent | undefined): Vector3 | undefined {
  return getPosePositionFromPayload(messageEvent?.message);
}

function timeToSec(time: Time | undefined): number | undefined {
  return time != undefined ? time.sec + time.nsec / 1e9 : undefined;
}

function withMessageTimestamp(point: Vector3, messageEvent: MessageEvent | undefined): Vector3 & { timestampSec?: number } {
  const timestampSec = timeToSec(messageEvent?.receiveTime);
  return timestampSec != undefined ? { ...point, timestampSec } : point;
}

function buildTrajectorySeries(
  configs: readonly PoseCardConfig[],
  messagesByTopic: Record<string, readonly MessageEvent[]>,
): TrajectorySeries[] {
  const colors = ["#ff4f64", "#32d17f", "#5aa9ff", "#ffd166"];
  const fallbackColor = colors[0]!;
  return configs.map((config, index) => {
    const topicName = parseMessagePath(config.topicPath)?.topicName;
    const points =
      topicName != undefined
        ? (messagesByTopic[topicName] ?? [])
            .map((messageEvent) => {
              const point = getPosePositionFromMessageEvent(messageEvent);
              return point ? withMessageTimestamp(point, messageEvent) : undefined;
            })
            .filter((point): point is Vector3 & { timestampSec?: number } => point != undefined)
        : [];

    return {
      id: topicName ?? config.topicPath,
      label: config.title,
      color: colors[index % colors.length] ?? fallbackColor,
      points,
    };
  });
}

function getRobotInfoName(payload: Record<string, unknown> | undefined, fallback: string): string {
  const candidate = payload?.name ?? payload?.robotName ?? payload?.robot_name;
  return typeof candidate === "string" && candidate.length > 0 ? candidate : fallback;
}

function getRobotInfoBaseLink(payload: unknown): Record<string, unknown> | undefined {
  if (!isRecord(payload)) {
    return undefined;
  }
  const baseLink = payload.baseLink ?? payload.base_link;
  return isRecord(baseLink) ? baseLink : undefined;
}

function getRobotInfoPositionFromPayload(payload: unknown): Vector3 | undefined {
  const baseLink = getRobotInfoBaseLink(payload);
  const transform = isRecord(baseLink?.transform) ? baseLink.transform : undefined;
  return getVector3(transform?.position);
}

function getRobotInfoPositionFromMessageEvent(messageEvent: MessageEvent | undefined): (Vector3 & { timestampSec?: number }) | undefined {
  const point = getRobotInfoPositionFromPayload(messageEvent?.message);
  return point ? withMessageTimestamp(point, messageEvent) : undefined;
}

function getRobotModelKeyFromTopic(topicName: string | undefined, fallback: string): string {
  if (!topicName) {
    return fallback;
  }
  const key = topicName.replace(/^\/+/, "").replace(/\/robot_info(\/.*)?$/, "");
  return key.length > 0 ? key.replace(/\//g, "_") : fallback;
}

function getRobotPrefixFromTopic(topicName: string | undefined): string | undefined {
  const prefix = topicName?.replace(/^\/+/, "").split("/")[0];
  return prefix && /^robot\d+$/.test(prefix) ? prefix : undefined;
}

function getNumericPayloadValue(messageEvent: MessageEvent | undefined): number | undefined {
  const payload = isRecord(messageEvent?.message) ? messageEvent.message : undefined;
  return isFiniteNumber(payload?.value) ? payload.value : undefined;
}

function getMagneticEncoderTopicForRobot({
  fallbackIndex,
  magneticEncoderConfigs,
  robotInfoTopicName,
}: {
  fallbackIndex: number;
  magneticEncoderConfigs: readonly StatusCardConfig[];
  robotInfoTopicName: string | undefined;
}): string | undefined {
  const robotPrefix = getRobotPrefixFromTopic(robotInfoTopicName);
  if (robotPrefix) {
    const matchedConfig = magneticEncoderConfigs.find((config) => {
      const topicName = parseMessagePath(config.topicPath)?.topicName;
      return getRobotPrefixFromTopic(topicName) === robotPrefix;
    });
    const matchedTopic = parseMessagePath(matchedConfig?.topicPath ?? "")?.topicName;
    if (matchedTopic) {
      return matchedTopic;
    }
  }

  return parseMessagePath(magneticEncoderConfigs[fallbackIndex]?.topicPath ?? "")?.topicName;
}

function buildRobotModelSeries({
  magneticEncoderConfigs,
  messagesByTopic,
  poseConfigs = [],
  robotInfoConfigs,
}: {
  magneticEncoderConfigs: readonly StatusCardConfig[];
  messagesByTopic: Record<string, readonly MessageEvent[]>;
  poseConfigs?: readonly PoseCardConfig[];
  robotInfoConfigs: readonly StatusCardConfig[];
}): RobotModelSeries[] {
  const colors = ["#00ff00", "#ff0000", "#ffff00", "#ff8c00", "#0000ff", "#ff00ff"];
  const fallbackColor = colors[0]!;
  const modelPoseConfigs = poseConfigs.filter(
    (config) => /end.?effector|eef/i.test(config.title) || /\/eef\//i.test(config.topicPath),
  );

  return robotInfoConfigs
    .map((config, index) => {
      const topicName = parseMessagePath(config.topicPath)?.topicName;
      const robotMessages = topicName ? (messagesByTopic[topicName] ?? []) : [];
      const latestMessage = getLatestMessage(robotMessages);
      const latestPayload = isRecord(latestMessage?.message) ? latestMessage.message : undefined;
      const robotId = getRobotModelKeyFromTopic(topicName, `robot${index}_sim`);
      const magneticEncoderTopicName = getMagneticEncoderTopicForRobot({
        fallbackIndex: index,
        magneticEncoderConfigs,
        robotInfoTopicName: topicName,
      });
      const magneticEncoderValue = magneticEncoderTopicName
        ? getNumericPayloadValue(getLatestMessage(messagesByTopic[magneticEncoderTopicName]))
        : undefined;
      const poseConfig = modelPoseConfigs[index];
      const poseTopicName = parseMessagePath(poseConfig?.topicPath ?? "")?.topicName;
      const poseMessages = poseTopicName ? (messagesByTopic[poseTopicName] ?? []) : [];
      const points =
        poseMessages.length > 0
          ? poseMessages
              .map((messageEvent) => {
                const point = getPosePositionFromMessageEvent(messageEvent);
                return point ? withMessageTimestamp(point, messageEvent) : undefined;
              })
              .filter((point): point is Vector3 & { timestampSec?: number } => point != undefined)
          : robotMessages
              .map(getRobotInfoPositionFromMessageEvent)
              .filter((point): point is Vector3 & { timestampSec?: number } => point != undefined);
      const latestPoseMessage = getLatestMessage(poseMessages);
      const latestPosePayload = isRecord(latestPoseMessage?.message) ? latestPoseMessage.message : undefined;
      const latestPose = isRecord(latestPosePayload?.pose) ? latestPosePayload.pose : undefined;
      const latestModelMessage =
        latestPose != undefined && latestPayload != undefined
          ? {
              ...latestPayload,
              pose: latestPose,
            }
          : latestPayload;

      if (points.length === 0 && latestPayload == undefined) {
        return undefined;
      }

      const model: RobotModelSeries = {
        color: colors[index % colors.length] ?? fallbackColor,
        id: robotId,
        label: getRobotInfoName(latestPayload, "das_gripper"),
        points,
        robotId,
        topic: poseTopicName ?? topicName ?? config.topicPath,
      };
      if (latestModelMessage != undefined) {
        model.latestMessage = latestModelMessage;
      }
      if (magneticEncoderValue != undefined) {
        model.magneticEncoderValue = magneticEncoderValue;
      }
      return model;
    })
    .filter((item): item is RobotModelSeries => item != undefined);
}

function buildMessagesByTopicFromBlocks(
  topicNames: readonly string[],
  blocks: ReturnType<typeof useBlocksSubscriptions>,
): Record<string, readonly MessageEvent[]> {
  const messagesByTopic: Record<string, MessageEvent[]> = {};
  for (const topicName of topicNames) {
    messagesByTopic[topicName] = [];
  }

  for (const block of blocks) {
    if (!block) {
      continue;
    }
    for (const topicName of topicNames) {
      const blockMessages = block[topicName];
      if (blockMessages && blockMessages.length > 0) {
        messagesByTopic[topicName]!.push(...blockMessages);
      }
    }
  }

  return messagesByTopic;
}

function mergePreloadedAndPlaybackMessagesByTopic({
  topicNames,
  preloadedMessagesByTopic,
  playbackMessagesByTopic,
}: {
  topicNames: readonly string[];
  preloadedMessagesByTopic: Record<string, readonly MessageEvent[]>;
  playbackMessagesByTopic: Record<string, readonly MessageEvent[]>;
}): Record<string, readonly MessageEvent[]> {
  const messagesByTopic: Record<string, readonly MessageEvent[]> = {};
  for (const topicName of topicNames) {
    const preloadedMessages = preloadedMessagesByTopic[topicName] ?? [];
    messagesByTopic[topicName] =
      preloadedMessages.length > 0 ? preloadedMessages : (playbackMessagesByTopic[topicName] ?? []);
  }
  return messagesByTopic;
}

function getImageMimeType(format: unknown): string | undefined {
  if (typeof format !== "string" || format.length === 0) {
    return undefined;
  }
  const normalized = format.toLowerCase();
  if (normalized === "jpeg" || normalized === "jpg") {
    return "image/jpeg";
  }
  if (normalized === "png") {
    return "image/png";
  }
  if (normalized === "webp") {
    return "image/webp";
  }
  if (normalized === "gif") {
    return "image/gif";
  }
  if (normalized === "bmp") {
    return "image/bmp";
  }
  if (normalized.startsWith("image/")) {
    return normalized;
  }
  return undefined;
}

function formatTriplet(value: Vector3): string {
  return [value.x, value.y, value.z].map((item) => item.toFixed(3)).join(", ");
}

function buildImageSummaryEntries(message: Record<string, unknown>): SummaryEntry[] {
  const frameId =
    typeof message.frame_id === "string" && message.frame_id.length > 0
      ? message.frame_id
      : "Unavailable";
  const format =
    typeof message.format === "string" && message.format.length > 0 ? message.format : "Unavailable";
  const payloadBytes = getByteLength(message.data);

  return [
    { key: "frame", label: "Frame", value: frameId },
    { key: "format", label: "Format", value: format },
    {
      key: "payload",
      label: "Payload",
      value: payloadBytes != undefined ? `${payloadBytes} bytes` : "Unavailable",
    },
  ];
}

function buildCameraCalibrationSummary(message: Record<string, unknown>): SummaryEntry[] {
  const width = message.width;
  const height = message.height;
  const distortionModel = message.distortion_model;
  const intrinsics = getNumericArray(message.K);

  return [
    {
      key: "resolution",
      label: "resolution",
      value:
        isFiniteNumber(width) && isFiniteNumber(height) && width > 0 && height > 0
          ? `${width} x ${height}`
          : "Unavailable",
    },
    {
      key: "distortion",
      label: "distortion",
      value:
        typeof distortionModel === "string" && distortionModel.length > 0
          ? distortionModel
          : "Unavailable",
    },
    {
      key: "intrinsics",
      label: "intrinsics",
      value:
        intrinsics &&
        isFiniteNumber(intrinsics[0]) &&
        isFiniteNumber(intrinsics[4]) &&
        isFiniteNumber(intrinsics[2]) &&
        isFiniteNumber(intrinsics[5])
          ? `fx=${intrinsics[0].toFixed(1)}, fy=${intrinsics[4].toFixed(1)}, cx=${intrinsics[2].toFixed(1)}, cy=${intrinsics[5].toFixed(1)}`
          : "Unavailable",
    },
  ];
}

function buildImuSummary(message: Record<string, unknown>): SummaryEntry[] {
  const angularVelocity = getVector3(message.angular_velocity);
  const linearAcceleration = getVector3(message.linear_acceleration);

  return [
    {
      key: "angular_velocity",
      label: "angular_velocity",
      value: angularVelocity ? formatTriplet(angularVelocity) : "Unavailable",
    },
    {
      key: "linear_acceleration",
      label: "linear_acceleration",
      value: linearAcceleration ? formatTriplet(linearAcceleration) : "Unavailable",
    },
  ];
}

function buildMagneticEncoderSummary(message: Record<string, unknown>): SummaryEntry[] {
  const value = message.value;
  const header = isRecord(message.header) ? message.header : undefined;
  const sequenceNumber = header?.sequence_num;

  return [
    {
      key: "value",
      label: "value",
      value: isFiniteNumber(value) ? value.toFixed(6) : "Unavailable",
    },
    {
      key: "sequence_num",
      label: "sequence_num",
      value:
        typeof sequenceNumber === "number" ||
        typeof sequenceNumber === "string" ||
        typeof sequenceNumber === "bigint"
          ? String(sequenceNumber)
          : "Unavailable",
    },
  ];
}

function buildRobotInfoSummary(message: Record<string, unknown>): SummaryEntry[] {
  const robotName = message.robot_name;
  const baseLink = isRecord(message.base_link) ? message.base_link : undefined;
  const baseLinkName = baseLink?.name;
  const baseLinkTransform = isRecord(baseLink?.transform) ? baseLink.transform : undefined;
  const baseLinkPosition = getVector3(baseLinkTransform?.position);

  return [
    {
      key: "robot_name",
      label: "robot_name",
      value: typeof robotName === "string" && robotName.length > 0 ? robotName : "Unavailable",
    },
    {
      key: "base_link",
      label: "base_link",
      value:
        typeof baseLinkName === "string" && baseLinkName.length > 0 ? baseLinkName : "Unavailable",
    },
    {
      key: "base_position",
      label: "base_position",
      value: baseLinkPosition ? formatTriplet(baseLinkPosition) : "Unavailable",
    },
  ];
}

function buildSystemInfoSummary(message: Record<string, unknown>): SummaryEntry[] {
  const pid = message.pid;
  const cpuPercent = message.cpu_percent;
  const memoryPercent = message.memory_percent;
  const rssKb = message.rss_kb;

  return [
    {
      key: "pid",
      label: "pid",
      value: typeof pid === "string" && pid.length > 0 ? pid : "Unavailable",
    },
    {
      key: "cpu_percent",
      label: "cpu_percent",
      value: isFiniteNumber(cpuPercent) ? `${cpuPercent.toFixed(3)}%` : "Unavailable",
    },
    {
      key: "memory_percent",
      label: "memory_percent",
      value:
        isFiniteNumber(memoryPercent) || typeof memoryPercent === "string"
          ? `${Number(memoryPercent).toFixed(3)}%`
          : "Unavailable",
    },
    {
      key: "rss_kb",
      label: "rss_kb",
      value: typeof rssKb === "string" && rssKb.length > 0 ? `${rssKb} KB` : "Unavailable",
    },
  ];
}

function buildStatusSummaryEntries(summaryKind: SummaryKind, message: Record<string, unknown>): SummaryEntry[] {
  switch (summaryKind) {
    case "cameraCalibration":
      return buildCameraCalibrationSummary(message);
    case "imu":
      return buildImuSummary(message);
    case "magneticEncoder":
      return buildMagneticEncoderSummary(message);
    case "robotInfo":
      return buildRobotInfoSummary(message);
    case "systemInfo":
      return buildSystemInfoSummary(message);
  }
}

function sanitizePayload(payload: unknown): unknown {
  if (payload == undefined) {
    return payload;
  }
  if (typeof payload === "bigint") {
    return payload.toString();
  }
  if (payload instanceof Uint8Array) {
    return Array.from(payload).slice(0, 48);
  }
  if (ArrayBuffer.isView(payload)) {
    return Array.from(new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength)).slice(0, 48);
  }
  if (payload instanceof ArrayBuffer) {
    return Array.from(new Uint8Array(payload)).slice(0, 48);
  }
  if (Array.isArray(payload)) {
    return payload.map((item) => sanitizePayload(item));
  }
  if (isRecord(payload)) {
    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
      next[key] = key === "data" ? `[binary:${getByteLength(value) ?? 0}]` : sanitizePayload(value);
    }
    return next;
  }
  return payload;
}

function serializePayload(payload: Record<string, unknown> | undefined): string {
  if (!payload) {
    return "Waiting for next message…";
  }
  return JSON.stringify(sanitizePayload(payload), null, 2) ?? "Waiting for next message…";
}

function getTopicTone({
  topicHealthIssue,
  hasData,
}: {
  topicHealthIssue?: TopicHealthIssue;
  hasData: boolean;
}): TopicTone {
  if (topicHealthIssue) {
    return "warning";
  }
  return hasData ? "live" : "waiting";
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function useReferenceMonitorAssets(): void {
  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    for (const href of REFERENCE_MONITOR_ASSETS) {
      const existing = document.head.querySelector(`link[data-genrobot-asset="${href}"]`);
      if (existing) {
        continue;
      }
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.crossOrigin = "anonymous";
      link.setAttribute("data-genrobot-asset", href);
      document.head.appendChild(link);
    }
  }, []);
}

function useCompressedImageObjectUrl(payload: Record<string, unknown> | undefined): string | undefined {
  const [objectUrl, setObjectUrl] = useState<string | undefined>();

  useEffect(() => {
    const bytes = getBinaryData(payload?.data);
    const mimeType = getImageMimeType(payload?.format);
    if (!bytes || !mimeType) {
      setObjectUrl(undefined);
      return;
    }
    const blobBytes = new Uint8Array(bytes);
    const nextObjectUrl = createImageObjectUrl(new Blob([blobBytes], { type: mimeType }));
    setObjectUrl(nextObjectUrl);
    return () => {
      revokeImageObjectUrl(nextObjectUrl);
    };
  }, [payload]);

  return objectUrl;
}

function ImagePreview({
  alt,
  payload,
  className,
}: {
  alt: string;
  payload: Record<string, unknown> | undefined;
  className: string;
}): React.JSX.Element | null {
  const objectUrl = useCompressedImageObjectUrl(payload);
  if (!objectUrl) {
    return null;
  }
  return <img alt={alt} className={className} src={objectUrl} />;
}

function renderMoreIcon(): React.JSX.Element {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24">
      <path
        fill="currentColor"
        d="M12 16a2 2 0 0 1 2 2a2 2 0 0 1-2 2a2 2 0 0 1-2-2a2 2 0 0 1 2-2m0-6a2 2 0 0 1 2 2a2 2 0 0 1-2 2a2 2 0 0 1-2-2a2 2 0 0 1 2-2m0-6a2 2 0 0 1 2 2a2 2 0 0 1-2 2a2 2 0 0 1-2-2a2 2 0 0 1 2-2"
      />
    </svg>
  );
}

function renderDropdownIcon(className: string): React.JSX.Element {
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" className={className} strokeWidth="4" strokeLinecap="butt" strokeLinejoin="miter">
      <path d="M39.6 17.443 24.043 33 8.487 17.443" />
    </svg>
  );
}

type TargetToolIconName =
  | "arrows-alt"
  | "bars"
  | "crosshairs"
  | "cube"
  | "hand"
  | "rotate"
  | "ruler";

function TargetToolIcon({ name }: { name: TargetToolIconName }): React.JSX.Element {
  switch (name) {
    case "cube":
      return (
        <svg data-testid="teleop-icon-cube" viewBox="0 0 24 24" aria-hidden="true" role="img">
          <path fill="currentColor" d="M12 2 3.5 6.5v11L12 22l8.5-4.5v-11L12 2Zm0 2.2 5.7 3L12 10.2l-5.7-3L12 4.2Zm-6.5 4.6 5.5 2.9v7.4l-5.5-2.9V8.8Zm7.5 10.3v-7.4l5.5-2.9v7.4L13 19.1Z" />
        </svg>
      );
    case "bars":
      return (
        <svg data-testid="teleop-icon-bars" viewBox="0 0 24 24" aria-hidden="true" role="img">
          <path fill="currentColor" d="M4 6.2h16v2H4v-2Zm0 4.8h16v2H4v-2Zm0 4.8h16v2H4v-2Z" />
        </svg>
      );
    case "hand":
      return (
        <svg data-testid="teleop-icon-hand" viewBox="0 0 24 24" aria-hidden="true" role="img">
          <path fill="currentColor" d="M8.2 11.6V4.8a1.2 1.2 0 0 1 2.4 0v5.7h.7V3.9a1.2 1.2 0 0 1 2.4 0v6.6h.7V5.2a1.2 1.2 0 0 1 2.4 0v6h.7V8.6a1.2 1.2 0 0 1 2.4 0v5.5c0 4.3-2.8 7-6.8 7h-1.4c-2.5 0-4.2-.9-5.5-2.8L3.8 14.7a1.3 1.3 0 0 1 .3-1.8 1.4 1.4 0 0 1 1.9.2l2.2 2.3v-3.8Z" />
        </svg>
      );
    case "ruler":
      return (
        <svg data-testid="teleop-icon-ruler" viewBox="0 0 24 24" aria-hidden="true" role="img">
          <path fill="currentColor" d="M3.3 15.7 15.7 3.3l5 5L8.3 20.7l-5-5Zm3.4.3 1.3 1.3 1.2-1.2-1.3-1.3 1.5-1.5 2.1 2.1 1.2-1.2-2.1-2.1 1.5-1.5 1.3 1.3 1.2-1.2-1.3-1.3 1.5-1.5 2.1 2.1 1.2-1.2-2.1-2.1-.4-.4-10 10Z" />
        </svg>
      );
    case "rotate":
      return (
        <svg data-testid="teleop-icon-rotate" viewBox="0 0 24 24" aria-hidden="true" role="img">
          <path fill="currentColor" d="M17.7 6.3A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.8-4.2L13 11h8V3l-3.3 3.3Z" />
        </svg>
      );
    case "crosshairs":
      return (
        <svg data-testid="teleop-icon-crosshairs" viewBox="0 0 24 24" aria-hidden="true" role="img">
          <path fill="currentColor" d="M13 2.1v2.1A8 8 0 0 1 19.8 11h2.1v2h-2.1A8 8 0 0 1 13 19.8v2.1h-2v-2.1A8 8 0 0 1 4.2 13H2.1v-2h2.1A8 8 0 0 1 11 4.2V2.1h2ZM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 3.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6Z" />
        </svg>
      );
    case "arrows-alt":
      return (
        <svg data-testid="teleop-icon-arrows-alt" viewBox="0 0 24 24" aria-hidden="true" role="img">
          <path fill="currentColor" d="M11 3h2v6h3l-4 4-4-4h3V3Zm2 18h-2v-6H8l4-4 4 4h-3v6ZM3 11h6V8l4 4-4 4v-3H3v-2Zm18 2h-6v3l-4-4 4-4v3h6v2Z" />
        </svg>
      );
  }
}

function SplitTrigger({
  direction,
  className,
  iconWrapperClassName,
  iconClassName,
}: {
  direction: "vertical" | "horizontal";
  className: string;
  iconWrapperClassName: string;
  iconClassName: string;
}): React.JSX.Element {
  return (
    <div className={direction === "vertical" ? `arco-split-trigger arco-split-trigger-vertical ${className}` : `arco-split-trigger arco-split-trigger-horizontal ${className}`}>
      <div className={`arco-split-trigger-icon-wrapper ${iconWrapperClassName}`}>
        <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" className={`arco-icon ${direction === "vertical" ? "arco-icon-drag-dot-vertical" : "arco-icon-drag-dot"} arco-split-trigger-icon ${iconClassName}`} strokeWidth="4" strokeLinecap="butt" strokeLinejoin="miter">
          {direction === "vertical" ? (
            <>
              <path d="M17 8h2v2h-2V8ZM17 23h2v2h-2v-2ZM17 38h2v2h-2v-2ZM29 8h2v2h-2V8ZM29 23h2v2h-2v-2ZM29 38h2v2h-2v-2Z" fill="currentColor" stroke="none" />
              <path d="M17 8h2v2h-2V8ZM17 23h2v2h-2v-2ZM17 38h2v2h-2v-2ZM29 8h2v2h-2V8ZM29 23h2v2h-2v-2ZM29 38h2v2h-2v-2Z" />
            </>
          ) : (
            <>
              <path d="M40 17v2h-2v-2h2ZM25 17v2h-2v-2h2ZM10 17v2H8v-2h2ZM40 29v2h-2v-2h2ZM25 29v2h-2v-2h2ZM10 29v2H8v-2h2Z" fill="currentColor" stroke="none" />
              <path d="M40 17v2h-2v-2h2ZM25 17v2h-2v-2h2ZM10 17v2H8v-2h2ZM40 29v2h-2v-2h2ZM25 29v2h-2v-2h2ZM10 29v2H8v-2h2Z" />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}

type StatsPanelState = {
  max: number;
  min: number;
};

function getCanvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | undefined {
  try {
    return canvas.getContext("2d") ?? undefined;
  } catch {
    return undefined;
  }
}

function initializeStatsCanvas(
  canvas: HTMLCanvasElement,
  label: string,
  foreground: string,
  background: string,
): CanvasRenderingContext2D | undefined {
  const pixelRatio = Math.round(window.devicePixelRatio || 1);
  const width = 80 * pixelRatio;
  const height = 48 * pixelRatio;
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = "80px";
  canvas.style.height = "48px";

  const context = getCanvasContext(canvas);
  if (!context) {
    return undefined;
  }

  const topPadding = 2 * pixelRatio;
  const leftPadding = 3 * pixelRatio;
  const graphTop = 15 * pixelRatio;
  const graphLeft = 3 * pixelRatio;
  const graphWidth = 74 * pixelRatio;
  const graphHeight = 30 * pixelRatio;
  context.font = `bold ${9 * pixelRatio}px Helvetica,Arial,sans-serif`;
  context.textBaseline = "top";
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  context.fillStyle = foreground;
  context.fillText(label, leftPadding, topPadding);
  context.fillRect(graphLeft, graphTop, graphWidth, graphHeight);
  context.fillStyle = background;
  context.globalAlpha = 0.9;
  context.fillRect(graphLeft, graphTop, graphWidth, graphHeight);
  context.globalAlpha = 1;
  return context;
}

function updateStatsCanvas({
  canvas,
  context,
  foreground,
  background,
  label,
  state,
  value,
  maxValue,
}: {
  background: string;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  foreground: string;
  label: string;
  maxValue: number;
  state: StatsPanelState;
  value: number;
}): void {
  const pixelRatio = canvas.width / 80 || 1;
  const roundedValue = Math.round(value);
  state.min = Math.min(state.min, roundedValue);
  state.max = Math.max(state.max, roundedValue);

  const topHeight = 15 * pixelRatio;
  const leftPadding = 3 * pixelRatio;
  const topPadding = 2 * pixelRatio;
  const graphTop = 15 * pixelRatio;
  const graphLeft = 3 * pixelRatio;
  const graphWidth = 74 * pixelRatio;
  const graphHeight = 30 * pixelRatio;
  const shift = pixelRatio;

  context.fillStyle = background;
  context.globalAlpha = 1;
  context.fillRect(0, 0, canvas.width, topHeight);
  context.fillStyle = foreground;
  context.fillText(
    `${roundedValue} ${label} (${Math.round(state.min)}-${Math.round(state.max)})`,
    leftPadding,
    topPadding,
  );
  context.drawImage(
    canvas,
    graphLeft + shift,
    graphTop,
    graphWidth - shift,
    graphHeight,
    graphLeft,
    graphTop,
    graphWidth - shift,
    graphHeight,
  );
  context.fillRect(graphLeft + graphWidth - shift, graphTop, shift, graphHeight);
  context.fillStyle = background;
  context.globalAlpha = 0.9;
  context.fillRect(
    graphLeft + graphWidth - shift,
    graphTop,
    shift,
    Math.round((1 - Math.min(value / maxValue, 1)) * graphHeight),
  );
  context.globalAlpha = 1;
}

function TargetStatsPanel({ className }: { className: string }): React.JSX.Element {
  const [activePanel, setActivePanel] = useState(0);
  const fpsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const msCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mbCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const fpsCanvas = fpsCanvasRef.current;
    const msCanvas = msCanvasRef.current;
    const mbCanvas = mbCanvasRef.current;
    if (!fpsCanvas || !msCanvas || !mbCanvas || typeof window === "undefined") {
      return;
    }

    const fpsContext = initializeStatsCanvas(fpsCanvas, "FPS", "#0ff", "#002");
    const msContext = initializeStatsCanvas(msCanvas, "MS", "#0f0", "#020");
    const mbContext = initializeStatsCanvas(mbCanvas, "MB", "#f08", "#201");
    if (!fpsContext || !msContext) {
      return;
    }

    const fpsState: StatsPanelState = { min: Infinity, max: 0 };
    const msState: StatsPanelState = { min: Infinity, max: 0 };
    const mbState: StatsPanelState = { min: Infinity, max: 0 };
    let frameCount = 0;
    let frameStart = performance.now();
    let secondStart = frameStart;
    let frameId = 0;

    const render = () => {
      frameId = window.requestAnimationFrame(render);
      const now = performance.now();
      updateStatsCanvas({
        background: "#020",
        canvas: msCanvas,
        context: msContext,
        foreground: "#0f0",
        label: "MS",
        maxValue: 200,
        state: msState,
        value: now - frameStart,
      });
      frameStart = now;
      frameCount++;

      if (now >= secondStart + 1000) {
        updateStatsCanvas({
          background: "#002",
          canvas: fpsCanvas,
          context: fpsContext,
          foreground: "#0ff",
          label: "FPS",
          maxValue: 100,
          state: fpsState,
          value: (frameCount * 1000) / (now - secondStart),
        });
        secondStart = now;
        frameCount = 0;

        const memory = (performance as Performance & {
          memory?: { jsHeapSizeLimit: number; usedJSHeapSize: number };
        }).memory;
        if (mbContext && memory) {
          updateStatsCanvas({
            background: "#201",
            canvas: mbCanvas,
            context: mbContext,
            foreground: "#f08",
            label: "MB",
            maxValue: memory.jsHeapSizeLimit / 1048576,
            state: mbState,
            value: memory.usedJSHeapSize / 1048576,
          });
        }
      }
    };
    render();

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div
      className={className}
      onClick={(event) => {
        event.preventDefault();
        setActivePanel((current) => (current + 1) % 3);
      }}
    >
      <canvas
        ref={fpsCanvasRef}
        title="FPS"
        width={160}
        height={96}
        style={{ width: 80, height: 48, display: activePanel === 0 ? "block" : "none" }}
      />
      <canvas
        ref={msCanvasRef}
        title="MS"
        width={160}
        height={96}
        style={{ width: 80, height: 48, display: activePanel === 1 ? "block" : "none" }}
      />
      <canvas
        ref={mbCanvasRef}
        title="MB"
        width={160}
        height={96}
        style={{ width: 80, height: 48, display: activePanel === 2 ? "block" : "none" }}
      />
    </div>
  );
}

function ExternalTeleopMonitorPanel({
  config,
  saveConfig: _saveConfig,
}: ExternalTeleopMonitorPanelProps): React.JSX.Element {
  const { classes, cx } = useStyles();
  const { openSiblingPanel } = usePanelContext();
  const { topics, datatypes } = useDataSourceInfo();
  const topicStats = useMessagePipeline(selectTopicStats);
  const currentTime = useMessagePipeline(selectCurrentTime);
  const [gridScaleMeters, setGridScaleMeters] = useState<number>(10);
  const [resetViewToken, setResetViewToken] = useState<number>(0);
  const [toolbarState, setToolbarState] = useState<SceneToolbarState>({
    showModel: true,
    showList: false,
    showHandTopics: true,
    measureMode: false,
    followDevice: false,
    showAxes: false,
  });

  useReferenceMonitorAssets();

  const allTopicConfigs = useMemo(
    () => [
      config.fixedCamera,
      config.egoView,
      config.objectPose,
      config.endEffectorPose,
      ...config.robot0Status.cards,
      ...config.robot1Status.cards,
    ],
    [config],
  );

  const topicNames = useMemo(
    () =>
      allTopicConfigs
        .flatMap((item) => {
          const topicName = parseMessagePath(item.topicPath)?.topicName;
          return topicName ? [topicName] : [];
        })
        .filter((topicName, index, values) => values.indexOf(topicName) === index),
    [allTopicConfigs],
  );
  const poseTopicNames = useMemo(
    () =>
      [config.objectPose, config.endEffectorPose]
        .flatMap((item) => {
          const topicName = parseMessagePath(item.topicPath)?.topicName;
          return topicName ? [topicName] : [];
        })
        .filter((topicName, index, values) => values.indexOf(topicName) === index),
    [config.endEffectorPose, config.objectPose],
  );
  const statusCardConfigs = useMemo(
    () => [...config.robot0Status.cards, ...config.robot1Status.cards],
    [config.robot0Status.cards, config.robot1Status.cards],
  );
  const robotInfoConfigs = useMemo(
    () => statusCardConfigs.filter((card) => card.summaryKind === "robotInfo"),
    [statusCardConfigs],
  );
  const magneticEncoderConfigs = useMemo(
    () => statusCardConfigs.filter((card) => card.summaryKind === "magneticEncoder"),
    [statusCardConfigs],
  );
  const robotInfoTopicNames = useMemo(
    () =>
      robotInfoConfigs
        .flatMap((item) => {
          const topicName = parseMessagePath(item.topicPath)?.topicName;
          return topicName ? [topicName] : [];
        })
        .filter((topicName, index, values) => values.indexOf(topicName) === index),
    [robotInfoConfigs],
  );
  const trajectorySubscriptions = useMemo<SubscribePayload[]>(
    () => poseTopicNames.map((topic) => ({ topic, preloadType: "full" })),
    [poseTopicNames],
  );
  const robotInfoSubscriptions = useMemo<SubscribePayload[]>(
    () => robotInfoTopicNames.map((topic) => ({ topic, preloadType: "full" })),
    [robotInfoTopicNames],
  );

  const topicsByName = useMemo(() => new Map(topics.map((topic) => [topic.name, topic])), [topics]);
  const messagesByTopic = useMessagesByTopic({ topics: topicNames, historySize: 1 });
  const trajectoryMessagesByTopic = useMessagesByTopic({
    topics: trajectorySubscriptions,
    historySize: TRAJECTORY_HISTORY_SIZE,
  });
  const robotInfoMessagesByTopic = useMessagesByTopic({
    topics: robotInfoSubscriptions,
    historySize: TRAJECTORY_HISTORY_SIZE,
  });
  const trajectoryBlocks = useBlocksSubscriptions(trajectorySubscriptions);
  const robotInfoBlocks = useBlocksSubscriptions(robotInfoSubscriptions);

  const resolveTopicHealthIssue = useCallback(
    (topicPath: string, expectedSchemaName?: string): TopicHealthIssue | undefined => {
      if (topicPath.length === 0) {
        return undefined;
      }
      const topicName = parseMessagePath(topicPath)?.topicName;
      return getTopicHealthIssue({
        topicName,
        topic: topicName ? topicsByName.get(topicName) : undefined,
        expectedSchemaName,
        datatypes,
        topicStats,
      });
    },
    [datatypes, topicStats, topicsByName],
  );

  const imageStates = useMemo<ResolvedImageState[]>(
    () =>
      [config.fixedCamera, config.egoView].map((stream) => {
        const topicName = parseMessagePath(stream.topicPath)?.topicName;
        const latestMessage = topicName ? getLatestMessage(messagesByTopic[topicName]) : undefined;
        const payload = isRecord(latestMessage?.message) ? latestMessage.message : undefined;
        return {
          ...stream,
          topicName,
          topicHealthIssue: resolveTopicHealthIssue(stream.topicPath, stream.expectedSchemaName),
          payload,
          summaryEntries: payload ? buildImageSummaryEntries(payload) : [],
        };
      }),
    [config.egoView, config.fixedCamera, messagesByTopic, resolveTopicHealthIssue],
  );

  const poseStates = useMemo<ResolvedPoseState[]>(
    () =>
      [config.objectPose, config.endEffectorPose].map((poseCard) => {
        const topicName = parseMessagePath(poseCard.topicPath)?.topicName;
        const latestMessage = topicName ? getLatestMessage(messagesByTopic[topicName]) : undefined;
        const payload = isRecord(latestMessage?.message) ? latestMessage.message : undefined;
        const pose = isRecord(payload?.pose) ? payload.pose : undefined;
        return {
          ...poseCard,
          topicName,
          topicHealthIssue: resolveTopicHealthIssue(poseCard.topicPath, poseCard.expectedSchemaName),
          payload,
          position: getVector3(pose?.position),
          orientation: getQuaternion(pose?.orientation),
          receiveTime: latestMessage?.receiveTime,
        };
      }),
    [config.endEffectorPose, config.objectPose, messagesByTopic, resolveTopicHealthIssue],
  );

  const statusGroups = useMemo<ResolvedStatusGroupState[]>(
    () =>
      [config.robot0Status, config.robot1Status].map((group) => ({
        title: group.title,
        cards: group.cards.map((card) => {
          const topicName = parseMessagePath(card.topicPath)?.topicName;
          const latestMessage = topicName ? getLatestMessage(messagesByTopic[topicName]) : undefined;
          const payload = isRecord(latestMessage?.message) ? latestMessage.message : undefined;
          return {
            ...card,
            topicName,
            topicHealthIssue: resolveTopicHealthIssue(card.topicPath, card.expectedSchemaName),
            payload,
            summaryEntries: payload ? buildStatusSummaryEntries(card.summaryKind, payload) : [],
          };
        }),
      })),
    [config.robot0Status, config.robot1Status, messagesByTopic, resolveTopicHealthIssue],
  );

  const preloadedTrajectoryMessagesByTopic = useMemo(
    () => buildMessagesByTopicFromBlocks(poseTopicNames, trajectoryBlocks),
    [poseTopicNames, trajectoryBlocks],
  );
  const trajectorySourceMessagesByTopic = useMemo(
    () =>
      mergePreloadedAndPlaybackMessagesByTopic({
        topicNames: poseTopicNames,
        preloadedMessagesByTopic: preloadedTrajectoryMessagesByTopic,
        playbackMessagesByTopic: trajectoryMessagesByTopic,
      }),
    [poseTopicNames, preloadedTrajectoryMessagesByTopic, trajectoryMessagesByTopic],
  );
  const trajectorySeries = useMemo(
    () => buildTrajectorySeries([config.objectPose, config.endEffectorPose], trajectorySourceMessagesByTopic),
    [config.endEffectorPose, config.objectPose, trajectorySourceMessagesByTopic],
  );
  const preloadedRobotInfoMessagesByTopic = useMemo(
    () => buildMessagesByTopicFromBlocks(robotInfoTopicNames, robotInfoBlocks),
    [robotInfoBlocks, robotInfoTopicNames],
  );
  const robotInfoSourceMessagesByTopic = useMemo(
    () =>
      mergePreloadedAndPlaybackMessagesByTopic({
        topicNames: robotInfoTopicNames,
        preloadedMessagesByTopic: preloadedRobotInfoMessagesByTopic,
        playbackMessagesByTopic: robotInfoMessagesByTopic,
      }),
    [preloadedRobotInfoMessagesByTopic, robotInfoMessagesByTopic, robotInfoTopicNames],
  );
  const robotModelSeries = useMemo(
    () =>
      buildRobotModelSeries({
        magneticEncoderConfigs,
        messagesByTopic: {
          ...messagesByTopic,
          ...trajectorySourceMessagesByTopic,
          ...robotInfoSourceMessagesByTopic,
        },
        poseConfigs: [config.endEffectorPose],
        robotInfoConfigs,
      }),
    [
      config.endEffectorPose,
      magneticEncoderConfigs,
      messagesByTopic,
      robotInfoConfigs,
      robotInfoSourceMessagesByTopic,
      trajectorySourceMessagesByTopic,
    ],
  );
  const currentTimeSec = useMemo(() => timeToSec(currentTime), [currentTime]);

  const objectPoseState = poseStates.find((poseCard) => poseCard.title === "Object Pose");
  const endEffectorPoseState = poseStates.find((poseCard) => poseCard.title === "End-Effector Pose");
  const magneticEncoderState = statusGroups
    .flatMap((group) => group.cards)
    .find((card) => card.title === "Robot0 Magnetic Encoder");
  const imuState = statusGroups
    .flatMap((group) => group.cards)
    .find((card) => card.title === "Robot0 IMU");

  const openRawPayload = useCallback(
    ({
      topicName,
      expectedSchemaName,
      title,
    }: {
      topicName?: string;
      expectedSchemaName?: string;
      title: string;
    }) => {
      if (!topicName) {
        return;
      }
      openSiblingPanel({
        panelType: "RawMessages",
        updateIfExists: true,
        siblingConfigCreator: (previousConfig) => ({
          ...previousConfig,
          topicPath: topicName,
          expectedSchemaName,
          lichtblickPanelTitle: title,
        }),
      });
    },
    [openSiblingPanel],
  );

  const handleSliderChange = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.height <= 0) {
        return;
      }
      const ratio = clampNumber(1 - (event.clientY - rect.top) / rect.height, 0, 1);
      const nextValue = Math.round(SLIDER_MIN + ratio * (SLIDER_MAX - SLIDER_MIN));
      setGridScaleMeters(clampNumber(nextValue, SLIDER_MIN, SLIDER_MAX));
    },
    [],
  );

  const hasAnyConfiguredTopics = allTopicConfigs.some((item) => item.topicPath.length > 0);
  const magneticEncoderTone = getTopicTone({
    topicHealthIssue: magneticEncoderState?.topicHealthIssue,
    hasData: (magneticEncoderState?.summaryEntries.length ?? 0) > 0,
  });
  const imuTone = getTopicTone({
    topicHealthIssue: imuState?.topicHealthIssue,
    hasData: (imuState?.summaryEntries.length ?? 0) > 0,
  });

  const sliderPercent = ((gridScaleMeters - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
  const sliderBarTop = 100 - sliderPercent;

  if (!hasAnyConfiguredTopics) {
    return (
      <>
        <PanelToolbar />
        <EmptyState>No teleop monitor topics configured.</EmptyState>
      </>
    );
  }

  const renderStatusChip = (tone: TopicTone) => {
    const text = tone === "live" ? "Live" : tone === "waiting" ? "Waiting" : "Issue";
    return (
      <span
        className={cx(
          classes.statusChip,
          tone === "live"
            ? classes.statusChipLive
            : tone === "waiting"
              ? classes.statusChipWaiting
              : classes.statusChipWarning,
        )}
      >
        <span
          className={cx(
            classes.statusLamp,
            tone === "live"
              ? classes.statusLampLive
              : tone === "waiting"
                ? classes.statusLampWaiting
                : classes.statusLampWarning,
          )}
        />
        {text}
      </span>
    );
  };

  const renderVideoMetaTiles = (entries: SummaryEntry[]) => (
    <div className={classes.metaTileGrid}>
      {entries.map((entry) => (
        <div key={entry.key} className={classes.metaTile}>
          <Typography variant="caption" className={classes.metaLabel}>
            {entry.label}
          </Typography>
          <Typography variant="body2" className={classes.metaValue}>
            {entry.value}
          </Typography>
        </div>
      ))}
    </div>
  );

  const renderTextSummaryRows = (entries: SummaryEntry[]) => (
    <>
      {entries.map((entry) => (
        <div key={entry.key} className={classes.textPaneSummaryRow}>
          <div className={classes.textPaneSummaryLabel}>{entry.label}</div>
          <div className={classes.textPaneSummaryValue}>{entry.value}</div>
        </div>
      ))}
    </>
  );

  const renderToolbarButton = ({
    title,
    icon,
    active,
    secondary,
    onClick,
  }: {
    title?: string;
    icon: React.JSX.Element;
    active?: boolean;
    secondary?: boolean;
    onClick?: () => void;
  }) => (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cx(
        classes.toolButton,
        secondary === true ? classes.toolButtonSecondary : undefined,
        active === true ? classes.toolButtonActive : undefined,
      )}
    >
      {icon}
    </button>
  );

  return (
    <>
      <PanelToolbar />
      <Divider />
      <Stack className={classes.body} fullHeight padding={2} gap={2}>
        <Stack className={classes.sectionSurface} gap={1.5}>
          <div className={classes.sectionHeader}>
            <div>
              <Typography variant="subtitle2" className={classes.sectionEyebrow}>
                Video Streams
              </Typography>
              <Typography variant="h6" className={classes.sectionLead}>
                Remote Camera Feeds
              </Typography>
            </div>
            <div className={classes.badgeRow}>
              <span className={classes.infoBadge}>{imageStates.length} configured</span>
              <span className={classes.infoBadge}>
                {imageStates.filter((stream) => stream.payload != undefined).length} live
              </span>
            </div>
          </div>

          <div className={classes.videoGrid}>
            {imageStates.map((stream) => {
              const tone = getTopicTone({
                topicHealthIssue: stream.topicHealthIssue,
                hasData: stream.payload != undefined,
              });
              return (
                <Stack key={stream.title} className={classes.videoCard} gap={1.25}>
                  <div className={classes.panelHeader}>
                    <Stack gap={0.25}>
                      <Typography variant="subtitle2" className={classes.panelTitle}>
                        {stream.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" className={classes.topicName}>
                        {stream.topicName ?? stream.topicPath}
                      </Typography>
                    </Stack>
                    {renderStatusChip(tone)}
                  </div>

                  {stream.topicHealthIssue ? (
                    <Typography variant="body2" className={classes.issueText}>
                      {stream.topicHealthIssue.message}
                    </Typography>
                  ) : stream.payload ? (
                    <ImagePreview alt={`${stream.title} preview`} payload={stream.payload} className={classes.videoFrame} />
                  ) : (
                    <Typography variant="body2" className={classes.emptyText}>
                      Waiting for next frame…
                    </Typography>
                  )}

                  {stream.summaryEntries.length > 0 && renderVideoMetaTiles(stream.summaryEntries)}

                  <Button
                    size="small"
                    variant="outlined"
                    className={classes.rawButton}
                    aria-label={`Open ${stream.title} raw payload`}
                    onClick={() => {
                      openRawPayload({
                        topicName: stream.topicName,
                        expectedSchemaName: stream.expectedSchemaName,
                        title: stream.rawMessagesTitle ?? `${stream.title} Raw Messages`,
                      });
                    }}
                  >
                    Open raw payload
                  </Button>
                </Stack>
              );
            })}
          </div>
        </Stack>

        <div className={classes.lowerSurface}>
          <div className={cx("arco-split arco-split-horizontal", classes.referenceSplit)}>
            <div className={cx("arco-split-pane arco-split-pane-first", classes.referenceSplitPane)} style={{ flex: LOWER_LEFT_SPLIT_FLEX }}>
              <div className={cx("split-node", classes.splitNode)}>
                <div className={cx("leaf-pane", classes.leafPane)}>
                  <div className={cx("node-content", classes.nodeContent)}>
                    <div className={cx("toolbar-container", classes.toolbarContainer)}>
                      <div className={cx("toolbar", classes.referenceToolbar)}>
                        <div className={classes.toolbarLeading}>
                          <img src={NOTE_ICON_NOTEPAD} alt="" className={classes.iconInnerImage} />
                        </div>
                        <div className={classes.toolbarCenter} />
                        <div className={classes.toolbarTrailing}>
                          <button
                            type="button"
                            className={cx("arco-btn arco-btn-secondary arco-btn-shape-square arco-btn-size-mini arco-btn-status-normal icon-btn", classes.iconButton, classes.iconButtonSecondary)}
                            aria-label="Open workspace raw payload"
                            onClick={() => {
                              openRawPayload({
                                topicName: objectPoseState?.topicName ?? endEffectorPoseState?.topicName,
                                expectedSchemaName: objectPoseState?.expectedSchemaName ?? endEffectorPoseState?.expectedSchemaName,
                                title: "Workspace Pose Raw Messages",
                              });
                            }}
                          >
                            {renderMoreIcon()}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className={cx("content-body content-body--fill-toolbar", classes.contentBody, classes.fillToolbarBody)}>
                      <div className={cx("pane-3d", classes.pane3d)}>
                        <div className={cx("arco-space arco-space-horizontal arco-space-align-center control-panel", classes.controlPanel)}>
                          <div className="arco-space-item" style={{ marginRight: 8 }}>
                            <div className={cx("dashboard-board", classes.dashboardBoard)}>
                              {renderToolbarButton({
                                icon: <TargetToolIcon name="cube" />,
                                onClick: () => {
                                  setToolbarState((current) => ({ ...current, showModel: !current.showModel }));
                                },
                              })}
                            </div>
                          </div>
                          <div className="arco-space-item" style={{ marginRight: 8 }}>
                            {renderToolbarButton({
                              icon: <TargetToolIcon name="bars" />,
                              onClick: () => {
                                setToolbarState((current) => ({ ...current, showList: !current.showList }));
                              },
                            })}
                          </div>
                          <div className="arco-space-item">
                            {renderToolbarButton({
                              title: "Hand tracking topics",
                              icon: <TargetToolIcon name="hand" />,
                              onClick: () => {
                                setToolbarState((current) => ({ ...current, showHandTopics: !current.showHandTopics }));
                              },
                            })}
                          </div>
                        </div>

                        <div className={cx("arco-space arco-space-vertical tool-panel", classes.toolPanel)}>
                          <div className="arco-space-item" style={{ marginBottom: 8 }}>
                            {renderToolbarButton({
                              icon: <TargetToolIcon name="ruler" />,
                              active: toolbarState.measureMode,
                              secondary: true,
                              onClick: () => {
                                setToolbarState((current) => ({ ...current, measureMode: !current.measureMode }));
                              },
                            })}
                          </div>
                          <div className="arco-space-item" style={{ marginBottom: 8 }}>
                            {renderToolbarButton({
                              title: "重置视角（对准场景模型）",
                              icon: <TargetToolIcon name="rotate" />,
                              secondary: true,
                              onClick: () => {
                                setResetViewToken((current) => current + 1);
                                setToolbarState((current) => ({ ...current, followDevice: false, measureMode: false }));
                              },
                            })}
                          </div>
                          <div className="arco-space-item" style={{ marginBottom: 8 }}>
                            {renderToolbarButton({
                              title: "跟随设备",
                              icon: <TargetToolIcon name="crosshairs" />,
                              active: toolbarState.followDevice,
                              secondary: true,
                              onClick: () => {
                                setToolbarState((current) => ({ ...current, followDevice: !current.followDevice }));
                              },
                            })}
                          </div>
                          <div className="arco-space-item">
                            {renderToolbarButton({
                              title: "叠加坐标系：开启时同时显示模型与三轴+名称；关闭时仅显示模型",
                              icon: <TargetToolIcon name="arrows-alt" />,
                              active: toolbarState.showAxes,
                              secondary: true,
                              onClick: () => {
                                setToolbarState((current) => ({ ...current, showAxes: !current.showAxes }));
                              },
                            })}
                          </div>
                        </div>

                        <div className={cx("info-panel", classes.infoPanel)}>
                          <TargetStatsPanel className={classes.infoPanelInner} />
                        </div>

                        <div className={cx("arco-space arco-space-vertical slider-panel", classes.sliderPanel)}>
                          <div className="arco-space-item">
                            <div className={cx("grid-slider-wrapper", classes.gridSliderWrapper)}>
                              <span
                                className={classes.gridUnitLabel}
                                title="双击切换单位 (当前: m)"
                                onDoubleClick={() => {
                                  setGridScaleMeters((current) => (current === 10 ? 5 : 10));
                                }}
                              >
                                m
                              </span>
                              <div className={classes.sliderShell} onClick={handleSliderChange}>
                                <div className={classes.sliderTrack}>
                                  <div className={classes.sliderBar} style={{ bottom: "0%", top: `${sliderBarTop}%` }} />
                                  <div className={classes.sliderTicks}>
                                    {Array.from({ length: SLIDER_TICK_COUNT - 1 }, (_, index) => {
                                      const percent = (((index + 1) / SLIDER_TICK_COUNT) * 100).toFixed(2);
                                      const active = index + 1 <= Math.round((sliderPercent / 100) * (SLIDER_TICK_COUNT - 1));
                                      return (
                                        <div
                                          key={percent}
                                          className={cx(classes.sliderTick, active && classes.sliderTickActive)}
                                          style={{ bottom: `${percent}%` }}
                                        />
                                      );
                                    })}
                                  </div>
                                  <div className={classes.sliderDots}>
                                    <div className={classes.sliderDotWrapper} style={{ bottom: "0%" }}>
                                      <div className={cx(classes.sliderDot, classes.sliderDotActive)} />
                                    </div>
                                    <div className={classes.sliderDotWrapper} style={{ bottom: "100%" }}>
                                      <div className={cx(classes.sliderDot, gridScaleMeters === 10 && classes.sliderDotActive)} />
                                    </div>
                                  </div>
                                  <div className={classes.sliderMarks}>
                                    <div className={classes.sliderMark} style={{ bottom: "0%" }}>
                                      1m
                                    </div>
                                    <div className={classes.sliderMark} style={{ bottom: "100%" }}>
                                      10m
                                    </div>
                                  </div>
                                </div>
                                <div
                                  tabIndex={0}
                                  role="slider"
                                  aria-disabled="false"
                                  aria-valuemax={SLIDER_MAX}
                                  aria-valuemin={SLIDER_MIN}
                                  aria-valuenow={gridScaleMeters}
                                  aria-valuetext={String(gridScaleMeters)}
                                  className={classes.sliderButton}
                                  style={{ bottom: `${sliderPercent}%` }}
                                  onKeyDown={(event) => {
                                    if (event.key === "ArrowUp" || event.key === "ArrowRight") {
                                      event.preventDefault();
                                      setGridScaleMeters((current) => clampNumber(current + 1, SLIDER_MIN, SLIDER_MAX));
                                    }
                                    if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
                                      event.preventDefault();
                                      setGridScaleMeters((current) => clampNumber(current - 1, SLIDER_MIN, SLIDER_MAX));
                                    }
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className={cx("three-d-container", classes.threeDContainer)}>
                          <div className={classes.threeDPanelHost}>
                            <TrajectoryScene
                              currentTimeSec={currentTimeSec}
                              followLatest={toolbarState.followDevice}
                              gridScaleMeters={gridScaleMeters}
                              resetViewToken={resetViewToken}
                              robots={robotModelSeries}
                              series={trajectorySeries}
                              showAxes={toolbarState.showAxes}
                              showModel={toolbarState.showModel}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <SplitTrigger
              direction="vertical"
              className={classes.splitTriggerVertical}
              iconWrapperClassName={classes.splitTriggerIconWrapper}
              iconClassName={classes.splitTriggerIcon}
            />

            <div className={cx("arco-split-pane arco-split-pane-second", classes.referenceSplitPane)} style={{ flex: 1 }}>
              <div className={cx("split-node", classes.splitNode)}>
                <div className={cx("arco-split arco-split-vertical", classes.rightVerticalSplit)}>
                  {[magneticEncoderState, imuState].map((textPaneState, index) => {
                    const isTop = index === 0;
                    const topicLabel = textPaneState?.topicName ?? (isTop ? "/robot0/sensor/magnetic_encoder" : "/robot0/sensor/imu");
                    const tone = isTop ? magneticEncoderTone : imuTone;
                    return (
                      <div key={`${topicLabel}-pane-group`} style={{ display: "contents" }}>
                        <div
                          className={cx(
                            isTop ? "arco-split-pane arco-split-pane-first" : "arco-split-pane arco-split-pane-second",
                            classes.referenceSplitPane,
                          )}
                          style={isTop ? { flex: LOWER_RIGHT_TOP_FLEX } : { flex: 1 }}
                        >
                          <div className={cx("split-node", classes.splitNode)}>
                            <div className={cx("leaf-pane", classes.leafPane)}>
                              <div className={cx("node-content", classes.nodeContent)}>
                                <div className={cx("toolbar-container", classes.toolbarContainer)}>
                                  <div className={cx("toolbar", classes.referenceToolbar)}>
                                    <div className={classes.toolbarLeading}>
                                      <img src={NOTE_ICON_TEXT} alt="" className={classes.iconInnerImage} />
                                    </div>
                                    <div className={classes.toolbarCenter}>
                                      <span className={cx("arco-select-view-single arco-select arco-select-view arco-select-view-size-medium arco-select-view-search", classes.selectShell)} title={topicLabel}>
                                        <input className="arco-select-view-input arco-select-view-input-hidden" placeholder={topicLabel} value={EMPTY_TOPIC} readOnly />
                                        <span className="arco-select-view-value">
                                          <span className={classes.topicSelectLabel}>{topicLabel}</span>
                                        </span>
                                        <span className="arco-select-view-suffix">
                                          <span className="arco-select-view-icon">{renderDropdownIcon(classes.toolbarDropdownIcon)}</span>
                                        </span>
                                      </span>
                                    </div>
                                    <div className={classes.toolbarTrailing}>
                                      <button
                                        type="button"
                                        className={cx("arco-btn arco-btn-secondary arco-btn-shape-square arco-btn-size-mini arco-btn-status-normal icon-btn", classes.iconButton, classes.iconButtonSecondary)}
                                        aria-label={`Open ${topicLabel} raw payload`}
                                        onClick={() => {
                                          openRawPayload({
                                            topicName: textPaneState?.topicName,
                                            expectedSchemaName: textPaneState?.expectedSchemaName,
                                            title: textPaneState?.rawMessagesTitle ?? `${topicLabel} Raw Messages`,
                                          });
                                        }}
                                      >
                                        {renderMoreIcon()}
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                <div className={cx("content-body", classes.contentBody, classes.textPaneBody)}>
                                  <div className={cx("grid-item-body", classes.textPaneInner)}>
                                    {renderStatusChip(tone)}
                                    {textPaneState?.topicHealthIssue ? (
                                      <div className={classes.issueText}>{textPaneState.topicHealthIssue.message}</div>
                                    ) : (textPaneState?.summaryEntries.length ?? 0) > 0 ? (
                                      renderTextSummaryRows(textPaneState?.summaryEntries ?? [])
                                    ) : (
                                      <div className={classes.emptyText}>Waiting for next message…</div>
                                    )}
                                    <pre className={classes.textPaneCode}>{serializePayload(textPaneState?.payload)}</pre>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {isTop ? (
                          <SplitTrigger
                            direction="horizontal"
                            className={classes.splitTriggerHorizontal}
                            iconWrapperClassName={classes.splitTriggerIconWrapper}
                            iconClassName={classes.splitTriggerIcon}
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Stack>
    </>
  );
}

export const defaultConfig: ExternalTeleopMonitorPanelConfig = {
  lichtblickPanelTitle: "Teleop Monitor",
  fixedCamera: {
    title: "Fixed Camera",
    topicPath: "/mvp/camera/fixed/compressed",
    expectedSchemaName: "foxglove.CompressedImage",
    rawMessagesTitle: "Fixed Camera Raw Messages",
  },
  egoView: {
    title: "EgoView",
    topicPath: "/mvp/camera/egoview/compressed",
    expectedSchemaName: "foxglove.CompressedImage",
    rawMessagesTitle: "EgoView Raw Messages",
  },
  objectPose: {
    title: "Object Pose",
    topicPath: "/object/main/pose",
    expectedSchemaName: "foxglove.PoseInFrame",
    rawMessagesTitle: "Object Pose Raw Messages",
  },
  endEffectorPose: {
    title: "End-Effector Pose",
    topicPath: "/robot/eef/pose",
    expectedSchemaName: "foxglove.PoseInFrame",
    rawMessagesTitle: "End-Effector Pose Raw Messages",
  },
  robot0Status: {
    title: "Robot0 Status",
    cards: [
      {
        title: "Fixed Camera Calibration",
        topicPath: "/mvp/camera/fixed/camera_info",
        expectedSchemaName: "foxglove.CameraCalibration",
        rawMessagesTitle: "Fixed Camera Calibration Raw Messages",
        summaryKind: "cameraCalibration",
      },
      {
        title: "Robot0 IMU",
        topicPath: "/robot0/sensor/imu",
        expectedSchemaName: "foxglove.IMUMeasurement",
        rawMessagesTitle: "Robot0 IMU Raw Messages",
        summaryKind: "imu",
      },
      {
        title: "Robot0 Magnetic Encoder",
        topicPath: "/robot0/sensor/magnetic_encoder",
        expectedSchemaName: "foxglove.MagneticEncoderMeasurement",
        rawMessagesTitle: "Robot0 Magnetic Encoder Raw Messages",
        summaryKind: "magneticEncoder",
      },
      {
        title: "Robot0 Robot Info",
        topicPath: "/robot0/sim/robot_info",
        expectedSchemaName: "foxglove.RobotInfo",
        rawMessagesTitle: "Robot0 Robot Info Raw Messages",
        summaryKind: "robotInfo",
      },
      {
        title: "Robot0 System Info",
        topicPath: "/robot0/system_info",
        expectedSchemaName: "foxglove.SystemInfo",
        rawMessagesTitle: "Robot0 System Info Raw Messages",
        summaryKind: "systemInfo",
      },
    ],
  },
  robot1Status: {
    title: "Robot1 Status",
    cards: [
      {
        title: "EgoView Calibration",
        topicPath: "/robot1/sensor/camera0/camera_info",
        expectedSchemaName: "foxglove.CameraCalibration",
        rawMessagesTitle: "EgoView Calibration Raw Messages",
        summaryKind: "cameraCalibration",
      },
      {
        title: "Robot1 IMU",
        topicPath: "/robot1/sensor/imu",
        expectedSchemaName: "foxglove.IMUMeasurement",
        rawMessagesTitle: "Robot1 IMU Raw Messages",
        summaryKind: "imu",
      },
      {
        title: "Robot1 Magnetic Encoder",
        topicPath: "/robot1/sensor/magnetic_encoder",
        expectedSchemaName: "foxglove.MagneticEncoderMeasurement",
        rawMessagesTitle: "Robot1 Magnetic Encoder Raw Messages",
        summaryKind: "magneticEncoder",
      },
      {
        title: "Robot1 Robot Info",
        topicPath: "/robot1/sim/robot_info",
        expectedSchemaName: "foxglove.RobotInfo",
        rawMessagesTitle: "Robot1 Robot Info Raw Messages",
        summaryKind: "robotInfo",
      },
      {
        title: "Robot1 System Info",
        topicPath: "/robot1/system_info",
        expectedSchemaName: "foxglove.SystemInfo",
        rawMessagesTitle: "Robot1 System Info Raw Messages",
        summaryKind: "systemInfo",
      },
    ],
  },
};

export default Panel(
  Object.assign(ExternalTeleopMonitorPanel, {
    panelType: "ExternalTeleopMonitor",
    defaultConfig,
  }),
);

export const __testInternals = {
  buildRobotModelSeries,
};
