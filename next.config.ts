import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ssh2 loads optional native bindings that must not be traced/bundled.
  serverExternalPackages: ['ssh2', 'ssh2-sftp-client'],
};

export default nextConfig;
