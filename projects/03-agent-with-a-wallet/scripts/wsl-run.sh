#!/usr/bin/env bash
# Build and test from a copy of this project on WSL's own file system.
#
# Why: the repo sits on a Windows drive (/mnt/...), which WSL reads very slowly.
# Compiling there took 42 minutes for the previous project. So the repo stays
# the source of truth, and this script mirrors it to the Linux side and runs
# the command there.
#
# Usage (inside WSL):
#   scripts/wsl-run.sh anchor build
#   scripts/wsl-run.sh anchor test
#   scripts/wsl-run.sh anchor keys list
#
# The mirror is always $HOME/build/agent-with-a-wallet. The path is fixed on
# purpose and cannot be overridden: the sync below deletes everything in the
# mirror that is not in the repo, so a path from the environment could empty
# an unrelated folder.
#
# What moves where:
#   repo   -> mirror : everything except target/, node_modules/, .anchor/, .git/
#   mirror -> repo   : Cargo.lock only, and only if the command changed it
#
# The mirror's target/ folder is never synced or deleted. It holds the build
# cache and the program's key file (target/deploy/*-keypair.json), which must
# never be copied into the repo. For a clean build use `anchor clean` (it keeps
# program keys), never `rm -rf target`.
set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "usage: scripts/wsl-run.sh <command> [args...]   e.g. scripts/wsl-run.sh anchor test" >&2
  exit 2
fi

# Both paths are absolute (`pwd` prints a full path), so every use of them
# below works whatever directory the script was started from.
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIRROR_DIR="$HOME/build/agent-with-a-wallet"

# Last guard before `rsync --delete`: refuse anything that is not an absolute
# path inside $HOME/build/.
case "$MIRROR_DIR" in
  /*) ;;
  *)
    echo "wsl-run: refusing to sync: mirror path '$MIRROR_DIR' is not absolute" >&2
    exit 1
    ;;
esac
case "$MIRROR_DIR" in
  "$HOME"/build/?*) ;;
  *)
    echo "wsl-run: refusing to sync: mirror path '$MIRROR_DIR' is not inside \$HOME/build/" >&2
    exit 1
    ;;
esac

mkdir -p "$MIRROR_DIR"

# --checksum copies a file only when its content differs, and a copied file
# gets the current time as its modification time. Cargo decides what to
# recompile from those times, so a changed file always counts as newer than the
# last build (even if it was edited while that build was still running), and an
# unchanged file never triggers a rebuild.
# --delete removes files that were deleted in the repo; excluded folders are
# left alone on both sides.
rsync -rl --checksum --delete \
  --exclude target \
  --exclude node_modules \
  --exclude .anchor \
  --exclude .git \
  "$PROJECT_DIR/" "$MIRROR_DIR/"

# Anchor needs a recent Node for some commands. Load nvm if it is installed.
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true
fi

cd "$MIRROR_DIR"
status=0
"$@" || status=$?

# The lockfile pins exact dependency versions, so it belongs in the repo.
# Absolute paths on both sides, because the script is now inside the mirror.
MIRROR_LOCK="$MIRROR_DIR/Cargo.lock"
REPO_LOCK="$PROJECT_DIR/Cargo.lock"
if [ -f "$MIRROR_LOCK" ] && ! cmp -s "$MIRROR_LOCK" "$REPO_LOCK"; then
  cp "$MIRROR_LOCK" "$REPO_LOCK"
  echo "wsl-run: Cargo.lock changed, copied back to the repo" >&2
fi

exit "$status"
