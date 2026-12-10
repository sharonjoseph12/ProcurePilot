#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${PP_BACKUP_STAGING:?Set PP_BACKUP_STAGING to a private writable directory}"
: "${PP_BACKUP_NAME:?Set PP_BACKUP_NAME to the deployment identifier}"
: "${RESTIC_REPOSITORY:?Configure the encrypted off-host repository}"
[[ $PP_BACKUP_NAME =~ ^[a-zA-Z0-9_.-]+$ ]]
export TZ=UTC

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
exec 9>"$PP_BACKUP_STAGING/.lock"
flock -n 9 || { echo "Another backup is running" >&2; exit 1; }

work=$(mktemp -d -- "$PP_BACKUP_STAGING/recovery.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

pnpm db:recovery create "$work/bundle"
captured=$(jq -er '.capturedAt' "$work/bundle/manifest.json")
capture_time=$(date -u -d "$captured" '+%Y-%m-%d %H:%M:%S')
cd -- "$work"

# Exit on a partial backup even if restic emitted a snapshot ID.
restic backup --json --host "$PP_BACKUP_NAME" --time "$capture_time" bundle > "$work/restic.json"
snapshot_id=$(jq -ser 'map(select(.message_type == "summary")) | last.snapshot_id | select(type == "string" and test("^[a-f0-9]{8,64}$"))' "$work/restic.json")
restic tag --add procurepilot-verified "$snapshot_id"
printf 'Published recovery point for %s captured at %s\n' "$PP_BACKUP_NAME" "$captured"
