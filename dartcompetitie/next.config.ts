import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // PGlite (lokale database voor ontwikkelen) niet bundelen
  serverExternalPackages: ['@electric-sql/pglite', 'exceljs'],
  experimental: { serverActions: { bodySizeLimit: '5mb' } },
};

export default nextConfig;
