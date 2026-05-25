// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

import { alpha } from "@mui/material/styles";
import { makeStyles } from "tss-react/mui";

export const useStyles = makeStyles()((theme) => ({
  root: {
    display: "flex",
    flexDirection: "column",
    padding: theme.spacing(0.5, 1, 1, 1),
    position: "relative",
    backgroundColor: theme.palette.background.paper,
    borderTop: `1px solid ${theme.palette.divider}`,
    zIndex: 100000,
    overflowX: "auto",
  },
  scrubberWrapper: {
    position: "sticky",
    top: 0,
    right: 0,
    left: 0,
  },
  statusRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: theme.spacing(0.5),
    marginBottom: theme.spacing(0.5),
  },
  statusBadge: {
    borderRadius: 999,
    border: `1px solid ${alpha(theme.palette.warning.main, 0.32)}`,
    backgroundColor: alpha(theme.palette.warning.main, 0.1),
    color: theme.palette.text.secondary,
    fontSize: theme.typography.caption.fontSize,
    lineHeight: 1.4,
    padding: theme.spacing(0.25, 0.75),
  },
  statusBadgeBlocked: {
    borderColor: alpha(theme.palette.error.main, 0.32),
    backgroundColor: alpha(theme.palette.error.main, 0.1),
  },
  disabled: {
    opacity: theme.palette.action.disabledOpacity,
  },
  popper: {
    "&[data-popper-placement*=top] .MuiTooltip-tooltip": {
      margin: theme.spacing(0.5, 0.5, 0.75),
    },
  },
  dataSourceInfoButton: {
    cursor: "default",
  },
}));
