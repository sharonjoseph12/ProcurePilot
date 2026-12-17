# Implementation

Replace the dedicated Linux model endpoint with a server-only loopback Ollama client. Use Qwen 2.5 7B for guarded questions and Qwen 3.5 4B for structured data and image input. Keep existing OCR and text parsers first. Preserve historical provider labels. Enable with LOCAL_AI in the ignored local environment.
