#!/bin/sh
# start vite if not already running (used by screenshot tooling)
curl -s localhost:5173 >/dev/null 2>&1 || (nohup npx vite --port 5173 --strictPort >/tmp/vite.log 2>&1 &)
until curl -s localhost:5173 >/dev/null 2>&1; do sleep 0.3; done
