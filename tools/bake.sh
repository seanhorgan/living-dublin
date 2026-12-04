#!/bin/sh
# Rebuild Dublin & Mid/North Dublin from public open geodata.
# Needs: uv (or python3.12 + pip), curl, ~1.5 GB disk, ~4 GB RAM, ~5 min.
set -e
cd "$(dirname "$0")/.."; ROOT=$(pwd); G=$ROOT/.geo; OUT=$ROOT/web/public/city
mkdir -p "$G/osm" "$G/overture" "$G/ras" "$G/misc" "$OUT" "$ROOT/data"
[ -x "$G/venv/bin/python" ] || { uv venv -q --python 3.12 "$G/venv"; uv pip install -q --python "$G/venv/bin/python" -r tools/bake/requirements.txt; }
PY=$G/venv/bin/python
get() { [ -s "$2" ] || curl -fsSL --retry 3 -o "$2" "$1"; }
get https://download.geofabrik.de/europe/ireland-and-northern-ireland-latest.osm.pbf "$G/osm/ie.osm.pbf"
get https://www.transportforireland.ie/transitData/Data/GTFS_Irish_Rail.zip "$G/misc/gtfs_irish_rail.zip"
get https://www.transportforireland.ie/transitData/Data/GTFS_Bus_Eireann.zip "$G/misc/gtfs_bus_eireann.zip"
get https://www.transportforireland.ie/transitData/Data/GTFS_Local_Link.zip "$G/misc/gtfs_local_link.zip"
[ -s "$G/overture/water.parquet" ] || "$PY" tools/bake/fetch_overture.py "$G/overture"
[ -s "$G/osm/layers.pkl" ] || "$PY" tools/bake/osm_extract.py "$G/osm/ie.osm.pbf" "$G/osm/layers.pkl"
[ -s "$G/ras/dtm10f.npy" ] || "$PY" tools/bake/fill_dtm.py "$G/ras"
"$PY" tools/bake/bake.py "$G" "$OUT"
"$PY" tools/bake/shore.py "$G" "$OUT"
"$PY" tools/bake/shapes.py "$G" "$OUT"
"$PY" tools/bake/codec.py "$OUT"
echo "Living Dublin city baked into $OUT"
