@echo off
git config core.hooksPath .githooks
cd ./src
start cmd.exe "/c py -3 -m http.server 8000"
start "" "http://localhost:8000"