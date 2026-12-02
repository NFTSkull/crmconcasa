import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["docx"],
  // Pausa reversible del módulo Compra de casas; conserva datos y código.
  async redirects() {
    return [
      { source: "/asesor/casas/:path*", destination: "/asesor", permanent: false },
      { source: "/admin/casas/:path*", destination: "/admin", permanent: false },
    ];
  },
};

export default nextConfig;
