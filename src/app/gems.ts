// วาดหินแต่ละสีไว้ล่วงหน้าเป็นภาพ แล้วแปะซ้ำทุกเฟรม เร็วกว่าไล่ไล่เฉดใหม่ 80 เม็ดต่อเฟรมมาก
// ทุกสีมีรูปทรงต่างกันด้วย คนแยกสียากหรือจอกลางแดดก็ยังเล่นได้
export interface Look { base: string; light: string; dark: string; vein: string }

export const LOOKS: Look[] = [
  { base: '#19b3a8', light: '#74e6d8', dark: '#08736f', vein: '#0a5452' }, // เทอร์ควอยซ์
  { base: '#d63d2a', light: '#ff8a6b', dark: '#85170f', vein: '#8f2015' }, // ปะการัง
  { base: '#f0a818', light: '#ffe07a', dark: '#a35f06', vein: '#b3710c' }, // อำพัน
  { base: '#3257cf', light: '#86a6ff', dark: '#142a7d', vein: '#e3bd58' }, // ลาพิส
  { base: '#ece3d3', light: '#ffffff', dark: '#a3937c', vein: '#c2b299' }, // เปลือกหอย
];

function polygon(p: Path2D, sides: number, r: number, turn: number): void {
  for (let i = 0; i < sides; i++) {
    const a = turn + (i * 2 * Math.PI) / sides;
    p.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  p.closePath();
}

function shape(color: number, r: number): Path2D {
  const p = new Path2D();
  if (color === 0) p.arc(0, 0, r, 0, Math.PI * 2);
  else if (color === 1) p.roundRect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76, r * 0.3);
  else if (color === 2) polygon(p, 4, r * 1.1, 0);
  else if (color === 3) polygon(p, 6, r * 1.04, Math.PI / 6);
  else p.ellipse(0, 0, r * 0.74, r, 0, 0, Math.PI * 2);
  return p;
}

const VEINS = [[-0.9, -0.3, -0.3, 0, 0.1, -0.25, 0.4, 0.25, 0.95, 0.1], [-0.3, 0, -0.45, 0.5, -0.1, 0.95], [0.4, 0.25, 0.3, 0.9]];

export function makeSprites(size: number): HTMLCanvasElement[] {
  return LOOKS.map((look, color) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.max(1, Math.round(size));
    const c = canvas.getContext('2d')!;
    c.translate(canvas.width / 2, canvas.height / 2);
    const r = size * 0.415;
    c.lineJoin = 'round';
    // ขอบเงินแบบตัวเรือนเครื่องประดับ
    const outer = shape(color, r);
    const silver = c.createLinearGradient(-r, -r, r, r);
    silver.addColorStop(0, '#f4f5f2');
    silver.addColorStop(0.5, '#8d908e');
    silver.addColorStop(1, '#d6d8d4');
    c.strokeStyle = silver;
    c.lineWidth = size * 0.07;
    c.stroke(outer);
    const fill = c.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.15);
    fill.addColorStop(0, look.light);
    fill.addColorStop(0.45, look.base);
    fill.addColorStop(1, look.dark);
    c.fillStyle = fill;
    c.fill(outer);
    c.save();
    c.clip(outer);
    c.strokeStyle = look.vein;
    c.globalAlpha = color === 0 ? 0.6 : 0.28;
    c.lineWidth = Math.max(1, size * 0.022);
    c.rotate(color * 1.3);
    for (const v of VEINS) {
      c.beginPath();
      for (let i = 0; i < v.length; i += 2) c.lineTo(v[i] * r, v[i + 1] * r);
      c.stroke();
    }
    c.restore();
    c.fillStyle = 'rgba(255,255,255,.6)';
    c.beginPath();
    c.ellipse(-r * 0.3, -r * 0.42, r * 0.25, r * 0.12, -0.5, 0, Math.PI * 2);
    c.fill();
    return canvas;
  });
}
