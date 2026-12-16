#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .local-ai
cd .local-ai
runtime=llama-b13171
runtime_hash=9dfd06783e12d2d03db426fa77497f380acea847b8b3ce1c24b9d6b11b401e9b
model_hash=6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e
verify() { printf '%s  %s\n' "$1" "$2" | sha256sum -c -; }
if [[ ${1:-} == setup ]]; then
  [[ $(uname -sm) == "Linux x86_64" ]] || { echo "This setup targets Linux x86_64"; exit 1; }
  curl -fL --retry 2 "https://github.com/ggml-org/llama.cpp/releases/download/b13171/$runtime-bin-ubuntu-x64.tar.gz" -o runtime.tar.gz
  verify "$runtime_hash" runtime.tar.gz
  tar -xzf runtime.tar.gz
  curl -fL --retry 2 "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf" -o qwen.gguf
  verify "$model_hash" qwen.gguf
  exit
fi
verify "$model_hash" qwen.gguf
exec "./$runtime/llama-server" --host 127.0.0.1 --port 18089 --alias procurepilot -m qwen.gguf -c 2048 -np 1 -t 4 --no-webui --offline
