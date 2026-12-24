#!/usr/bin/env python3
"""The real streams of each resort, and how much water they carry in winter, as data/water.js.

Where they run and what they are called comes from OpenStreetMap (© OpenStreetMap contributors, ODbL). How much flows there is
worked out from the land that drains to each point: on the game's own 10 m ground, plus what comes in from outside the map, on
coarser tiles (AWS Terrain Tiles) of the country around. In winter so many litres a second come from each square kilometre
(YIELD): the higher, the more of it is frozen.

Usage:  python3 tools/water.py            (reads data/<resort>.js, writes data/water.js)
"""
import base64, heapq, json, math, os, sys, time, urllib.parse, urllib.request
import numpy as np
from fetch_dem import CACHE, RESORTS, ROOT, UA, get_tile, tile_xy

YIELD = ([1000, 1600, 2000, 2500, 3000], [10, 9, 7, 5, 3])   # m above sea level, l/s from a km² there in winter (typical low flows of alpine rivers)
AROUND = 20000     # m of country around the map whose water may flow into it
ZOOM = 11          # tiles of about 50 m a pixel for that
LEAST = 1.5        # l/s: smaller ones are frozen or dry in winter


def osm(key):
    path = os.path.join(CACHE, f"water-{key}.json")
    if not os.path.exists(path):
        box = ",".join(map(str, RESORTS[key]["bbox"]))
        ask = f'[out:json][timeout:50];way["waterway"~"^(stream|river|canal|ditch)$"]({box});out tags geom;'
        req = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": ask}).encode(), UA)
        for wait in (5, 15, 40, 0):                          # (it is often busy)
            try:
                data = urllib.request.urlopen(req, timeout=60).read(); break
            except urllib.error.HTTPError:
                if not wait: raise
                time.sleep(wait)
        os.makedirs(CACHE, exist_ok=True); open(path, "wb").write(data)
    return [w for w in json.load(open(path))["elements"] if w["type"] == "way" and w["tags"].get("waterway") and w["tags"].get("tunnel") != "flooded"]


def runoff(H, own):
    """What flows through each cell of ground H when every cell gives `own`: water runs to the lowest neighbour, and hollows fill up until they spill."""
    h, w = H.shape; flat = H.ravel(); seen = np.zeros(h * w, bool); to = np.full(h * w, -1); order = []
    edge = [j * w + i for j in range(h) for i in (range(w) if j in (0, h - 1) else (0, w - 1))]
    heap = [(float(flat[k]), k) for k in edge]; heapq.heapify(heap); seen[edge] = True
    while heap:
        y, k = heapq.heappop(heap); order.append(k); j, i = divmod(k, w)
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                a, b = j + dj, i + di
                if 0 <= a < h and 0 <= b < w and not seen[a * w + b]:
                    q = a * w + b; seen[q] = True; to[q] = k; heapq.heappush(heap, (max(y, float(flat[q])), q))
    out = own.ravel().astype(float).copy()
    for k in reversed(order):
        if to[k] >= 0: out[to[k]] += out[k]
    return out.reshape(h, w)


