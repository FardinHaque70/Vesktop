# Vesktop voice menu for Apple Silicon

During a call the menu bar shows your current voice state. A warning triangle means Vesktop has lost the voice connection. Mute and deafen remain unavailable until it reconnects. Leaving removes the icon.

## Review the feature

Compare `codex/macos-voice-menu` with its upstream base `v1.7.3`. The feature branch has no installer, release or updater changes.

- `src/renderer/voiceMenu.ts` reads the three Discord stores and reports changes. The renderer entry point loads it.
- `src/shared/IpcEvents.ts` and `src/preload/VesktopNative.ts` define the typed message.
- `src/main/mainWindow.ts` binds the menu to the macOS window. `src/main/voiceMenu.ts` validates messages, manages one native icon and reuses the shortcut commands.
- Run `node --test scripts/test/voiceMenu.mjs` after installing dependencies to test state transitions and action dispatch. Test with a real call after an update.

## Updates

The fork's default branch is `codex/patched-release`. [GitHub Actions](https://github.com/FardinHaque70/Vesktop/actions/workflows/voice-menu.yml) checks stable releases daily at 06:17 UTC. Use **Run workflow** to retry or rebuild. A conflict or failed test stops that run. Scheduled workflows may be disabled after 60 days of repository inactivity. Artifacts expire after 90 days.

Review the successful run and source revisions before updating. Use an Apple Silicon Mac with Node 24 or newer, the release's pnpm version, Homebrew, Python 3, GitHub CLI and Xcode Command Line Tools. From the fork checkout, run the following with the numeric run ID.

```sh
scripts/mac/update.sh RUN_ID
```

The script selects the matching source from a successful run, builds and signs locally, then waits for you to quit Vesktop and type `install`. A successful scheduled check with no new build has no artifact. Choose the last successful run that produced one. macOS may request microphone access again.

Keep the Homebrew cask pinned. A manual reinstall can overwrite the patch. Vencord updates independently. If a future Discord change breaks voice detection, verify the three store APIs before changing the tray logic.

## Rollback

Quit Vesktop. From the checkout, pass the saved app bundle from the desired backup to the installer. It checks the signature, makes a fresh backup and preserves the active profile.

```sh
python3 scripts/mac/install.py "$HOME/Library/Application Support/Vesktop Backups/BACKUP_ID/previous.bundle"
```

Backups contain private account data. Keep them local. The installer never restores an older profile automatically. To resume Homebrew updates after returning to the official build, run `brew unpin --cask vesktop`.
