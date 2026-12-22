"""Replace Vesktop only after a verified build, keeping local rollback copies."""

import filecmp
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

APP = Path("/Applications/vesktop.app")
PROFILE = Path.home() / "Library/Application Support/vesktop"
BACKUPS = PROFILE.parent / "Vesktop Backups"


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def verify(app):
    if app.is_symlink() or not app.is_dir():
        raise ValueError(f"Expected an application directory at {app}")
    bundle_id = run("/usr/libexec/PlistBuddy", "-c", "Print :CFBundleIdentifier", app / "Contents/Info.plist")
    if bundle_id != "dev.vencord.vesktop":
        raise ValueError(f"Unexpected bundle ID {bundle_id}")
    run("codesign", "--verify", "--deep", "--strict", app)


def running():
    executable = str(APP / "Contents/MacOS/vesktop")
    return executable in run("ps", "-axo", "comm=").splitlines()


def launch():
    run("open", "-n", APP)
    time.sleep(8)
    if not running():
        raise RuntimeError("Vesktop did not stay open")


def replace(candidate):
    verify(candidate)
    verify(APP)
    if running():
        raise RuntimeError("Quit Vesktop before installing")
    if not PROFILE.is_dir() or PROFILE.is_symlink():
        raise RuntimeError("Cannot verify the existing profile")

    BACKUPS.mkdir(mode=0o700, exist_ok=True)
    backup = Path(tempfile.mkdtemp(prefix=time.strftime("%Y%m%d-%H%M%S-"), dir=BACKUPS))
    print("Private rollback directory:", backup, flush=True)
    run("ditto", PROFILE, backup / "profile")
    for item in PROFILE.rglob("*"):
        copy = backup / "profile" / item.relative_to(PROFILE)
        if item.is_symlink():
            if not copy.is_symlink() or os.readlink(item) != os.readlink(copy):
                raise RuntimeError("Profile link verification failed")
        elif item.is_file() and not filecmp.cmp(item, copy, shallow=False):
            raise RuntimeError("Profile file verification failed")
    run("ditto", APP, backup / "previous.bundle")
    verify(backup / "previous.bundle")

    with tempfile.TemporaryDirectory(prefix=".vesktop-", dir=APP.parent) as work:
        staged = Path(work) / APP.name
        old = Path(work) / "old.bundle"
        run("ditto", candidate, staged)
        verify(staged)
        if running():
            raise RuntimeError("Vesktop reopened during staging")
        APP.rename(old)
        try:
            staged.rename(APP)
            verify(APP)
            launch()
        except BaseException:
            if APP.exists():
                APP.rename(staged)
            old.rename(APP)
            launch()
            raise
    print("Verified startup. Check the voice menu during a call.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 scripts/mac/install.py <built app or previous.bundle>")
    if "vesktop" not in run("brew", "list", "--cask", "--pinned").splitlines():
        sys.exit("Pin the Homebrew cask first: brew pin --cask vesktop")
    replace(Path(sys.argv[1]).resolve())
