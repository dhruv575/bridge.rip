#!/bin/sh
set -eu
ulimit -c 0
export TMPDIR=/dev/shm/coslack/tmp
export SQLITE_TMPDIR="$TMPDIR"
mkdir -p "$TMPDIR"
chmod 700 "$TMPDIR"
exec node --import tsx server/index.ts
