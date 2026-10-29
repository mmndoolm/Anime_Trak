# Mi Lista

App para organizar los animes, mangas y novelas que has visto o leído.

- Lista con tarjetas (foto, nombre, capítulo, temporada, género).
- Al tocar una tarjeta se abre la ventana de detalle (+1 capítulo, editar, eliminar).
- Al agregar, la portada y el género se buscan solos en AniList; puedes cambiar la foto
  (buscar otra, elegir de tu galería o pegar un enlace).
- Los datos se guardan en el teléfono.

## Generar el APK (sin instalar nada, desde el celular)

1. Crea una cuenta en github.com y un repositorio nuevo (privado está bien).
2. Sube TODO el contenido de esta carpeta (incluida la carpeta oculta `.github`).
3. Ve a la pestaña **Actions** → **Generar APK** → **Run workflow**.
4. Espera unos 5 minutos. Entra a la ejecución terminada y descarga **mi-lista-apk**.
5. Descomprime el .zip, abre `app-debug.apk` e instálalo (permite "instalar apps de orígenes desconocidos").

## Generar el APK en tu computadora

Necesitas Node 18+, Java 17 y Android Studio (SDK).

```
npm install
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```

El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

## Probar rápido

Abre `www/index.html` en el navegador.
