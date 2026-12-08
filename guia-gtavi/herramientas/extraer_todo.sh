#!/bin/bash
# uso: extraer_todo.sh urls.tsv carpeta_html carpeta_texto
T=/tmp/claude-0/s/962114014805/scratchpad/tools/limpiar.py
while IFS=$'\t' read -r site slug url; do
  h="$2/$site/$slug.html"; [ -s "$h" ] || { echo "FALTA $site/$slug"; continue; }
  mkdir -p "$3/$site"
  [ -s "$3/$site/$slug.md" ] && continue
  python3 -I $T "$site" "$h" "$url" "$3/$site/$slug"
done < "$1"
