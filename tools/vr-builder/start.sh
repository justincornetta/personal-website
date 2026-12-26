#!/bin/sh
# Starts builder mode on the server. The front door runs this when you come in,
# with the key in BUILDER_KEY. setup.sh put everything where it's looked for.
cd "$HOME" || exit 1
mkdir -p .vr-builder
# One that's still running makes way. (After a restart its number may belong to
# something else, even to this very script, so look what it is first.)
old=$(cat .vr-builder/pid 2>/dev/null) && grep -qs vr-builder/server.mjs "/proc/$old/cmdline" && kill "$old"
echo $$ > .vr-builder/pid
exec node builder/tools/vr-builder/server.mjs --repo "$HOME/game" --data "$HOME/.vr-builder" --speech "$HOME/speech" --look "$HOME/also" >> .vr-builder/log 2>&1
