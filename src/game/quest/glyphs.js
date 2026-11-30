// Glifos de la misión como trazos SVG (caja de 24 × 24). Se usan igual en el
// HUD (<path d>) y en las texturas de canvas (Path2D).
export const GLYPH_PATHS = {
  // Ola que rompe
  wave: "M2 17c2.5 0 3.5-7 9-7 3.2 0 4.6 3 2.6 4.6-1.6 1.2-3.6-.2-2.6-1.8 M2 21c2.6 0 4-1.6 6.6-1.6S12.6 21 15.2 21s4-1.6 6.6-1.6",
  // Tres ondas
  waves: "M3 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0 M3 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0 M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0",
  // Llama
  flame: "M12 2.5c.8 4 6 6 6 11.5a6 6 0 0 1-12 0c0-3 1.8-4.6 2.2-7.2 1.8 1.2 2.8 3 2.8 5 1.4-2.2 1.4-5.6 1-9.3z",
  // Espiral de viento
  spiral: "M12 12a1.2 1.2 0 0 1 2.4 0 2.4 2.4 0 0 1-4.8 0 3.8 3.8 0 0 1 7.6 0 5.2 5.2 0 0 1-10.4 0 6.6 6.6 0 0 1 13.2 0",
  // Estrella de cuatro puntas
  star: "M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z",
  // Tridente (clave del arco)
  trident: "M12 22V7 M5.5 3.5v4.2a6.5 6.5 0 0 0 13 0V3.5 M12 2.5l-1.6 3.2h3.2z M5.5 3.5l-1.2 1.8 M18.5 3.5l1.2 1.8 M9 20h6",
};
