/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['lucide-react', 'recharts'],
  serverExternalPackages: ['express', 'pdfkit', 'pg', 'bwip-js', 'pngjs', 'jpeg-js'],
  outputFileTracingIncludes: { '/api/*': ['./migrations/001_domain.sql'] },
  async rewrites() {
    return {beforeFiles: process.env.API_INTERNAL_URL ? [{ source: '/api/:path*', destination: `${process.env.API_INTERNAL_URL}/api/:path*` }] : []};
  }
};

module.exports = nextConfig;
