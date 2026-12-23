#!/data/data/com.termux/files/usr/bin/sh
cd "$(dirname "$0")"
npm install --no-audit --no-fund
node -c server.js
npm start
