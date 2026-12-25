#!/bin/sh
# Starts builder mode on the server. The front door runs this when you come in,
# with the key in BUILDER_KEY. setup.sh put everything where it's looked for.
cd "$HOME" || exit 1
[ -f .vr-builder/pid ] && kill "$(cat .vr-builder/pid)" 2>/dev/null
mkdir -p .vr-builder && echo $$ > .vr-builder/pid
exec node builder/tools/vr-builder/server.mjs --repo "$HOME/game" --data "$HOME/.vr-builder" --speech "$HOME/speech" >> .vr-builder/log 2>&1
