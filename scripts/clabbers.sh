#!/usr/bin/env sh

CURRENT_DICT=csw24.txt

if [ -f clabbers.sh ]; then cd ..; fi
cd src/static/words || :

rm clabbers.txt
node -e "
const fs = require('fs');
const words = fs.readFileSync('./$CURRENT_DICT', 'utf8').trimEnd().split('\n');
const clabbers = [...new Set(words.map(word => word.split('').sort().join('')))].sort();
fs.writeFileSync('./clabbers.txt', clabbers.join('\n') + '\n');
"
