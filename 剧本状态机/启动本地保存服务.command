#!/bin/sh
cd "$(dirname "$0")" || exit 1
mkdir -p tmp
exec python3 -B server.py --port 8765