def thin(P, tol):
    """The points a line needs so that it stays within tol of itself (Douglas-Peucker)."""
    keep = {0, len(P) - 1}; todo = [(0, len(P) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        d = P[b] - P[a]; l = math.hypot(*d) or 1; off = np.abs((P[a + 1:b, 0] - P[a, 0]) * d[1] - (P[a + 1:b, 1] - P[a, 1]) * d[0]) / l; m = int(off.argmax())
        if off[m] > tol: keep.add(a + 1 + m); todo += [(a, a + 1 + m), (a + 1 + m, b)]
    return sorted(keep)


def build(key):
    text = open(os.path.join(ROOT, "data", f"{key}.js")).read(); M = json.loads(text[text.index(" = {", text.index("SKI_MAPS[")) + 3:text.rindex(";")])
    w, h, c = M["w"], M["h"], M["cell"]; H = np.frombuffer(base64.b64decode(M["heights"]), "<u2").reshape(h, w) * M["scale"] + M["minH"]
    s, west, n, e = RESORTS[key]["bbox"]; mx, mz = 111320.0 * math.cos(math.radians((s + n) / 2)), 111132.0
    W, D = (w - 1) * c, (h - 1) * c
    at = lambda x, z: H[min(h - 1, max(0, round(z / c))), min(w - 1, max(0, round(x / c)))]

    # the country around, and what flows through it
    x0, y0 = tile_xy(n + AROUND / mz, west - AROUND / mx, ZOOM); x1, y1 = tile_xy(s - AROUND / mz, e + AROUND / mx, ZOOM)
    big = np.vstack([np.hstack([get_tile(ZOOM, tx, ty) for tx in range(int(x0), int(x1) + 1)]) for ty in range(int(y0), int(y1) + 1)])
    px = 156543.034 * math.cos(math.radians((s + n) / 2)) / 2 ** ZOOM
    far = runoff(big, np.interp(big, *YIELD) * px * px / 1e6)
    def outside(x, z, r):                                    # what comes in there, looked for r pixels round
        a, b = tile_xy(n - z / mz, west + x / mx, ZOOM); i, j = int((a - int(x0)) * 256), int((b - int(y0)) * 256)
        return float(far[j - r:j + r + 1, i - r:i + r + 1].max())

    # each stream on the ground's own valley floor, a point every 10 m
    lines = []
    for way in osm(key):
        P = np.array([[(p["lon"] - west) * mx, (n - p["lat"]) * mz] for p in way["geometry"]]); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        if cum[-1] < 20: continue
        t = np.linspace(0, cum[-1], max(2, int(cum[-1] / 10) + 1)); P = np.c_[np.interp(t, cum, P[:, 0]), np.interp(t, cum, P[:, 1])]
        d = np.gradient(P, axis=0); d /= np.maximum(1e-9, np.hypot(*d.T))[:, None]; shift = []
        for p, (dx, dz) in zip(P, d):
            shift.append(min(range(-25, 26, 5), key=lambda o: at(p[0] - dz * o, p[1] + dx * o) + abs(o) * 0.06) if 0 <= p[0] <= W and 0 <= p[1] <= D else 0)
        k = np.ones(5) / 5; o = np.convolve(np.pad(np.array(shift, float), 2, "edge"), k, "valid"); o[0] = o[-1] = 0
        lines.append([way["tags"].get("name", ""), P + np.c_[-d[:, 1], d[:, 0]] * o[:, None], way["tags"]["waterway"]])

    # cut into the ground, so that the water keeps to them; those that come from outside bring their water along
    came = []; low, own = H.copy(), np.interp(H, *YIELD) * c * c / 1e6; cell = lambda p: (int(round(p[1] / c)), int(round(p[0] / c)))
    for name, P, kind in lines:
        inside = [0 <= p[0] <= W and 0 <= p[1] <= D for p in P]
        for i, (p, q, a, b) in enumerate(zip(P, P[1:], inside, inside[1:])):
            if b:
                for u in (0, 0.5, 1):
                    j, i = cell(p + (q - p) * u)
                    if 0 <= j < h and 0 <= i < w: low[j, i] = H[j, i] - 30
            if b and not a:                                  # (some metres on: what lies right at the edge drains off the map)
                m = next((m for m in P[i + 1:] if min(m[0], m[1], W - m[0], D - m[1]) > 2.5 * c), None); f = outside(*q, 3 if kind == "river" else 1)
                if m is not None: own[cell(m)] += f; came.append((name or "?", round(f)))
    flow = runoff(low, own)

    # pieces of the same name that follow each other become one
    out = []
    for name, P, kind in lines:
        inside = [0 <= p[0] <= W and 0 <= p[1] <= D for p in P]; own = {cell(p) for p, o in zip(P[:-3], inside) if o}        # (its last ones lie in the river it joins)
        q = np.zeros(len(P))
        for i, p in enumerate(P):
            if inside[i]: j, k = cell(p); q[i] = max([flow[a] for a in ((j + v, k + u) for v in (-1, 0, 1) for u in (-1, 0, 1)) if a in own], default=0.001)
        for run in np.split(np.arange(len(P)), np.flatnonzero(np.diff(q > 0)) + 1):                    # (its parts on the map)
            if len(run) < 5 or not q[run[0]]: continue
            f = q[run]; f[-3:] = f[-4]; e = max(0, len(f) - 14)
            if f[-1] > 2.5 * f[e]: f[e:] = f[e]                      # its last metres run beside the river it joins
            f = np.maximum.accumulate(np.median([f, np.r_[f[1:], f[-1]], np.r_[f[0], f[:-1]]], axis=0))       # no less further down, where a side arm took the water
            k = run[f >= LEAST]
            if len(k) > 4: out.append([name, P[k], f[f >= LEAST]])
    joined = True
    while joined:
        joined = False
        for a in out:
            b = next((b for b in out if b is not a and b[0] == a[0] and math.hypot(*(b[1][0] - a[1][-1])) < 15), None)
            if b: a[1], a[2] = np.vstack([a[1], b[1]]), np.r_[a[2], b[2]]; out = [x for x in out if x is not b]; joined = True; break
    out = [x for x in out if len(x[1]) > 12]
    rows = []
    for name, P, q in sorted(out, key=lambda x: -x[2][-1]):
        k = thin(P, 3); jump = [i for i in range(1, len(P)) if q[i] > 1.15 * q[i - 1]]; k = sorted({*k, *jump, *(i - 1 for i in jump)})
        V = np.c_[P[k] / 2, np.sqrt(q[k]) * 100].round().clip(0, 65535).astype("<u2")
        rows.append([name, base64.b64encode(V.tobytes()).decode()])
    print(f"{key}: {len(rows)} streams, {sum(len(x[1]) for x in out) / 100:.0f} km, {sum(len(r[1]) for r in rows) / 1024:.0f} KB; the biggest: " + ", ".join(f"{x[0] or '?'} {x[2][-1]:.0f} l/s" for x in sorted(out, key=lambda x: -x[2][-1])[:6]) + " | from outside: " + ", ".join(f"{n} {f}" for n, f in sorted(came, key=lambda x: -x[1])[:4]), flush=True)
    return rows


if __name__ == "__main__":
    path = os.path.join(ROOT, "data", "water.js"); old = open(path).read() if os.path.exists(path) else ""
    all_ = json.loads(old[old.index("{"):old.rindex("}") + 1]) if old else {}
    for k in sys.argv[1:] or RESORTS: all_[k] = build(k)
    with open(path, "w") as f:
        f.write("// Streams: [name, points as 16-bit numbers: x and z in steps of 2 m, 100 times the root of the flow in l/s]. Made by tools/water.py; © OpenStreetMap contributors (ODbL)\n")
        f.write("window.SKI_WATER = " + json.dumps(dict(sorted(all_.items())), ensure_ascii=False, separators=(",", ":")) + ";\n")
