# Clave de firma del widget

`appcasa-widget.p12` es la clave fija con la que se firman todas las versiones del APK del widget. Está incluida en el repositorio a propósito: el APK es público y así cualquier compilación (local o GitHub Actions) usa la misma firma. Gracias a eso, las versiones nuevas se instalan encima de las anteriores sin desinstalar y conservan la sesión.

- Formato: PKCS12
- Alias: `appcasa-widget`
- Contraseña del almacén y de la clave: `appcasa-widget`
- Titular: `CN=AppCasa Widget, OU=Casa, O=AppCasa, C=ES`
- Huella SHA-256: `04:49:E8:52:BC:DD:92:BA:31:F9:EE:9A:5B:F8:FD:80:90:F9:80:A2:63:72:30:27:F1:EE:D0:69:C5:7B:7E:4B`
- Validez: hasta 2054

No es una clave secreta ni debe usarse para nada más. **No borres este archivo**: si se pierde o se cambia, las versiones siguientes no se podrán instalar encima de las anteriores.

La configuración de firma está en `android/app/build.gradle.kts` (bloque `signingConfigs`). El flujo de GitHub compila con `./gradlew :app:assembleRelease`, que usa esta clave.
