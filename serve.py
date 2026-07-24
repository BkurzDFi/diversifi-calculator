#!/usr/bin/env python3
"""Tiny static server that disables browser caching, so edits always show up
on refresh during development. Serves the folder it lives in on port 8767."""
import http.server, socketserver, os

PORT = 8767
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('127.0.0.1', PORT), NoCacheHandler) as httpd:
    print(f'Serving http://127.0.0.1:{PORT}/  (no-cache). Ctrl+C to stop.')
    httpd.serve_forever()
