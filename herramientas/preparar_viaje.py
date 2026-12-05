#!/usr/bin/env python3
"""Prepara el mapa de un viaje a partir de su viaje.json.

Uso:  python3 herramientas/preparar_viaje.py viajes/<id> [--rutas] [--mapa] [--relieve] [--pois]
      (sin opciones hace todo)

Lee viajes/<id>/viaje.json y genera, en la misma carpeta:
  mapa.json        costa (del DEM), lagos (OpenStreetMap), paradas, rutas, pueblos y zonas, ya proyectados
  relieve.jpg      relieve sombreado de todo el mapa (Copernicus DEM 30 m), relieve-lo.jpg en baja
                   resolución y relieve/t*.jpg: teselas de detalle que la app carga al acercar
  pois.json        gasolineras y baños de OpenStreetMap cerca de la ruta
  fuente/rutas.json  rutas en coche de OSRM sin simplificar (caché: se reutilizan)
Y completa en viaje.json: proyeccion, mapa.relieve.box y mapa.zonaSatelite si faltan.

Necesita: pip install shapely tifffile imagecodecs pillow numpy rasterio
Los datos de Natural Earth y del DEM se guardan en herramientas/.cache/.
"""
import json, math, os, sys, time, urllib.request, urllib.parse

AQUI = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(AQUI, ".cache")
UA = {"User-Agent": "viajes-app/1.0"}


def get(url, dest=None, tries=4, data=None, timeout=120):
    for t in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=UA), timeout=timeout) as r:
                data = r.read()
            if dest:
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                open(dest, "wb").write(data)
            return data
        except Exception as e:  # noqa
            if t == tries - 1:
                raise
            time.sleep(2 + 3 * t)


class Viaje:
    def __init__(self, carpeta):
        self.dir = carpeta.rstrip("/")
        self.path = os.path.join(self.dir, "viaje.json")
        self.V = json.load(open(self.path))
        self.LL = self.V["lugares"]
        m = self.V.setdefault("mapa", {})
        lats = [v[0] for v in self.LL.values()]
        lons = [v[1] for v in self.LL.values()]
        if "proyeccion" not in self.V:
            self.V["proyeccion"] = {"lat0": round((min(lats) + max(lats)) / 2, 2), "lon0": round((min(lons) + max(lons)) / 2, 2)}
        self.lat0 = self.V["proyeccion"]["lat0"]
        self.lon0 = self.V["proyeccion"]["lon0"]
        self.KX = math.cos(math.radians(self.lat0)) * 111.32
        self.KY = 111.32
        # zona del mapa: paradas + margen (km)
        mg = m.get("margen", 60)
        dlat, dlon = mg / self.KY, mg / self.KX
        self.box = m.get("zona") or [min(lons) - dlon, min(lats) - dlat, max(lons) + dlon, max(lats) + dlat]
        m.setdefault("zonaSatelite", [round(x, 2) for x in self.box])

    def P(self, lon, lat):
        return ((lon - self.lon0) * self.KX, -(lat - self.lat0) * self.KY)

    def tramos(self):
        ks = []
        for d in self.V["dias"]:
            for s in d["stops"]:
                for k in ([s["leg"]] if s.get("leg") else []) + s.get("alt", []):
                    if k not in ks:
                        ks.append(k)
        return ks

    def guardar(self):
        json.dump(self.V, open(self.path, "w"), ensure_ascii=False, indent=1)


def rutas(v):
    f = os.path.join(v.dir, "fuente", "rutas.json")
    R = json.load(open(f)) if os.path.exists(f) else {}
    for k in v.tramos():
        if k in R:
            continue
        a, b = k.split(">")
        A, B = v.LL[a], v.LL[b]
        u = f"https://router.project-osrm.org/route/v1/driving/{A[1]},{A[0]};{B[1]},{B[0]}?overview=full&geometries=geojson"
        r = json.loads(get(u))["routes"][0]
        R[k] = {"km": round(r["distance"] / 1000, 1), "min": round(r["duration"] / 60), "c": r["geometry"]["coordinates"]}
        print("  ruta", k, R[k]["km"], "km", R[k]["min"], "min")
        time.sleep(0.4)
    os.makedirs(os.path.dirname(f), exist_ok=True)
    json.dump(R, open(f, "w"))
    return R


