#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v ffmpeg >/dev/null
mkdir -p .local-ai
cd .local-ai
curl -fsSL --retry 2 https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/refs/tags/v1.8.2 -o whisper.tar.gz
echo 'bcee25589bb8052d9e155369f6759a05729a2022d2a8085c1aa4345108523077  whisper.tar.gz' | sha256sum -c -
tar -xf whisper.tar.gz
cmake -S whisper.cpp-1.8.2 -B whisper-build -DWHISPER_BUILD_TESTS=OFF -DGGML_NATIVE=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build whisper-build --target whisper-cli -j 4
curl -fsSL --retry 2 https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small.bin -o whisper.bin
echo '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b  whisper.bin' | sha256sum -c -
