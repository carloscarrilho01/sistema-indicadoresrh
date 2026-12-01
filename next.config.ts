import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Todas as telas dependem do usuário logado (sessão/empresa), então renderizamos
  // sob demanda em vez de usar Cache Components / pré-renderização parcial.
  cacheComponents: false,
  partialPrefetching: false,
  experimental: {
    // Upload de fotos/materiais das ações de endomarketing (até ~25 MB por envio)
    serverActions: { bodySizeLimit: "26mb" },
    proxyClientMaxBodySize: "26mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
