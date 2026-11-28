#!/usr/bin/env python3
"""Download real elevation data (AWS Terrain Tiles, Terrarium encoding) for each
resort and bake it into a small JS data file the game loads with a <script> tag.

Usage:  python3 tools/fetch_dem.py            (writes data/<resort>.js)
"""
import base64, io, json, math, os, sys, urllib.request
import numpy as np
from PIL import Image

ZOOM = 14
CELL = 10.0  # metres between grid samples (zoom-14 tiles are about 6.5 m per pixel in the Alps)
TREE_CELL = 20.0  # trees are laid out on this coarser grid, the resolution maps were first baked at,
                  # so felled-tree masks in older saves keep pointing at the same trees
TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.environ.get("DEM_CACHE", os.path.join(ROOT, ".dem-cache"))

# Place coordinates are approximate; peaks get snapped to the summit in the DEM.
# "real" = official elevation shown on labels (the DEM smooths sharp peaks).
# "level" = how hard the mountain is to build on (shown on the menu card with the grade shares).
# "village" = where some guests stay; "beds" weighs how many (a lodge counts 1). "view" = a viewpoint
# guests like to visit. Villages and viewpoints from OpenStreetMap where it has them, else approximate.
RESORTS = {
    "jasna": {
        "name": "Jasná – Chopok",
        "region": "Nízke Tatry, Slovakia",
        "level": "Easy",
        "bbox": [48.925, 19.548, 48.992, 19.660],  # south, west, north, east
        "places": [
            {"name": "Chopok", "real": 2024, "lat": 48.9436, "lon": 19.5925, "kind": "peak"},
            {"name": "Dereše", "real": 2004, "lat": 48.9360, "lon": 19.6400, "kind": "peak"},
            {"name": "Priehyba", "lat": 48.9545, "lon": 19.5870, "kind": "spot"},
            {"name": "Vrbické pleso", "real": 1113, "lat": 48.9760, "lon": 19.5900, "kind": "lake"},
            {"name": "Biela Púť", "lat": 48.9775, "lon": 19.5840, "kind": "base"},
            {"name": "Záhradky", "lat": 48.9660, "lon": 19.5690, "kind": "base"},
            {"name": "Lúčky", "lat": 48.9650, "lon": 19.6050, "kind": "base"},
            {"name": "Demänovská Dolina", "lat": 48.97195, "lon": 19.58302, "kind": "village", "beds": 1.0},
            {"name": "Staré Koliesko", "lat": 48.97559, "lon": 19.59348, "kind": "village", "beds": 0.4},
            {"name": "Kamenná chata pod Chopkom", "lat": 48.943, "lon": 19.59141, "kind": "view", "real": 2000},
            {"name": "Krakova hoľa", "lat": 48.98543, "lon": 19.63306, "kind": "view"},
        ],
    },
    "lomnica": {
        "name": "Tatranská Lomnica",
        "region": "Vysoké Tatry, Slovakia",
        "level": "Easy",
        "bbox": [49.152, 20.170, 49.212, 20.292],
        "places": [
            {"name": "Lomnický štít", "real": 2634, "lat": 49.1953, "lon": 20.2133, "kind": "peak"},
            {"name": "Kežmarský štít", "real": 2558, "lat": 49.1985, "lon": 20.2230, "kind": "peak"},
            {"name": "Slavkovský štít", "real": 2452, "lat": 49.1658, "lon": 20.1836, "kind": "peak"},
            {"name": "Skalnaté pleso", "real": 1751, "lat": 49.1897, "lon": 20.2342, "kind": "lake"},
            {"name": "Štart", "lat": 49.1760, "lon": 20.2610, "kind": "base"},
            {"name": "Tatranská Lomnica", "lat": 49.1650, "lon": 20.2790, "kind": "base"},
            {"name": "Hrebienok", "lat": 49.15856, "lon": 20.22465, "kind": "village", "beds": 0.5},
            {"name": "Lomnické sedlo", "lat": 49.18916, "lon": 20.21658, "kind": "view"},
            {"name": "Slavkovská vyhliadka", "lat": 49.16243, "lon": 20.21737, "kind": "view", "real": 1550},
            {"name": "Pekná vyhliadka", "lat": 49.17124, "lon": 20.28991, "kind": "view"},
        ],
    },
    # Austria. Coordinates of stations/peaks from OpenStreetMap (© OpenStreetMap contributors, ODbL).
    "hintertux": {
        "name": "Hintertuxer Gletscher",
        "region": "Zillertal, Tirol, Austria",
        "level": "Hard",
        "bbox": [47.040, 11.632, 47.112, 11.722],
        "treeline": 2000, "glacier": 2700,
        "places": [
            {"name": "Olperer", "real": 3476, "lat": 47.05331, "lon": 11.65872, "kind": "peak", "snap": 120},
            {"name": "Gefrorene-Wand-Spitzen", "real": 3288, "lat": 47.06495, "lon": 11.67889, "kind": "peak", "snap": 120},
            {"name": "Großer Kaserer", "real": 3263, "lat": 47.0603, "lon": 11.65748, "kind": "peak", "snap": 80},
            {"name": "Hoher Riffler", "real": 3231, "lat": 47.08132, "lon": 11.70434, "kind": "peak", "snap": 120},
            {"name": "Fußstein", "real": 3380, "lat": 47.04706, "lon": 11.64947, "kind": "peak", "snap": 120},
            {"name": "Sommerbergalm", "real": 2100, "lat": 47.0975, "lon": 11.66364, "kind": "spot"},
            {"name": "Tuxer Fernerhaus", "real": 2660, "lat": 47.0774, "lon": 11.6709, "kind": "spot"},
            {"name": "Gletscherbus 3 Bergstation", "real": 3250, "lat": 47.06267, "lon": 11.68053, "kind": "spot"},
            {"name": "Hintertux Talstation", "lat": 47.10683, "lon": 11.67498, "kind": "base"},
            {"name": "Gefrorene Wand", "lat": 47.06266, "lon": 11.68063, "kind": "view"},
            {"name": "Tuxerjoch Haus", "lat": 47.09887, "lon": 11.64953, "kind": "view", "real": 2313},
            {"name": "Friesenberghaus", "lat": 47.06764, "lon": 11.70208, "kind": "view", "real": 2498},
        ],
    },
    "ankogel": {
        "name": "Ankogel – Mallnitz",
        "region": "Hohe Tauern, Austria",
        "level": "Hard",
        "bbox": [47.005, 13.168, 47.062, 13.262],
        "treeline": 1950, "glacier": 2750,
        "places": [
            {"name": "Ankogel", "real": 3249, "lat": 47.05115, "lon": 13.24868, "kind": "peak", "snap": 120},
            {"name": "Grauleitenspitze", "real": 2891, "lat": 47.04698, "lon": 13.2281, "kind": "peak", "snap": 120},
            {"name": "Schönbretterkogel", "real": 2732, "lat": 47.04269, "lon": 13.19072, "kind": "peak", "snap": 120},
            {"name": "Maresenspitz", "real": 2915, "lat": 47.00452, "lon": 13.2296, "kind": "peak", "snap": 120},
            {"name": "Ankogelbahn Mittelstation", "real": 1941, "lat": 47.02782, "lon": 13.19409, "kind": "spot"},
            {"name": "Ankogelbahn Bergstation", "real": 2630, "lat": 47.04251, "lon": 13.21544, "kind": "spot"},
            {"name": "Ankogelbahn Talstation", "lat": 47.01379, "lon": 13.18627, "kind": "base"},
            {"name": "Hannoverhaus", "lat": 47.04061, "lon": 13.21554, "kind": "view", "real": 2565},
            {"name": "Schwussnerhütte", "lat": 47.02363, "lon": 13.23178, "kind": "view", "real": 1330},
        ],
    },
    "moelltal": {
        "name": "Mölltaler Gletscher",
        "region": "Hohe Tauern, Austria",
        "level": "Hard",
        "bbox": [46.995, 12.972, 47.056, 13.062],
        "treeline": 1950, "glacier": 2650,
        "places": [
            {"name": "Schareck", "real": 3123, "lat": 47.04155, "lon": 13.01774, "kind": "peak", "snap": 120},
            {"name": "Baumbachspitze", "real": 3105, "lat": 47.03879, "lon": 13.02113, "kind": "peak", "snap": 80},
            {"name": "Schlapperebenspitzen", "real": 3021, "lat": 47.02786, "lon": 13.02887, "kind": "peak", "snap": 120},
            {"name": "Alteck", "real": 2942, "lat": 47.03561, "lon": 12.98535, "kind": "peak", "snap": 120},
            {"name": "Weißseekopf", "real": 2910, "lat": 47.0155, "lon": 12.99537, "kind": "peak", "snap": 120},
            {"name": "Mittlerer Murauerkopf", "real": 2988, "lat": 47.02238, "lon": 13.04912, "kind": "peak", "snap": 120},
            # skiers arrive by the underground Gletscher Express funicular from Innerfragant
            {"name": "Gletscher Express (from Innerfragant)", "lat": 47.01601, "lon": 13.01571, "kind": "base"},
            {"name": "Duisburger Hütte", "lat": 47.02408, "lon": 13.01156, "kind": "view", "real": 2572},
        ],
    },
    # The steep ones. Coordinates of stations/peaks from OpenStreetMap (© OpenStreetMap contributors, ODbL).
    "grandsmontets": {
        "name": "Chamonix – Grands Montets",
        "region": "Mont Blanc massif, France",
        "level": "Expert",
        "bbox": [45.928, 6.900, 45.990, 7.008],
        "treeline": 2050, "glacier": 2650,
        "places": [
            {"name": "Aiguille Verte", "real": 4122, "lat": 45.93459, "lon": 6.97002, "kind": "peak", "snap": 80},
            {"name": "Les Droites", "real": 4000, "lat": 45.93068, "lon": 6.98931, "kind": "peak", "snap": 80},
            {"name": "Aiguille de Chardonnet", "real": 3824, "lat": 45.96831, "lon": 7.00155, "kind": "peak", "snap": 80},
            {"name": "Aiguille des Grands Montets", "real": 3295, "lat": 45.94820, "lon": 6.96055, "kind": "peak", "snap": 80},
            {"name": "Aiguille à Bochard", "real": 2655, "lat": 45.94734, "lon": 6.93394, "kind": "peak", "snap": 80},
            {"name": "Lognan", "real": 1972, "lat": 45.96882, "lon": 6.94328, "kind": "spot"},
            {"name": "Argentière – Grands Montets", "lat": 45.97901, "lon": 6.92822, "kind": "base"},
            {"name": "Argentière", "lat": 45.98384, "lon": 6.92986, "kind": "village", "beds": 1.2},
            {"name": "Le Lavancher", "lat": 45.95666, "lon": 6.90648, "kind": "village", "beds": 0.4},
            {"name": "Point de vue du glacier d'Argentière", "lat": 45.96355, "lon": 6.96617, "kind": "view", "real": 2338},
            {"name": "Point de vue sur la Mer de Glace", "lat": 45.9456, "lon": 6.91897, "kind": "view", "real": 1590},
        ],
    },
    "titlis": {
        "name": "Engelberg – Titlis",
        "region": "Uri Alps, Switzerland",
        "level": "Expert",
        "bbox": [46.762, 8.370, 46.835, 8.462],
        "treeline": 1850, "glacier": 2750,
        "places": [
            {"name": "Titlis", "real": 3238, "lat": 46.77203, "lon": 8.43781, "kind": "peak", "snap": 80},
            {"name": "Gross Wendenstock", "real": 3042, "lat": 46.76159, "lon": 8.38033, "kind": "peak", "snap": 80},
            {"name": "Reissend Nollen", "real": 3003, "lat": 46.76648, "lon": 8.40091, "kind": "peak", "snap": 80},
            {"name": "Rotstöckli", "real": 2901, "lat": 46.77761, "lon": 8.42569, "kind": "peak", "snap": 80},
            {"name": "Hahnen", "real": 2606, "lat": 46.82389, "lon": 8.45561, "kind": "peak", "snap": 80},
            {"name": "Jochstock", "real": 2564, "lat": 46.77147, "lon": 8.39536, "kind": "peak", "snap": 80},
            {"name": "Klein Titlis", "real": 3028, "lat": 46.77069, "lon": 8.42288, "kind": "spot"},
            {"name": "Stand", "real": 2428, "lat": 46.78246, "lon": 8.41709, "kind": "spot"},
            {"name": "Jochpass", "real": 2207, "lat": 46.77875, "lon": 8.38675, "kind": "spot"},
            {"name": "Ristis", "real": 1606, "lat": 46.83216, "lon": 8.40732, "kind": "spot"},
            {"name": "Trübsee", "real": 1764, "lat": 46.7905, "lon": 8.3990, "kind": "lake"},
            {"name": "Engelberg – Titlis Xpress", "lat": 46.81622, "lon": 8.39665, "kind": "base"},
            {"name": "Engelberg – Brunni", "lat": 46.81882, "lon": 8.41525, "kind": "base"},
            {"name": "Engelberg", "lat": 46.82235, "lon": 8.4044, "kind": "village", "beds": 1.5},
            {"name": "Horbis", "lat": 46.8317, "lon": 8.43254, "kind": "village", "beds": 0.3},
            {"name": "Laubersgrat", "lat": 46.78596, "lon": 8.42019, "kind": "view"},
            {"name": "Stotzig Egg", "lat": 46.77503, "lon": 8.43025, "kind": "view", "real": 3020},
        ],
    },
    "stanton": {
        "name": "St. Anton – Valluga",
        "region": "Arlberg, Tirol, Austria",
        "level": "Expert",
        "bbox": [47.098, 10.192, 47.168, 10.288],
        "treeline": 1900,
        "places": [
            {"name": "Valluga", "real": 2811, "lat": 47.15757, "lon": 10.21309, "kind": "peak", "snap": 80},
            {"name": "Weißschrofenspitze", "real": 2753, "lat": 47.15613, "lon": 10.24657, "kind": "peak", "snap": 80},
            {"name": "Roggspitze", "real": 2747, "lat": 47.16537, "lon": 10.20921, "kind": "peak", "snap": 80},
            {"name": "Schindlerspitze", "real": 2645, "lat": 47.14946, "lon": 10.22182, "kind": "peak", "snap": 80},
            {"name": "Vallugagrat", "real": 2650, "lat": 47.15472, "lon": 10.21313, "kind": "spot"},
            {"name": "Galzig", "real": 2185, "lat": 47.13084, "lon": 10.23075, "kind": "spot"},
            {"name": "Kapall", "real": 2330, "lat": 47.14827, "lon": 10.24862, "kind": "spot"},
            {"name": "Rendl", "real": 2030, "lat": 47.10501, "lon": 10.26775, "kind": "spot"},
            {"name": "St. Anton", "lat": 47.12823, "lon": 10.26331, "kind": "base"},
            {"name": "Nasserein", "lat": 47.13473, "lon": 10.27279, "kind": "base"},
            {"name": "St. Christoph", "lat": 47.12779, "lon": 10.21425, "kind": "base"},
            {"name": "Bach", "lat": 47.14086, "lon": 10.28137, "kind": "village", "beds": 0.4},
            {"name": "Valluga", "lat": 47.15757, "lon": 10.21309, "kind": "view", "real": 2811},
            {"name": "Arlbergpass", "lat": 47.12979, "lon": 10.21188, "kind": "view", "real": 1793},
            {"name": "Ulmer Hütte", "lat": 47.14706, "lon": 10.20924, "kind": "view", "real": 2285},
            {"name": "Leutkircher Hütte", "lat": 47.1632, "lon": 10.28555, "kind": "view", "real": 2251},
        ],
    },
    "lagrave": {
        "name": "La Grave – La Meije",
        "region": "Écrins, France",
        "level": "Expert",
        "bbox": [44.990, 6.240, 45.056, 6.336],
        "zoom": 13,  # the zoom-14 tiles here are void (-32768) in the source; zoom 13 is about 11 m per pixel
        "treeline": 2100, "glacier": 3000,
        "places": [
            {"name": "La Meije", "real": 3983, "lat": 45.00483, "lon": 6.30843, "kind": "peak", "snap": 80},
            {"name": "Le Râteau", "real": 3809, "lat": 45.00081, "lon": 6.28294, "kind": "peak", "snap": 80},
            {"name": "Pic de la Grave", "real": 3669, "lat": 44.99524, "lon": 6.25420, "kind": "peak", "snap": 80},
            {"name": "Bec de l'Homme", "real": 3454, "lat": 45.01632, "lon": 6.32997, "kind": "peak", "snap": 80},
            {"name": "Glacier de la Girose", "lat": 44.99722, "lon": 6.25046, "kind": "spot"},
            {"name": "Col des Ruillans", "real": 3200, "lat": 45.01014, "lon": 6.26346, "kind": "spot"},
            {"name": "Peyrou d'Amont", "real": 2400, "lat": 45.02610, "lon": 6.28906, "kind": "spot"},
            {"name": "La Grave", "lat": 45.04433, "lon": 6.30317, "kind": "base"},
            {"name": "Le Chazelet", "lat": 45.05403, "lon": 6.28576, "kind": "village", "beds": 0.6},
            {"name": "Les Terrasses", "lat": 45.0495, "lon": 6.2957, "kind": "village", "beds": 0.3},
            {"name": "Ventelon", "lat": 45.0516, "lon": 6.30766, "kind": "village", "beds": 0.3},
            {"name": "Le Belvédère", "lat": 45.02924, "lon": 6.26601, "kind": "view"},
            {"name": "Le Pas dans le Vide", "lat": 45.04835, "lon": 6.29064, "kind": "view"},
            {"name": "Col du Bec", "lat": 45.0206, "lon": 6.3279, "kind": "view", "real": 3065},
        ],
    },
}


