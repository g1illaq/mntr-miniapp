import type { NextConfig } from "next";
import { OPEN_TO_ALL } from "./lib/open";

const nextConfig: NextConfig = {
  // Подпись Telegram лежит после # в адресе, браузер переносит её при переходе сам
  redirects: async () => (OPEN_TO_ALL ? [{ source: "/", destination: "/next", permanent: false }] : []),
};

export default nextConfig;
