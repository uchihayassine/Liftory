import type { NextConfig } from 'next';

// The app has no server: it is exported as static files and runs entirely on the device.
const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default config;
