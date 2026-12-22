import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

import { transformSync } from "esbuild";

// Exercise the actual listeners without starting Electron or connecting to Discord.
function loadModule(file, dependencies, globals = {}) {
    const source = readFileSync(file, "utf8");
    const { code } = transformSync(source, { loader: "ts", format: "cjs" });
    const module = {};
    runInNewContext(code, { module, require: name => dependencies[name], ...globals }, { filename: file });
    return module.exports;
}

test("voice status starts muted, tracks changes once and clears on leave", async () => {
    const listeners = [];
    const states = [];
    let channel = "123";
    let connected = true;
    let muted = true;
    let deafened = false;
    const listen = callback => listeners.push(callback);
    const update = () => listeners.forEach(callback => callback());
    loadModule(
        "src/renderer/voiceMenu.ts",
        {
            "./utils": { isMac: true },
            "@vencord/types/webpack": { onceReady: Promise.resolve() },
            "@vencord/types/webpack/common": {
                SelectedChannelStore: { addChangeListener: listen, getVoiceChannelId: () => channel },
                RTCConnectionStore: { addChangeListener: listen, isConnected: () => connected },
                MediaEngineStore: { addChangeListener: listen, isMute: () => muted, isDeaf: () => deafened }
            }
        },
        { VesktopNative: { app: { setVoiceStatus: async status => states.push(status) } } }
    );
    await Promise.resolve();
    update();
    connected = false;
    update();
    muted = false;
    connected = true;
    update();
    deafened = true;
    update();
    channel = undefined;
    update();
    assert.deepEqual(states, ["muted", "disconnected", "live", "deafened", "idle"]);
});

test("menu validates IPC, reuses the tray and delegates actions", () => {
    const win = new EventEmitter();
    win.webContents = new EventEmitter();
    const actions = [];
    let handler, menu;
    let count = 0;
    class Tray {
        constructor() {
            count++;
        }
        setImage() {}
        setToolTip() {}
        setContextMenu(value) {
            menu = value;
        }
        destroy() {
            count--;
        }
    }
    const { initVoiceMenu } = loadModule("src/main/voiceMenu.ts", {
        electron: {
            Tray,
            Menu: { buildFromTemplate: items => items },
            nativeImage: { createFromNamedImage: () => ({ resize: () => ({ setTemplateImage() {} }) }) },
            ipcMain: {
                removeHandler: () => {
                    handler = undefined;
                }
            }
        },
        "shared/IpcEvents": { IpcEvents: { SET_VOICE_STATUS: "voice" } },
        "./mainWindow": { isMainWindowSender: event => event === win },
        "./utils/ipcWrappers": {
            handle: (_, callback) => {
                handler = callback;
            }
        },
        "./keybinds/actions": { runShortcutCommand: ({ action }) => actions.push(action) }
    });
    initVoiceMenu(win);
    handler({}, "live");
    handler(win, "__proto__");
    assert.equal(count, 0);
    handler(win, "live");
    assert.equal(menu[0].label, "Mute");
    menu[0].click();
    handler(win, "muted");
    assert.equal(menu[0].label, "Unmute");
    menu[1].click();
    handler(win, "deafened");
    assert.equal(menu[1].label, "Undeafen");
    win.webContents.emit("render-process-gone");
    assert.equal(count, 1);
    assert.equal(menu[0].enabled, false);
    menu[3].click();
    assert.deepEqual(actions, ["toggleMute", "toggleDeafen", "disconnectFromVoiceChannel"]);
    handler(win, "idle");
    assert.equal(count, 0);
    handler(win, "live");
    win.emit("closed");
    assert.equal(count, 0);
    assert.equal(handler, undefined);
});
