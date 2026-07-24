#!/bin/bash
# Double-click this file to launch the DiversiFi Calculator.
# It starts a small local web server and opens the app in your browser.

cd "$(dirname "$0")" || exit 1
PORT=8767

# If something is already serving on the port, just open the browser.
if curl -s -o /dev/null "http://127.0.0.1:$PORT/index.html"; then
  open "http://127.0.0.1:$PORT/index.html"
  echo "Already running — opened in your browser."
  exit 0
fi

echo "Starting DiversiFi Calculator on http://127.0.0.1:$PORT ..."
# Open the browser shortly after the server comes up.
( sleep 1; open "http://127.0.0.1:$PORT/index.html" ) &

echo "Leave this window open while you use the app. Close it (or press Ctrl+C) to stop the server."
python3 serve.py
