#!/usr/bin/env bash
set -euo pipefail
export OLLAMA_HOST=127.0.0.1:11434
if ! command -v ollama >/dev/null; then
  echo "Install Ollama first (https://ollama.com/download)." >&2
  exit 1
fi
if [[ ${1:-} == setup ]]; then
  ollama list >/dev/null || { echo "Start Ollama first with pnpm ai:start." >&2; exit 1; }
  for model in qwen2.5:7b qwen3.5:4b; do
    ollama show "$model" >/dev/null 2>&1 || ollama pull "$model"
  done
elif ollama list >/dev/null 2>&1; then
  echo "Ollama is already running on $OLLAMA_HOST."
else
  exec ollama serve
fi
