/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Fiches atelier : les photos sont envoyées en base64 dans la Server
    // Action. La limite par défaut (1 Mo) faisait planter l'enregistrement.
    serverActions: {
      bodySizeLimit: "15mb",
    },
    // Photo de profil des dossiers : modules natifs laissés hors du bundle,
    // modèle de détourage joint à la seule fonction qui s'en sert.
    serverComponentsExternalPackages: ["onnxruntime-node", "sharp"],
    outputFileTracingIncludes: {
      "/api/dossiers/[id]/photo": [
        "./modeles/*.onnx",
        "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/*",
      ],
    },
    outputFileTracingExcludes: {
      "/api/dossiers/[id]/photo": [
        "./node_modules/onnxruntime-node/bin/napi-v6/darwin/**",
        "./node_modules/onnxruntime-node/bin/napi-v6/win32/**",
        "./node_modules/onnxruntime-node/bin/napi-v6/linux/arm64/**",
      ],
    },
  },
};

export default nextConfig;
