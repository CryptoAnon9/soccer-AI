// Pure-JS core of the "qrcode" package (no canvas/Node bits), used to draw invite QR codes.
declare module "qrcode/lib/core/qrcode" {
  export function create(text: string, options?: { errorCorrectionLevel?: "L" | "M" | "Q" | "H" }): {
    modules: { size: number; get(row: number, col: number): number | boolean };
  };
}
