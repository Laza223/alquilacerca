/** Lado largo con el que el celular manda cada foto. Coincide con el ancho más grande que se sirve. */
export const COMPRESS_MAX_SIDE = 1600;
export const COMPRESS_QUALITY = 0.82;

/** Medidas que entran en un cuadrado de `maxSide`, sin agrandar y sin deformar. */
export function fitInside(
  width: number,
  height: number,
  maxSide: number = COMPRESS_MAX_SIDE,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) throw new Error("Medidas inválidas");
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
