#!/usr/bin/env python3
"""Prepara el mapa de un viaje a partir de su viaje.json.

Uso:  python3 herramientas/preparar_viaje.py viajes/<id> [--rutas] [--mapa] [--relieve] [--pois]
      (sin opciones hace todo)

Lee viajes/<id>/viaje.json y genera, en la misma carpeta:
  mapa.json        costa, lagos, paradas, rutas, pueblos y zonas, ya proyectados
  relieve.jpg      relieve sombreado (Copernicus DEM 90 m), y relieve-lo.jpg en baja resolución
  pois.json        gasolineras y baños de OpenStreetMap cerca de la ruta
  fuente/rutas.json  rutas en coche de OSRM sin simplificar (caché: se reutilizan)
Y completa en viaje.json: proyeccion, mapa.relieve.box y mapa.zonaSatelite si faltan.

Necesita: pip install shapely tifffile imagecodecs pillow numpy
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


def mapa(v, R):
    from shapely.geometry import shape, box, LineString
    from shapely.ops import unary_union, transform
    B = box(*v.box)
    pr = lambda g: transform(lambda x, y, z=None: v.P(x, y), g)

    def path(g, tol, minA):
        g = pr(g.intersection(B)).simplify(tol, preserve_topology=True)
        gs = [g] if g.geom_type == "Polygon" else list(getattr(g, "geoms", []))
        out = []
        for p in gs:
            if p.geom_type != "Polygon" or p.area < minA:
                continue
            for ring in [p.exterior, *p.interiors]:
                c = list(ring.coords)
                out.append("M" + " ".join(f"{x:.1f},{y:.1f}" for x, y in c[:-1]) + "Z")
        return "".join(out)

    tol = max(0.2, (v.box[2] - v.box[0]) * v.KX / 1000)
    land = unary_union([shape(f["geometry"]) for f in ne("ne_10m_land")["features"] if shape(f["geometry"]).intersects(B)])
    lakes = [shape(f["geometry"]) for n in ("ne_10m_lakes", "ne_10m_lakes_europe") for f in ne(n)["features"] if shape(f["geometry"]).intersects(B)]
    G = {"land": path(land, tol, 1.5), "lakes": path(unary_union(lakes), tol * 0.6, 1.5) if lakes else ""}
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


def relieve(v):
    import numpy as np, tifffile
    from PIL import Image
    W, S, E, N = v.box
    m = v.V["mapa"]
    ancho_km = (E - W) * v.KX
    for nombre, px in (("relieve.jpg", m.get("relieveAncho", 2750)), ("relieve-lo.jpg", 700)):
        res = ancho_km / px
        nx = int(round((E - W) * v.KX / res)); ny = int(round((N - S) * v.KY / res))
        lon = W + (np.arange(nx) + .5) / nx * (E - W); lat = N - (np.arange(ny) + .5) / ny * (N - S)
        Z = np.zeros((ny, nx), np.float32)
        for la in range(math.floor(S), math.floor(N) + 1):
            for lo in range(math.floor(W), math.floor(E) + 1):
                ns, ew = ("N" if la >= 0 else "S"), ("E" if lo >= 0 else "W")
                t = f"Copernicus_DSM_COG_30_{ns}{abs(la):02d}_00_{ew}{abs(lo):03d}_00_DEM"
                f = os.path.join(CACHE, "dem", t + ".tif")
                if not os.path.exists(f):
                    try:
                        get(f"https://copernicus-dem-90m.s3.amazonaws.com/{t}/{t}.tif", f, tries=2)
                    except Exception:
                        continue  # mar: no hay tesela
                a = tifffile.imread(f).astype(np.float32)
                h, w = a.shape
                mx = (lon >= lo) & (lon < lo + 1); my = (lat >= la) & (lat < la + 1)
                if not mx.any() or not my.any():
                    continue
                cf = np.clip((lon[mx] - lo) * w - .5, 0, w - 1.001); rf = np.clip((la + 1 - lat[my]) * h - .5, 0, h - 1.001)
                c0 = cf.astype(int); r0 = rf.astype(int); fc = (cf - c0)[None, :]; fr = (rf - r0)[:, None]
                A = lambda r, c: a[np.ix_(r, c)]
                Z[np.ix_(my, mx)] = (A(r0, c0) * (1 - fc) + A(r0, c0 + 1) * fc) * (1 - fr) + (A(r0 + 1, c0) * (1 - fc) + A(r0 + 1, c0 + 1) * fc) * fr
        Z[Z < 0] = 0
        d = res * 1000
        gy, gx = np.gradient(Z, d, d)

        def hs(az, alt):
            az = math.radians(az); alt = math.radians(alt)
            slope = np.arctan(2.0 * np.hypot(gx, gy)); aspect = np.arctan2(-gx, gy)
            return np.clip(np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect), 0, 1)
        H = 0.5 * hs(315, 40) + 0.3 * hs(270, 45) + 0.2 * hs(0, 50)
        st = PALETAS[m.get("paleta", "verano")]
        zs = np.array([s[0] for s in st], np.float32); C = np.zeros(Z.shape + (3,), np.float32)
        for i in range(3):
            C[..., i] = np.interp(Z, zs, [s[1][i] for s in st])
        out = np.clip(C * (0.45 + 0.75 * H)[..., None], 0, 255).astype(np.uint8)
        Image.fromarray(out).save(os.path.join(v.dir, nombre), quality=72, optimize=True, progressive=True)
        print(" ", nombre, out.shape[1], "x", out.shape[0])
    x0, y0 = v.P(W, N); x1, y1 = v.P(E, S)
    rel = m.setdefault("relieve", {})
    rel.update({"lo": "relieve-lo.jpg", "hi": "relieve.jpg", "box": [round(x0, 2), round(y0, 2), round(x1 - x0, 2), round(y1 - y0, 2)]})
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
