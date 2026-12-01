# ViajApp

Web app de itinerarios de viaje. Una sola base de código para todos los viajes: cada viaje es una carpeta de datos dentro de `viajes/`. Funciona sin conexión (abrid la página una vez con cobertura y añadidla a la pantalla de inicio).

Enlace: https://sergimotrel1997-afk.github.io/ (el antiguo /highlands-app/ redirige aquí).

- Sin parámetros (o con `?inicio`) muestra la portada con todos los viajes, pasados y futuros. Si en `viajes/index.json` hay un viaje `directo`, se abre ese.
- `?v=<id>` abre un viaje concreto. Los enlaces de grupo son `?v=<id>&g=<grupo>`; los antiguos `?g=<grupo>` abren el viaje `legado`.

Cada viaje tiene: ruta por días con paradas, mapa propio (plano, relieve sin conexión o satélite), barra de horas de luz, siguiente parada y modo en ruta con GPS, retraso y paradas a recortar, tiempo y estado de las carreteras, auroras y puntos oscuros, gasolineras y baños, grupo sincronizado (Firebase) y consejos con lista de preparativos.

## Estructura

```
index.html            estilos y esqueleto
app.js                motor común: portada y viaje
sw.js                 guarda la app y los viajes próximos para usar sin conexión
fuentes.css           tipografía Barlow incrustada
vendor/               Firebase (grupo)
viajes/index.json     lista de viajes + configuración común (Firebase, viaje directo)
viajes/<id>/
  viaje.json          itinerario y configuración del viaje (lo que se escribe a mano)
  mapa.json           generado: costa, lagos, paradas y rutas proyectados
  pois.json           generado: gasolineras y baños de OpenStreetMap
  relieve.jpg         generado: relieve sombreado (y relieve-lo.jpg)
  fuente/             datos en bruto (rutas OSRM sin simplificar)
herramientas/preparar_viaje.py   genera mapa.json, relieve y pois.json desde viaje.json
```

## Añadir un viaje

1. Cread `viajes/<id>/viaje.json` copiando el de `highlands` como modelo. Lo mínimo:
   - `nombre`, `zonaHoraria` (p. ej. `Europe/Madrid`), `luz` (inicio y fin del día, alba, amanecer, ocaso, noche).
   - `lugares`: cada parada con su identificador y `[lat, lon]`.
   - `dias`: cada día con `id`, `tab`, `sub`, `title`, `meta`, `fecha` (AAAA-MM-DD) y `stops`.
   - Cada parada: `t` hora, `n` nombre, `l` luz (`dawn`, `day`, `dusk`, `night`), `q` búsqueda de Google Maps, `pt` lugar, `leg` tramo desde la parada anterior (`"a>b"`), `d` descripción, y opcionales `price`, `next`, `opciones`, `alt`.
   - En `nombresMaps`, el nombre exacto del sitio en Google Maps para cada `q` (coordenadas solo en paradas genéricas, como una orilla).
   - Opcional: `mapa.pueblos` y `mapa.zonas` (etiquetas del mapa, `[lat, lon]`), `mapa.paleta` (`verano` o `invierno`), `tiempo` (puertos a vigilar por día en `puertos`, enlaces, aviso de viento), `auroras`, `grupo`, `consejos`, `radios` (metros para dar por llegada una parada), y por día `clave` (parada que hay que alcanzar con luz), `recortes`, `regreso`, `nieve`, `alternativo`.
2. Generad el mapa: `pip install shapely tifffile imagecodecs pillow numpy` y `python3 herramientas/preparar_viaje.py viajes/<id>`.
3. Añadid el viaje a `viajes/index.json` (`id`, `nombre`, `destino`, `ini`, `fin`, `color`, `resumen`).
4. Probad en local con `python3 -m http.server` y `http://localhost:8000/?v=<id>`, y subid los cambios.

No hace falta tocar `app.js` ni `sw.js`: el service worker guarda solo los viajes nuevos y los que estén en curso.

## Créditos

Mapa: Natural Earth. Relieve: Copernicus WorldDEM-90 © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, proporcionado bajo COPERNICUS por la UE y la ESA. Satélite: Esri World Imagery. Rutas: OpenStreetMap (OSRM). Gasolineras y baños: OpenStreetMap. Tiempo: Open-Meteo. Auroras: NOAA SWPC y AuroraWatch UK. Tipografía Barlow (SIL Open Font License).