def tile_xy(lat, lon, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def get_tile(z, x, y):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"{z}_{x}_{y}.png")
    if not os.path.exists(path):
        url = TILE_URL.format(z=z, x=x, y=y)
        req = urllib.request.Request(url, headers={"User-Agent": "ski-resort-dem-fetch"})
        with urllib.request.urlopen(req, timeout=30) as r, open(path, "wb") as f:
            f.write(r.read())
    a = np.asarray(Image.open(path).convert("RGB"), dtype=np.float64)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def build(key, cfg):
    s, w, n, e = cfg["bbox"]
    zoom = cfg.get("zoom", ZOOM)
    x0, y0 = tile_xy(n, w, zoom)
    x1, y1 = tile_xy(s, e, zoom)
    tx0, ty0, tx1, ty1 = int(x0), int(y0), int(x1), int(y1)
    rows = []
    for ty in range(ty0, ty1 + 1):
        rows.append(np.hstack([get_tile(zoom, tx, ty) for tx in range(tx0, tx1 + 1)]))
    mosaic = np.vstack(rows)

    lat_c = math.radians((s + n) / 2)
    m_per_deg_lat = 111132.0
    m_per_deg_lon = 111320.0 * math.cos(lat_c)
    width_m = (e - w) * m_per_deg_lon
    depth_m = (n - s) * m_per_deg_lat
    gw = int(width_m // CELL) + 1
    gh = int(depth_m // CELL) + 1

    def sample(lat, lon):
        px, py = tile_xy(lat, lon, zoom)
        px = (px - tx0) * 256 - 0.5
        py = (py - ty0) * 256 - 0.5
        ix, iy = int(math.floor(px)), int(math.floor(py))
        fx, fy = px - ix, py - iy
        q = mosaic[iy:iy + 2, ix:ix + 2]
        return (q[0, 0] * (1 - fx) * (1 - fy) + q[0, 1] * fx * (1 - fy)
                + q[1, 0] * (1 - fx) * fy + q[1, 1] * fx * fy)

    grid = np.zeros((gh, gw))
    for j in range(gh):  # j=0 is the north edge
        lat = n - j * CELL / m_per_deg_lat
        for i in range(gw):
            grid[j, i] = sample(lat, w + i * CELL / m_per_deg_lon)

    if grid.min() < -450:  # void samples (-32768) would wreck the whole map's encoding
        raise SystemExit(f"{key}: the source tiles have voids at zoom {zoom}; set a different 'zoom' for it")
    min_h = float(np.floor(grid.min()))
    enc = np.clip(np.round((grid - min_h) * 10), 0, 65535).astype("<u2")
    stride = int(round(TREE_CELL / CELL))
    tree_base = float(np.floor(grid[::stride, ::stride].min()))   # the coarse grid's own floor, as it was baked

    # how much of the mountain is gentle enough for each piste grade (measured over 40 m)
    k = int(round(20 / CELL))   # central differences k cells either side
    sl = np.hypot(grid[k:-k, 2 * k:] - grid[k:-k, :-2 * k], grid[2 * k:, k:-k] - grid[:-2 * k, k:-k]) / (2 * k * CELL)
    grades = {"blue": float((sl <= 0.25).mean()), "red": float(((sl > 0.25) & (sl <= 0.4)).mean()),
              "black": float(((sl > 0.4) & (sl <= 0.9)).mean()), "cliff": float((sl > 0.9).mean())}

    def to_xz(lat, lon):  # metres from the NW corner: x east, z south
        return (lon - w) * m_per_deg_lon, (n - lat) * m_per_deg_lat

    places = []
    for p in cfg["places"]:
        x, z = to_xz(p["lat"], p["lon"])
        if p["kind"] in ("village", "view") and not (60 <= x <= width_m - 60 and 60 <= z <= depth_m - 60):
            print(f"   ! {p['name']} is outside the map, skipped")
            continue
        i, j = int(round(x / CELL)), int(round(z / CELL))
        if p["kind"] == "peak":  # snap to the highest cell nearby (OSM-sourced points use a small radius)
            r = int(p.get("snap", 400) / CELL)
            sub = grid[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1]
            dj, di = np.unravel_index(np.argmax(sub), sub.shape)
            j, i = max(0, j - r) + dj, max(0, i - r) + di
            x, z = i * CELL, j * CELL
        places.append({"name": p["name"], "kind": p["kind"], "x": round(x, 1), "z": round(z, 1),
                       "elev": p.get("real") or round(float(grid[min(j, gh - 1), min(i, gw - 1)])),
                       **({"beds": p["beds"]} if "beds" in p else {})})

    out = {
        "key": key, "name": cfg["name"], "region": cfg["region"], "level": cfg.get("level"),
        "w": gw, "h": gh, "cell": CELL, "minH": min_h, "scale": 0.1,
        "treeline": cfg.get("treeline", 1550), "glacier": cfg.get("glacier"),
        "treeCell": TREE_CELL, "treeBase": tree_base,
        "vertical": round(float(grid.max() - grid.min())),
        "grades": {k: round(v, 3) for k, v in grades.items()},
        "places": places,
        "heights": base64.b64encode(enc.tobytes()).decode(),
    }
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    path = os.path.join(ROOT, "data", f"{key}.js")
    with open(path, "w") as f:
        f.write("window.SKI_MAPS = window.SKI_MAPS || {};\n")
        f.write(f"window.SKI_MAPS[{json.dumps(key)}] = {json.dumps(out)};\n")
    print(f"{key}: {gw}x{gh} cells, {width_m:.0f}x{depth_m:.0f} m, "
          f"elev {grid.min():.0f}-{grid.max():.0f} m, "
          + ", ".join(f"{k} {v:.0%}" for k, v in grades.items()))
    for p in places:
        print(f"   {p['name']:<20} {p['elev']} m")


if __name__ == "__main__":
    for k in (sys.argv[1:] or RESORTS):
        build(k, RESORTS[k])
