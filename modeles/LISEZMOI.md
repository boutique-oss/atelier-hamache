# Modèle de détourage

`detourage-isnet-int8.onnx` : ISNet « general use » (projet DIS, licence Apache 2.0),
version publiée par rembg (`isnet-general-use.onnx`, 170 Mo), compressée en 8 bits
(44 Mo) avec `onnxruntime.quantization.quantize_dynamic(..., weight_type=QUInt8)`.

Il tourne dans l'ERP lui-même (`lib/detourage.ts`) : pas d'abonnement, pas de clé,
et les photos ne partent chez aucun prestataire de détourage.
