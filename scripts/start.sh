#!/bin/sh

set -a && . ./.env && set +a
if [ "$USE_WEB" = 'true' ]
then
  echo 'Running web setup in the background...'
  npm run webpack -- --watch &
  npm run tailwind &
  trap 'kill 0' EXIT
else
  echo 'Skipping web setup...'
fi

npx ts-node --swc src/index.ts
