#!/bin/sh
set -eu

umask 077
catalog=.mcp-inspector/catalog.json
mkdir -p .mcp-inspector
if [ ! -e "$catalog" ]; then
  cp mcp.inspector.json "$catalog"
fi

exec mcp-inspector --web --catalog "$catalog" "$@"
