#!/bin/sh
# Keeps the server's copy of the game together with the branch it came from. Run
# this on the server, when nobody's playing:
#
#   sh builder/tools/vr-builder/sync.sh <branch> [--same]
#
# It brings in what's new in the branch. Then it prints what was changed in VR
# and isn't in the branch yet, packed up below a line of dashes. To put that in:
# check out the commit it names, send the part below the line through
# "base64 -d | gunzip | git apply --index", commit, and merge into the branch.
# Run this again after that, and there's nothing left to print.
#
# If the two no longer fit together, it says so and leaves the copy as it is. Put
# the changes in the branch first, then run it with --same to take the branch
# exactly as it is. What was here stays in git, under the tag it prints.
set -eu
branch=$1 same=${2:-}
cd "$HOME/game"
g() { git -c user.name="VR builder" -c user.email=vr-builder@localhost -c core.hooksPath=/dev/null "$@"; }

# Stop builder mode first. What Claude hadn't finished is taken out, and done
# again when builder mode is back
old=$(cat ../.vr-builder/pid 2>/dev/null) && grep -qs vr-builder/server.mjs "/proc/$old/cmdline" && kill "$old" && sleep 1
g reset -q --hard && g clean -fdq

g fetch -q origin "$branch"
there=$(g rev-parse FETCH_HEAD)
if [ "$same" = --same ]; then
  tag="before-$(date -u +%Y%m%d-%H%M%S)"
  g tag "$tag" && g reset -q --hard "$there"
  echo "This copy is the same as $branch now. What was here before is under the tag $tag."
elif g merge -q --no-edit "$there" >/dev/null 2>&1; then
  echo "This copy has everything that's in $branch."
else
  g merge --abort
  echo "What's new in $branch doesn't fit with what was changed in VR, so it isn't in this copy yet."
  there=$(g merge-base HEAD "$there")
fi

if g diff --quiet "$there" HEAD; then
  g tag -f shared >/dev/null
  echo "There's nothing here that isn't in $branch."
  exit
fi
echo "Changed in VR, to go on top of commit $there:"
from=$there; g merge-base --is-ancestor shared HEAD 2>/dev/null && from=shared
g log --reverse --no-merges --format='- %s' HEAD "^$there" "^$from" | sed 's/^- In VR: /- /'
echo ---
# In short pieces, because the tools that read this from outside cut long ones
g diff --binary "$there" HEAD | gzip -9 | base64 -w 1800 | while read -r line; do echo "$line"; sleep 0.2; done
