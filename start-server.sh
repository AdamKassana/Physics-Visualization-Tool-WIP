#!/bin/bash
# run this first 
#    { chmod +x start-server.sh }
# and than 
#    { ./start-server.sh }
git config core.hooksPath .githooks
cd ./src || exit

python3 -m http.server 8000 &

sleep 1
open http://localhost:8000