def ne(nombre):
    f = os.path.join(CACHE, nombre + ".geojson")
    if not os.path.exists(f):
        print("  descargando", nombre)
        get(f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/{nombre}.geojson", f)
    return json.load(open(f))


def tierra_dem(v, res=0.05):
    """Tierra firme a partir del DEM (el mar vale 0): costa al detalle y alineada con el relieve."""
    import numpy as np, rasterio.features
    from affine import Affine
    from shapely.geometry import shape
    from shapely.ops import unary_union
    W, S, E, N = v.box
    x0, y0 = v.P(W, N); x1, y1 = v.P(E, S)
    nx, ny = round((x1 - x0) / res), round((y1 - y0) / res)
    xs = x0 + (np.arange(nx) + .5) * res; ys = y0 + (np.arange(ny) + .5) * res
    Z = DEM(v.V["mapa"].get("dem", 30)).muestra(v.lon0 + xs / v.KX, v.lat0 - ys / v.KY)
    M = (Z > 0).astype(np.uint8)
    T = Affine(res, 0, x0, 0, res, y0)
    return unary_union([shape(g) for g, val in rasterio.features.shapes(M, mask=M.astype(bool), transform=T) if val == 1])


def agua_osm(v):
    """Lagos, embalses y lochans de OpenStreetMap (Overpass), en lon/lat. Caché en herramientas/.cache."""
    from shapely.geometry import Polygon, LineString
    from shapely.ops import unary_union, linemerge, polygonize
    W, S, E, N = v.box
    nid = os.path.basename(v.dir)
    out = []
    for i in range(4):
        for j in range(4):
            f = os.path.join(CACHE, f"agua_{nid}_{i}_{j}.json")
            if not os.path.exists(f):
                s, n = S + (N - S) * i / 4, S + (N - S) * (i + 1) / 4
                w, e = W + (E - W) * j / 4, W + (E - W) * (j + 1) / 4
                bb = f"({s},{w},{n},{e})"
                q = f'[out:json][timeout:300];(way["natural"="water"]{bb};relation["natural"="water"]{bb};way["landuse"="reservoir"]{bb};relation["landuse"="reservoir"]{bb};);out geom;'
                for srv in ("https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass-api.de/api/interpreter"):
                    try:
                        get(srv, f, data=urllib.parse.urlencode({"data": q}).encode(), tries=4, timeout=360); break
                    except Exception as ex:
                        print("  Overpass no responde en", srv, "-", ex)
                else:
                    raise SystemExit("No se han podido descargar los lagos de OpenStreetMap")
            for el in json.load(open(f))["elements"]:
                t = el.get("tags", {})
                if t.get("water") in ("river", "stream", "canal", "ditch", "drain", "wastewater", "lock", "moat", "fishpass"):
                    continue
                if el["type"] == "way":
                    c = [(p["lon"], p["lat"]) for p in el.get("geometry", [])]
                    if len(c) >= 4 and c[0] == c[-1]:
                        out.append((el["id"], Polygon(c)))
                else:
                    ls = {"outer": [], "inner": []}
                    for mb in el.get("members", []):
                        if mb.get("type") == "way" and mb.get("geometry") and mb.get("role") in ("outer", "inner", ""):
                            ls[mb["role"] or "outer"].append(LineString([(p["lon"], p["lat"]) for p in mb["geometry"]]))
                    pol = lambda L: unary_union(list(polygonize(linemerge(L)))) if L else None
                    o = pol(ls["outer"])
                    if o is None or o.is_empty:
                        continue
                    if ls["inner"]:
                        o = o.difference(pol(ls["inner"]))
                    out.append(("r" + str(el["id"]), o))
    vistos = {}
    for k, g in out:
        vistos[k] = g.buffer(0) if not g.is_valid else g
    return list(vistos.values())


def mapa(v, R):
    from shapely.geometry import shape, box, LineString
    from shapely.ops import unary_union, transform
    B = box(*v.box)
    pr = lambda g: transform(lambda x, y, z=None: v.P(x, y), g)

    def path(g, tol, minA, proyectar=True):
        if proyectar:
            g = pr(g.intersection(B))
        g = g.simplify(tol, preserve_topology=True)
        gs = [g] if g.geom_type == "Polygon" else list(getattr(g, "geoms", []))
        out = []
        for p in gs:
            if p.geom_type != "Polygon" or p.area < minA:
                continue
            for ring in [p.exterior, *[r for r in p.interiors if abs(Polygon(r).area) >= minA]]:
                c = list(ring.coords)
                d = (f"{x:.2f},{y:.2f}" for x, y in c[:-1]) if tol < 0.1 else (f"{x:.1f},{y:.1f}" for x, y in c[:-1])
                out.append("M" + " ".join(d) + "Z")
        return "".join(out)

    from shapely.geometry import Polygon
    m = v.V["mapa"]
    if m.get("costa", "dem") == "dem":
        land = tierra_dem(v)
        G = {"land": path(land, m.get("costaTol", 0.06), 0.05, proyectar=False)}
    else:
        tol = max(0.2, (v.box[2] - v.box[0]) * v.KX / 1000)
        land = unary_union([shape(f["geometry"]) for f in ne("ne_10m_land")["features"] if shape(f["geometry"]).intersects(B)])
        G = {"land": path(land, tol, 1.5)}
    try:
        lagos = agua_osm(v)
        G["lakes"] = path(unary_union([g for g in lagos if g.intersects(B)]), m.get("lagosTol", 0.03), m.get("lagoMin", 0.03))
    except SystemExit as ex:
        print(" ", ex, "- uso Natural Earth")
        lakes = [shape(f["geometry"]) for n in ("ne_10m_lakes", "ne_10m_lakes_europe") for f in ne(n)["features"] if shape(f["geometry"]).intersects(B)]
        G["lakes"] = path(unary_union(lakes), 0.3, 1.5) if lakes else ""
    G["pts"] = {k: [round(c, 1) for c in v.P(p[1], p[0])] for k, p in v.LL.items()}
    G["legs"] = {}
    for k in v.tramos():
        ls = pr(LineString(R[k]["c"])).simplify(0.12)
        G["legs"][k] = {"km": R[k]["km"], "d": "M" + " ".join(f"{x:.1f},{y:.1f}" for x, y in ls.coords)}
    m = v.V["mapa"]
    G["towns"] = {n: [round(c, 1) for c in v.P(p[1], p[0])] for n, p in m.get("pueblos", {}).items()}
    G["areas"] = {n: [round(c, 1) for c in v.P(p[1], p[0])] for n, p in m.get("zonas", {}).items()}
    json.dump(G, open(os.path.join(v.dir, "mapa.json"), "w"), separators=(",", ":"), ensure_ascii=False)
    print("  mapa.json", sum(len(x) for x in (G["land"], G["lakes"])) // 1024, "KB de costa y lagos")


PALETAS = {  # altura (m) -> color
    "invierno": [(0, (196, 214, 170)), (150, (180, 203, 150)), (350, (200, 200, 148)), (600, (190, 170, 130)), (850, (176, 160, 145)), (1000, (225, 225, 228)), (1350, (247, 248, 250))],
    "verano": [(0, (190, 214, 160)), (200, (170, 200, 140)), (500, (205, 200, 145)), (900, (190, 165, 125)), (1500, (170, 150, 135)), (2500, (215, 210, 205)), (3500, (248, 248, 250))],
}


class DEM:
    """Copernicus DEM (GLO-30 por defecto, 30 m; o GLO-90). El mar vale 0 y no tiene tesela."""

    def __init__(self, res=30):
        self.res = res; self.c = {}; self.orden = []

    def tesela(self, la, lo):
        k = (la, lo)
        if k in self.c:
            return self.c[k]
        import tifffile, numpy as np
        ns, ew = ("N" if la >= 0 else "S"), ("E" if lo >= 0 else "W")
        cod = "10" if self.res == 30 else "30"
        t = f"Copernicus_DSM_COG_{cod}_{ns}{abs(la):02d}_00_{ew}{abs(lo):03d}_00_DEM"
        f = os.path.join(CACHE, f"dem{self.res}", t + ".tif")
        a = None
        if not os.path.exists(f) and not os.path.exists(f + ".mar"):
            try:
                get(f"https://copernicus-dem-{self.res}m.s3.amazonaws.com/{t}/{t}.tif", f, tries=3, timeout=300)
            except urllib.error.HTTPError as e:
                if e.code in (403, 404):  # solo mar: no existe la tesela
                    os.makedirs(os.path.dirname(f), exist_ok=True); open(f + ".mar", "w").close()
                else:
                    raise
        if os.path.exists(f):
            a = tifffile.imread(f).astype(np.float32)
        self.c[k] = a; self.orden.append(k)
        if len(self.orden) > 6:
            self.c.pop(self.orden.pop(0), None)
        return a

    def muestra(self, lon, lat):
        """Alturas (bilineal) en la rejilla lon (columnas) x lat (filas)."""
        import numpy as np
        Z = np.zeros((len(lat), len(lon)), np.float32)
        for la in range(math.floor(lat.min()), math.floor(lat.max()) + 1):
            for lo in range(math.floor(lon.min()), math.floor(lon.max()) + 1):
                mx = (lon >= lo) & (lon < lo + 1); my = (lat >= la) & (lat < la + 1)
                if not mx.any() or not my.any():
                    continue
                a = self.tesela(la, lo)
                if a is None:
                    continue
                h, w = a.shape
                cf = np.clip((lon[mx] - lo) * w - .5, 0, w - 1.001); rf = np.clip((la + 1 - lat[my]) * h - .5, 0, h - 1.001)
                c0 = cf.astype(int); r0 = rf.astype(int); fc = (cf - c0)[None, :]; fr = (rf - r0)[:, None]
                A = lambda r, c: a[np.ix_(r, c)]
                Z[np.ix_(my, mx)] = (A(r0, c0) * (1 - fc) + A(r0, c0 + 1) * fc) * (1 - fr) + (A(r0 + 1, c0) * (1 - fc) + A(r0 + 1, c0 + 1) * fc) * fr
        Z[Z < 0] = 0
        return Z


def _sombreado(Z, d, paleta):
    import numpy as np
    gy, gx = np.gradient(Z, d, d)

    def hs(az, alt):
        az = math.radians(az); alt = math.radians(alt)
        slope = np.arctan(2.0 * np.hypot(gx, gy)); aspect = np.arctan2(-gx, gy)
        return np.clip(np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect), 0, 1)
    H = 0.5 * hs(315, 40) + 0.3 * hs(270, 45) + 0.2 * hs(0, 50)
    st = PALETAS[paleta]
    zs = np.array([s[0] for s in st], np.float32); C = np.zeros(Z.shape + (3,), np.float32)
    for i in range(3):
        C[..., i] = np.interp(Z, zs, [s[1][i] for s in st])
    return C * (0.45 + 0.75 * H)[..., None]


def _pinta(v, dem, x0, x1, y0, y1, nx, ny, ss=1):
    """Imagen RGB del rectángulo proyectado [x0,x1]x[y0,y1] (km) a nx x ny píxeles.
    Con ss>1 calcula a más resolución y promedia (sombreado más fino y sin ruido)."""
    import numpy as np
    m = 2  # margen en píxeles para que el gradiente no corte en los bordes de tesela
    N, M = nx * ss + 2 * m, ny * ss + 2 * m
    px = (x1 - x0) / (nx * ss); py = (y1 - y0) / (ny * ss)
    xs = x0 + (np.arange(N) - m + .5) * px; ys = y0 + (np.arange(M) - m + .5) * py
    lon = v.lon0 + xs / v.KX; lat = v.lat0 - ys / v.KY
    Z = dem.muestra(lon, lat)
    C = _sombreado(Z, px * 1000, v.V["mapa"].get("paleta", "verano"))[m:-m, m:-m]
    tierra = (Z[m:-m, m:-m] > 0)
    if ss > 1:
        C = C.reshape(ny, ss, nx, ss, 3).mean(axis=(1, 3))
        tierra = tierra.reshape(ny, ss, nx, ss).any(axis=(1, 3))
    return np.clip(C, 0, 255).astype(np.uint8), tierra


def relieve(v):
    """relieve-lo.jpg (carga al instante), relieve.jpg (todo el mapa) y relieve/tFC.jpg:
    teselas con detalle fino (m.relieveDetalle, 40 m/px por defecto) que la app carga al acercar."""
    from PIL import Image
    m = v.V["mapa"]
    W, S, E, N = v.box
    x0, y0 = v.P(W, N); x1, y1 = v.P(E, S)
    dem = DEM(m.get("dem", 30))
    q = lambda im, f, cal=74: Image.fromarray(im).save(os.path.join(v.dir, f), quality=cal, optimize=True, progressive=True)
    for f, px in (("relieve-lo.jpg", 800), ("relieve.jpg", m.get("relieveAncho", 3000))):
        ny = round(px * (y1 - y0) / (x1 - x0))
        im, _ = _pinta(v, dem, x0, x1, y0, y1, px, ny, ss=2)
        q(im, f); print(" ", f, px, "x", ny)
    det = m.get("relieveDetalle", 40) / 1000
    NX, NY = round((x1 - x0) / det), round((y1 - y0) / det)
    cols, filas = math.ceil(NX / 2048), math.ceil(NY / 2048)
    tw, th = round(NX / cols), round(NY / filas)
    os.makedirs(os.path.join(v.dir, "relieve"), exist_ok=True)
    vacias, total = [], 0
    for r in range(filas):
        for c in range(cols):
            a0 = x0 + (x1 - x0) * c / cols; a1 = x0 + (x1 - x0) * (c + 1) / cols
            b0 = y0 + (y1 - y0) * r / filas; b1 = y0 + (y1 - y0) * (r + 1) / filas
            im, tierra = _pinta(v, dem, a0, a1, b0, b1, tw, th, ss=2)
            f = os.path.join(v.dir, "relieve", f"t{r}{c}.jpg")
            if not tierra.any():
                vacias.append(f"{r}{c}")
                if os.path.exists(f): os.remove(f)
                continue
            q(im, f"relieve/t{r}{c}.jpg", 70); total += os.path.getsize(f)
    print(f"  teselas {cols}x{filas} de {tw}x{th} px, {len(vacias)} de mar, {total // 1024} KB")
    rel = m.setdefault("relieve", {})
    rel.update({"lo": "relieve-lo.jpg", "hi": "relieve.jpg", "box": [round(x0, 2), round(y0, 2), round(x1 - x0, 2), round(y1 - y0, 2)],
                "teselas": {"n": [cols, filas], "px": [tw, th], "f": "relieve/t{f}{c}.jpg", "mar": vacias}})
    rel.setdefault("atribucion", "Relieve: Copernicus DEM © DLR, Airbus (UE/ESA)")


def pois(v, R):
    from shapely.geometry import LineString, Point
    from shapely.ops import unary_union
    W, S, E, N = v.box
    q = f'[out:json][timeout:120];(nwr["amenity"="fuel"]({S},{W},{N},{E});nwr["amenity"="toilets"]({S},{W},{N},{E}););out center tags;'
    raw = None
    for srv in ("https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
                "https://overpass.kumi.systems/api/interpreter"):
        try:
            raw = json.loads(get(srv, data=urllib.parse.urlencode({"data": q}).encode(), tries=2, timeout=60)); break
        except Exception as e:
            print("  Overpass no responde en", srv, "-", e)
    if raw is None:
        print("  pois.json no se ha actualizado"); return
    route = unary_union([LineString([v.P(*c) for c in r["c"]]) for r in R.values()])
    stops = [Point(v.P(p[1], p[0])) for p in v.LL.values()]
    out = []
    for e in raw["elements"]:
        t = e.get("tags", {}); lat = e.get("lat") or e["center"]["lat"]; lon = e.get("lon") or e["center"]["lon"]
        pt = Point(v.P(lon, lat)); dr = route.distance(pt); ds = min(s.distance(pt) for s in stops)
        if t.get("amenity") == "fuel":
            if dr > 0.8 or t.get("disused"):
                continue
            name = t.get("name") or t.get("brand") or ""
            if t.get("brand") and t["brand"] not in name:
                name = f"{name} ({t['brand']})" if name else t["brand"]
            out.append(["f", round(lat, 5), round(lon, 5), name, t.get("opening_hours", "")])
        else:
            if t.get("access") in ("private", "no", "customers") or not (dr < 0.4 or ds < 0.8):
                continue
            ex = ["gratis"] if t.get("fee") == "no" else ["de pago"] if t.get("fee") == "yes" else []
            if t.get("opening_hours"):
                ex.append(t["opening_hours"])
            out.append(["w", round(lat, 5), round(lon, 5), t.get("name", ""), " · ".join(ex)])
    res = []
    for o in out:
        if not any(r[0] == o[0] and abs(r[1] - o[1]) < 0.0005 and abs(r[2] - o[2]) < 0.0008 for r in res):
            res.append(o)
    json.dump(res, open(os.path.join(v.dir, "pois.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print("  pois.json:", sum(r[0] == "f" for r in res), "gasolineras,", sum(r[0] == "w" for r in res), "baños")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    v = Viaje(sys.argv[1])
    ops = set(a.lstrip("-") for a in sys.argv[2:]) or {"rutas", "mapa", "relieve", "pois"}
    print("Viaje", v.V.get("nombre"), "· zona", [round(x, 2) for x in v.box])
    R = rutas(v)
    if "mapa" in ops: mapa(v, R)
    if "relieve" in ops: relieve(v)
    if "pois" in ops: pois(v, R)
    v.guardar()
    print("Listo. Revisad el viaje en local: python3 -m http.server y abrid http://localhost:8000/?v=" + os.path.basename(v.dir))
