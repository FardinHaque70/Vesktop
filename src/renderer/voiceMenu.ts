/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { onceReady } from "@vencord/types/webpack";
import { MediaEngineStore, RTCConnectionStore, SelectedChannelStore } from "@vencord/types/webpack/common";
import type { VoiceStatus } from "shared/IpcEvents";

import { VesktopLogger } from "./logger";
import { isMac } from "./utils";

function getVoiceStatus(): VoiceStatus {
    if (!SelectedChannelStore.getVoiceChannelId()) return "idle";
    if (!RTCConnectionStore.isConnected()) return "disconnected";
    if (MediaEngineStore.isDeaf()) return "deafened";
    return MediaEngineStore.isMute() ? "muted" : "live";
}

if (isMac) {
    onceReady.then(() => {
        let lastStatus: VoiceStatus | undefined;

        function update() {
            const status = getVoiceStatus();
            if (lastStatus === status) return;
            lastStatus = status;
            VesktopNative.app.setVoiceStatus(status).catch(error => {
                lastStatus = undefined;
                VesktopLogger.error("Failed to update voice menu", error);
            });
        }

        for (const store of [SelectedChannelStore, RTCConnectionStore, MediaEngineStore])
            store.addChangeListener(update);

        update();
    });
}
