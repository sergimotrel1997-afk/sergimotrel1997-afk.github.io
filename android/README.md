# APK de Android (Trusted Web Activity)

La APK abre esta misma web a pantalla completa. No lleva copia de la app: cualquier cambio en la web llega solo.

- Paquete: `io.github.sergimotrel1997afk.viajes`. Verificación del dominio: `/.well-known/assetlinks.json` (huella SHA-256 de la clave de firma).
- La clave de firma no está en el repositorio: está en los archivos del proyecto (`viajes-apk/`). Sin ella no se puede publicar una actualización que se instale encima.

Regenerar (solo hace falta si cambia el nombre, el icono, los colores o la versión de Android):

```
npm i -g @bubblewrap/cli          # con JDK 17 y Android SDK configurados en ~/.bubblewrap/config.json
cd android && bubblewrap update   # sube appVersionCode
BUBBLEWRAP_KEYSTORE_PASSWORD=... BUBBLEWRAP_KEY_PASSWORD=... bubblewrap build --skipPwaValidation
```
