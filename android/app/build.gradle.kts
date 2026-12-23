plugins {
    id("com.android.application")
}

android {
    namespace = "com.cibervanon.appcasa.widget"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.cibervanon.appcasa.widget"
        minSdk = 26
        targetSdk = 34
        versionCode = 2
        versionName = "1.0.1"
    }

    signingConfigs {
        create("release") {
            // Clave fija del proyecto, incluida en el repositorio a propósito: así cualquier
            // compilación (local o GitHub Actions) firma con la misma clave y las versiones
            // nuevas se instalan encima de las anteriores sin desinstalar ni perder la sesión.
            // No es una clave secreta: el APK se distribuye en un repositorio público.
            storeFile = rootProject.file("keystore/appcasa-widget.p12")
            storePassword = "appcasa-widget"
            keyAlias = "appcasa-widget"
            keyPassword = "appcasa-widget"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
