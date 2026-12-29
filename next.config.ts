import type { NextConfig } from "next";

const storageUrl = process.env.SUPABASE_URL;
const storageBucket = process.env.SUPABASE_STORAGE_BUCKET;

const nextConfig: NextConfig = {
  images: {
    remotePatterns:
      storageUrl && storageBucket
        ? [
            new URL(
              `/storage/v1/object/public/${encodeURIComponent(storageBucket)}/products/**`,
              storageUrl,
            ),
            new URL(
              `/storage/v1/object/public/${encodeURIComponent(storageBucket)}/shop/**`,
              storageUrl,
            ),
          ]
        : [],
  },
};

export default nextConfig;
