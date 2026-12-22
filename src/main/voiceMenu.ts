/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { BrowserWindow, ipcMain, Menu, nativeImage, Tray } from "electron";
import { IpcEvents, VoiceStatus } from "shared/IpcEvents";

import { runShortcutCommand } from "./keybinds/actions";
import { isMainWindowSender } from "./mainWindow";
import { handle } from "./utils/ipcWrappers";

const icons = {
    live: "mic.fill",
    muted: "mic.slash.fill",
    deafened: "speaker.slash.fill",
    disconnected: "exclamationmark.triangle.fill"
} satisfies Record<Exclude<VoiceStatus, "idle">, string>;

export function initVoiceMenu(win: BrowserWindow) {
    let tray: Tray | undefined;

    function update(status: VoiceStatus) {
        if (status === "idle") {
            tray?.destroy();
            tray = undefined;
            return;
        }

        const image = nativeImage.createFromNamedImage(icons[status]).resize({ height: 18 });
        image.setTemplateImage(true);
        if (tray) tray.setImage(image);
        else tray = new Tray(image);

        const connected = status !== "disconnected";
        tray.setToolTip(connected ? `Vesktop: ${status}` : "Vesktop: voice disconnected");
        tray.setContextMenu(
            Menu.buildFromTemplate([
                {
                    label: status === "muted" || status === "deafened" ? "Unmute" : "Mute",
                    enabled: connected,
                    click: () => runShortcutCommand({ action: "toggleMute" })
                },
                {
                    label: status === "deafened" ? "Undeafen" : "Deafen",
                    enabled: connected,
                    click: () => runShortcutCommand({ action: "toggleDeafen" })
                },
                { type: "separator" },
                { label: "Disconnect", click: () => runShortcutCommand({ action: "disconnectFromVoiceChannel" }) }
            ])
        );
    }

    handle(IpcEvents.SET_VOICE_STATUS, (event, status: VoiceStatus) => {
        if (!isMainWindowSender(event)) return;
        if (status === "idle" || (typeof status === "string" && Object.hasOwn(icons, status))) update(status);
    });

    // Never leave a stale live or muted indication while Discord reloads.
    win.webContents.on("did-start-navigation", ({ isMainFrame, isSameDocument }) => {
        if (tray && isMainFrame && !isSameDocument) update("disconnected");
    });
    win.webContents.on("render-process-gone", () => {
        if (tray) update("disconnected");
    });
    win.once("closed", () => {
        ipcMain.removeHandler(IpcEvents.SET_VOICE_STATUS);
        update("idle");
    });
}
