"""Local metric frame shared with shared/geo.ts. x = east, n = north, metres from Dublin city centre.

S/W/N/E is the bake window: all of County Dublin, from Kippure and the Dublin Mountains in the south
to Balbriggan and Lambay Island in the north, the Liffey valley and Lucan/Clondalkin in the west,
and Howth Head, Dublin Bay and Rockabill in the east.
"""
import math, numpy as np
LAT0, LON0 = 53.3498, -6.2603
_p = math.radians(LAT0)
M_LAT = 111132.954 - 559.822 * math.cos(2 * _p) + 1.175 * math.cos(4 * _p)
M_LON = 111412.84 * math.cos(_p) - 93.5 * math.cos(3 * _p) + 0.118 * math.cos(5 * _p)
S, W, N, E = 53.17, -6.58, 53.63, -5.95
TILE = 1000
def fwd(lon, lat): return (np.asarray(lon) - LON0) * M_LON, (np.asarray(lat) - LAT0) * M_LAT
def inv(x, n): return np.asarray(x) / M_LON + LON0, np.asarray(n) / M_LAT + LAT0
def to_local(geom):
    import shapely
    return shapely.transform(geom, lambda c: np.column_stack(fwd(c[:, 0], c[:, 1])))
X0, N0 = (float(v) for v in fwd(W, S)); X1, N1 = (float(v) for v in fwd(E, N))
TX0, TY0, TX1, TY1 = math.floor(X0 / TILE), math.floor(N0 / TILE), math.floor(X1 / TILE), math.floor(N1 / TILE)
# global height grid: 32 cells per tile
CELL = TILE / 32
GX0, GN0 = TX0 * TILE, TY0 * TILE
GW, GH = (TX1 - TX0 + 1) * 32 + 1, (TY1 - TY0 + 1) * 32 + 1
