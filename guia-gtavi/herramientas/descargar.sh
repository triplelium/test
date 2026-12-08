#!/bin/bash
# uso: descargar.sh urls.tsv carpeta_destino
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
while IFS=$'\t' read -r site slug url; do
  mkdir -p "$2/$site"; f="$2/$site/$slug.html"
  [ -s "$f" ] && continue
  code=$(curl -sSL --compressed --max-time 40 -A "$UA" -H "Accept-Language: es-ES,es" -o "$f" -w "%{http_code}" "$url" 2>/dev/null)
  echo -e "$code\t$site\t$slug"
  [ "$code" != "200" ] && rm -f "$f"
  sleep 1.5
done < "$1"
echo FIN
