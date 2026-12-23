#!/bin/sh
# Arranque de AppCasa dentro de Docker.
# La carpeta de datos viene de una carpeta del NAS (./data) que suele pertenecer a otro
# usuario. Aquí se ajusta el propietario al usuario sin privilegios "node" y se arranca
# el servidor con él. Si el sistema de archivos no deja cambiar el propietario, se
# arranca como root para que la app funcione igualmente.
set -e

DATA_DIR="${DATA_DIR:-/data}"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  chown -R node:node "$DATA_DIR" 2>/dev/null || true

  if su-exec node sh -c 'test -w "$1" && : > "$1/.appcasa-write-test" && rm -f "$1/.appcasa-write-test"' sh "$DATA_DIR" 2>/dev/null; then
    exec su-exec node "$@"
  fi

  echo "AppCasa: aviso, no se puede escribir en $DATA_DIR como usuario 'node'; se arranca como root." >&2
fi

exec "$@"
