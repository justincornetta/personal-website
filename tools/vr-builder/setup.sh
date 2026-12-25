#!/bin/sh
# Puts everything builder mode needs on a new server: Linux, 2 processors, 4 GB
# of memory, with git, curl, bzip2 and Node.js 22 or newer. Run it again to bring
# builder mode itself up to date. The game's copy is sync.sh's business.
#
#   sh setup.sh <repository> <branch with the game> [<branch with builder mode>]
#
# Then sign in to Claude Code on it, with your own subscription: claude auth login
set -eu
repo=$1 game=$2 builder=${3:-$2}
cd "$HOME"

# Only the folder that's needed, not the whole site
get() { # what to call it here, branch, folder in the repository
  if [ ! -d "$1" ]; then git clone -q --filter=blob:none --no-checkout "$repo" "$1"; git -C "$1" sparse-checkout set --no-cone "/$3/"; fi
  git -C "$1" fetch -q origin "$2"
}

command -v claude >/dev/null || npm install -g --silent @anthropic-ai/claude-code

get builder "$builder" tools/vr-builder
git -C builder checkout -q --detach FETCH_HEAD
npm ci --silent --no-audit --no-fund --prefix builder/tools/vr-builder

if [ ! -d game ]; then
  get game "$game" public/gretchens-world-vr
  git -C game checkout -q -b play FETCH_HEAD
fi

# Speech to text in English, on the server itself (see README.md)
model=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8
if [ ! -d speech/model ]; then
  mkdir -p speech
  npm install --silent --no-audit --no-fund --prefix speech sherpa-onnx-node@2.0.4
  curl -fsSL "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$model.tar.bz2" | tar -xj -C speech
  mv "speech/$model" speech/model
fi

echo "Builder mode is at $(git -C builder log -1 --format=%h), the game at $(git -C game log -1 --format=%h)."
claude auth status >/dev/null 2>&1 || echo "Next, sign in to Claude Code here: claude auth login"
