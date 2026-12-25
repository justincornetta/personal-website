#!/bin/sh
# Puts everything builder mode needs on a new server: Linux, 2 processors, 4 GB
# of memory, with git, curl, bzip2 and Node.js 22 or newer. Run it again to bring
# builder mode itself up to date. The game's copy is sync.sh's business.
#
#   sh setup.sh <repository> <branch with the game> [<branch with builder mode> [<branch with what else to look at>]]
#
# The last two are the game's branch if you leave them out.
#
# Then sign in to Claude Code on it, with your own subscription: claude auth login
set -eu
repo=$1 game=$2 builder=${3:-$2} also=${4:-$2}
cd "$HOME"

# Only the folders that are needed, not the whole site
get() { # what to call it here, branch, folders in the repository
  at=$1 branch=$2; shift 2
  if [ ! -d "$at" ]; then git clone -q --filter=blob:none --no-checkout "$repo" "$at"; git -C "$at" sparse-checkout set --no-cone "$@"; fi
  git -C "$at" fetch -q origin "$branch"
}

command -v claude >/dev/null || npm install -g --silent @anthropic-ai/claude-code

get builder "$builder" /tools/vr-builder/
git -C builder checkout -q --detach FETCH_HEAD
npm ci --silent --no-audit --no-fund --prefix builder/tools/vr-builder

if [ ! -d game ]; then
  get game "$game" /public/gretchens-world-vr/
  git -C game checkout -q -b play FETCH_HEAD
fi

# What Claude may look at besides the game. also.md tells it what's in there
get also "$also" /public/secretsanta/art/ '/public/secretsanta-vr/*.js' /public/secretsanta-vr/voice/lines.json '/tools/secretsanta-vr/*.py'
git -C also checkout -q --detach FETCH_HEAD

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
