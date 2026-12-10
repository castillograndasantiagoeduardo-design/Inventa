import type { NextConfig } from "next";

/**
 * API_ORIGIN (opcional, solo despliegue): origen público de la API, ej. https://inventa-api.onrender.com.
 * Si está definido, /backend/* se reenvía a la API desde el mismo dominio del frontend, de modo que
 * las cookies HttpOnly de sesión quedan en el dominio de la web (los subdominios de onrender.com son
 * sitios distintos y no comparten cookies). Se usa junto con NEXT_PUBLIC_API_URL=/backend.
 * Los rewrites se fijan al compilar: cambiar API_ORIGIN exige volver a construir el frontend.
 * Sin API_ORIGIN (desarrollo local) no hay rewrite y todo funciona como antes.
 */
const apiOrigin = process.env.API_ORIGIN?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Permite que Next.js compile archivos de @inventa/contracts,
  // instalado localmente desde Shared/contracts/.
  transpilePackages: ["@inventa/contracts"],

  async rewrites() {
    if (!apiOrigin) return [];
    return [{ source: "/backend/:path*", destination: `${apiOrigin}/:path*` }];
  },
};

export default nextConfig;
