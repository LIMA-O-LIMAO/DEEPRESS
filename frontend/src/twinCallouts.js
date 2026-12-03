// Layout em pixels do viewport. O modelo 3D e os seus pontos de medição não mudam.
const RAILS = [
  ["P-TPT", "P-JUS-CKGL", "P-ANULAR"],
  ["P-TPT-V", "P-MON-CKP"],
];
const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));

export function layoutTwinCallouts(points, width, height) {
  if (width <= 0 || height <= 0) return [];
  const inset = width < 420 ? 9 : clamp(width * 0.105, 12, 150);
  const top = 54;
  const bottom = height - 65;
  const result = [];
  for (const [side, tags] of RAILS.entries()) {
    const items = tags.map((tag) => points.find((point) => point.tag === tag && point.visible))
      .filter((point) => point && point.width > 0 && point.height > 0);
    if (!items.length) continue;
    const sum = items.reduce((total, item) => total + item.height, 0);
    // A margem do topo/rodapé protege os títulos e os controles da câmera.
    const gap = items.length > 1 ? clamp((bottom - top - sum) / (items.length - 1), 4, 14) : 0;
    let cursor = top;
    const packed = items.map((item) => {
      const y = Math.max(cursor, item.y - item.height / 2);
      cursor = y + item.height + gap;
      return { ...item, top: y };
    });
    // Se as caixas chegaram ao rodapé, redistribuir de baixo para cima.
    cursor = bottom;
    for (let i = packed.length - 1; i >= 0; i--) {
      const item = packed[i];
      item.top = Math.min(item.top, cursor - item.height);
      cursor = item.top - gap;
    }
    const shift = Math.max(0, top - packed[0].top);
    for (const item of packed) {
      const x = side === 0 ? inset : width - inset - item.width;
      const y = item.top + shift;
      // Conectar o ponto projetado à borda mais próxima da caixa.
      const ax = clamp(item.x, 1, width - 1);
      const ay = clamp(item.y, 1, height - 1);
      const ex = clamp(ax, x, x + item.width);
      const ey = clamp(ay, y, y + item.height);
      result.push({ tag: item.tag, x, y, ax, ay, ex, ey });
    }
  }
  return result;
}
