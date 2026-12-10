import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AuthProvider } from "@/features/autenticacion";
import { SincronizadorAparienciaRuta } from "@/components/SincronizadorAparienciaRuta";
import "./globals.css";

// Fuentes servidas localmente desde los paquetes @fontsource (subset latin), sin depender
// de Google Fonts en el build. Rutas relativas a este archivo (src/app/layout.tsx); next/font
// exige valores literales en sus opciones, por eso las rutas van completas.

// Títulos, encabezados y cifras KPI: Plus Jakarta Sans
const plusJakartaSans = localFont({
  src: [
    { path: "../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-plus-jakarta",
  display: "swap",
});

// Texto general / UI: Inter
const inter = localFont({
  src: [
    { path: "../../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

// Códigos, SKUs y consecutivos: IBM Plex Mono
const ibmPlexMono = localFont({
  src: [
    { path: "../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

const anton = localFont({
  src: [{ path: "../../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2", weight: "400", style: "normal" }],
  variable: "--font-anton",
  display: "swap",
});

const archivo = localFont({
  src: [{ path: "../../node_modules/@fontsource/archivo/files/archivo-latin-900-normal.woff2", weight: "900", style: "normal" }],
  variable: "--font-archivo",
  display: "swap",
});

// Fuente base de toda la interfaz (sans geométrica), login incluido. Fuente variable (eje wght).
const outfit = localFont({
  src: [
    {
      path: "../../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2",
      weight: "100 900",
      style: "normal",
    },
  ],
  variable: "--font-ui",
  display: "swap",
});

const bodoni = localFont({
  src: [
    { path: "../../node_modules/@fontsource/bodoni-moda/files/bodoni-moda-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "../../node_modules/@fontsource/bodoni-moda/files/bodoni-moda-latin-700-italic.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-bodoni",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Inventa — Administración, Ventas & Logística a otro nivel",
  description:
    "Sistema ERP / POS multi-sucursal para cadenas comerciales, inventario multi-almacén y facturación electrónica.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

// Las claves de localStorage van en literal porque este script inline no puede
// importar módulos. Fuente de verdad: src/lib/storage-keys.ts (STORAGE_KEYS y
// LEGACY_STORAGE_KEYS); si cambias una allí, cámbiala también aquí.
const scriptInicializacionTema = `
(function() {
  // Migración del rebrand Warengine → Inventa: va antes de las lecturas para evitar parpadeo.
  try {
    var claves = ['tema', 'paleta', 'fondo', 'paleta-custom', 'paleta-custom-vars'];
    for (var i = 0; i < claves.length; i++) {
      var vieja = 'warengine-' + claves[i];
      var nueva = 'inventa-' + claves[i];
      var valor = localStorage.getItem(vieja);
      if (valor !== null && localStorage.getItem(nueva) === null) {
        localStorage.setItem(nueva, valor);
      }
      if (valor !== null) localStorage.removeItem(vieja);
    }
  } catch (e) {}
  try {
    var d = document.documentElement;
    var ruta = window.location.pathname || '/';
    var esPanel = /^\/(dashboard|admin-sucursal|vendedor-b2b|pos)(\/|$)/.test(ruta);
    var tema = localStorage.getItem('inventa-tema') || 'dark';
    if (esPanel) {
      var paleta = localStorage.getItem('inventa-paleta') || 'zafiro';
      var fondo = localStorage.getItem('inventa-fondo') || 'malla';
      var transpRaw = localStorage.getItem('inventa-transparencia-cards');
      if (transpRaw !== null) {
        var transp = Math.max(0, Math.min(95, Number(transpRaw)));
        if (!isNaN(transp)) {
          d.style.setProperty('--card-opacidad', (100 - transp) + '%');
        }
      }
      d.setAttribute('data-paleta', paleta);
      d.setAttribute('data-fondo', fondo);
      if (paleta === 'personalizada' || paleta === 'empresa') {
        // 'empresa' = paleta generada del color del logo de la empresa (MarcaEmpresaProvider).
        var varsRaw = localStorage.getItem(paleta === 'empresa' ? 'inventa-paleta-empresa-vars' : 'inventa-paleta-custom-vars');
        if (varsRaw) {
          var varsObj = JSON.parse(varsRaw);
          for (var k in varsObj) {
            if (Object.prototype.hasOwnProperty.call(varsObj, k)) {
              d.style.setProperty(k, varsObj[k]);
            }
          }
        }
      }
    } else {
      d.setAttribute('data-paleta', 'zafiro');
      d.setAttribute('data-fondo', 'malla');
      d.style.removeProperty('--card-opacidad');
    }
    if (tema === 'light') {
      d.classList.add('light');
      d.classList.remove('dark');
    } else {
      d.classList.add('dark');
      d.classList.remove('light');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      data-paleta="zafiro"
      data-fondo="malla"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${inter.variable} ${ibmPlexMono.variable} ${anton.variable} ${archivo.variable} ${outfit.variable} ${bodoni.variable} dark h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptInicializacionTema }} />
      </head>
      <body className="min-h-full flex flex-col bg-bg text-text font-sans overflow-x-hidden selection:bg-brand-500 selection:text-btn-primario-texto">
        <SincronizadorAparienciaRuta />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}

