/** @type {import('next').NextConfig} */
const nextConfig = {
  // A test build can go to its own folder (NEXT_DIST_DIR) so it doesn't touch a running dev server's .next.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  // SEO 2026-12-09: /auto-apply and /auto-apply-jobs were near-copies competing for "auto apply (jobs)"; Google kept
  // switching between them (and both slipped). One page now: /auto-apply.
  async redirects() {
    return [{ source: '/auto-apply-jobs', destination: '/auto-apply', permanent: true }];
  },
  productionBrowserSourceMaps: false,
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      '@mui/material',
      '@mui/icons-material',
      'recharts',
      'date-fns',
      'motion',
      '@radix-ui/react-accordion',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-avatar',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-popover',
      '@radix-ui/react-select',
      '@radix-ui/react-tabs',
      '@radix-ui/react-tooltip',
      '@radix-ui/react-scroll-area',
      '@radix-ui/react-switch',
    ],
  },
};

export default nextConfig;
