#!/usr/bin/env bash
set -euo pipefail

: "${PP_HEALTH_URL:?Set PP_HEALTH_URL to the HTTPS readiness endpoint}"
: "${PP_ALERT_URL:?Set PP_ALERT_URL to the HTTPS alert webhook}"
: "${PP_BACKUP_NAME:?Set PP_BACKUP_NAME to the deployment identifier}"
: "${RESTIC_REPOSITORY:?Configure the encrypted off-host repository}"
[[ $PP_BACKUP_NAME =~ ^[a-zA-Z0-9_.-]+$ ]]
[[ $PP_HEALTH_URL == https://* && $PP_ALERT_URL == https://* ]]

failed=0
alert() {
  local check=$1 reason=$2
  failed=1
  printf '%s %s: %s\n' "$PP_BACKUP_NAME" "$check" "$reason" >&2
  local payload
  payload=$(jq -cn --arg deployment "$PP_BACKUP_NAME" --arg check "$check" --arg reason "$reason" \
    '{deployment: $deployment, check: $check, reason: $reason}')
  if ! curl --silent --fail --max-time 8 --header 'Content-Type: application/json' \
    --data "$payload" --output /dev/null -- "$PP_ALERT_URL"; then
    echo "Alert delivery failed" >&2
  fi
}

if ! readiness=$(curl --silent --fail --max-time 8 -- "$PP_HEALTH_URL") ||
   ! jq -e '.status == "ok" and .integrityOk == true' >/dev/null <<< "$readiness"; then
  alert readiness "Application readiness check failed"
fi

if ! snapshots=$(timeout 20s restic snapshots --json --host "$PP_BACKUP_NAME" --tag procurepilot-verified 2>/dev/null); then
  alert backup "Backup repository query failed"
elif ! captured=$(jq -er 'max_by(.time).time | select(type == "string")' <<< "$snapshots") ||
     ! captured_epoch=$(date -u -d "$captured" +%s); then
  alert backup "No verified recovery point was found"
else
  age=$(( $(date -u +%s) - captured_epoch ))
  if (( age < 0 || age > 86400 )); then
    alert backup "Latest verified recovery point is outside the 24-hour window"
  fi
fi

exit "$failed"
