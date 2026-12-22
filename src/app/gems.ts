// วาดหินแต่ละสีไว้ล่วงหน้าเป็นภาพ แล้วแปะซ้ำทุกเฟรม เร็วกว่าไล่ไล่เฉดใหม่ 80 เม็ดต่อเฟรมมาก
// ทุกสีมีรูปทรงต่างกันด้วย คนแยกสียากหรือจอกลางแดดก็ยังเล่นได้
export interface Look { base: string; light: string; dark: string; vein: string }

export const LOOKS: Look[] = [
  { base: '#5fc3b6', light: '#a5e6dc', dark: '#3c9d93', vein: '#2f8079' }, // เทอร์ควอยซ์
  { base: '#e07b69', light: '#f6b3a2', dark: '#bd5747', vein: '#b04e40' }, // ปะการัง
  { base: '#efc063', light: '#fbe3a6', dark: '#cf9638', vein: '#c08a34' }, // อำพัน
  { base: '#6c8bd6', light: '#aabff0', dark: '#4864b0', vein: '#e8d49a' }, // ลาพิส
  { base: '#f2e9dc', light: '#fffdf8', dark: '#cfc0ab', vein: '#cbbba4' }, // เปลือกหอย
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
    const r = size * 0.43;
    c.lineJoin = 'round';
    const outer = shape(color, r);
    const fill = c.createRadialGradient(-r * 0.3, -r * 0.4, 0, 0, 0, r * 1.25);
    fill.addColorStop(0, look.light);
    fill.addColorStop(0.5, look.base);
    fill.addColorStop(1, look.dark);
    c.fillStyle = fill;
    c.fill(outer);
    c.save();
    c.clip(outer);
    c.strokeStyle = look.vein;
    c.globalAlpha = color === 0 ? 0.4 : 0.16;
    c.lineWidth = Math.max(1, size * 0.022);
    c.rotate(color * 1.3);
    for (const v of VEINS) {
      c.beginPath();
      for (let i = 0; i < v.length; i += 2) c.lineTo(v[i] * r, v[i + 1] * r);
      c.stroke();
    }
    c.restore();
    // แสงฟุ้งแทนจุดขาวคม ให้ผิวดูนวลแบบหินขัด ไม่ใช่แก้ว
    c.save();
    c.clip(outer);
    const glow = c.createRadialGradient(-r * 0.32, -r * 0.45, 0, -r * 0.32, -r * 0.45, r * 0.6);
    glow.addColorStop(0, 'rgba(255,255,255,.5)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = glow;
    c.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
    c.restore();
    return canvas;
  });
}
