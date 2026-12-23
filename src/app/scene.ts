import { makeSprites } from './gems';

/** ฉากหลังเมนู: ทะเลทรายยามเย็น วาดด้วย SVG ไม่ต้องโหลดภาพ คมทุกขนาดจอ */
export const SCENE = `<svg class="scene" viewBox="0 0 400 800" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f7e7c9"/><stop offset=".3" stop-color="#f5cd9f"/><stop offset=".52" stop-color="#e8987a"/>
  </linearGradient></defs>
  <rect width="400" height="800" fill="url(#sky)"/>
  <path d="M0 392H38L48 372H112L122 398H196L206 384H262L270 402H318L328 366H384L392 380H400V800H0Z" fill="#cf7a5e"/>
  <path d="M0 418H22L34 404H74L88 428H168L182 412H236L250 432H300L314 408H356L368 424H400V800H0Z" fill="#a9523f"/>
  <path d="M0 446C60 432 110 452 176 444S300 434 400 450V800H0Z" fill="#74362e"/>
  <path d="M0 486C90 470 150 492 230 480S350 474 400 484V800H0Z" fill="#46241f"/>
</svg>`;

/** ดวงอาทิตย์เทอร์ควอยซ์ล้อมด้วยหินเม็ดเล็ก ใช้ภาพหินชุดเดียวกับในเกม */
export function medallion(): string {
  const big = makeSprites(420)[0].toDataURL();
  const small = makeSprites(80).map((c) => c.toDataURL());
  const order = [1, 2, 4, 3];
  const ring = Array.from({ length: 16 }, (_, i) => `<img src="${small[order[i % 4]]}" alt="" style="--a:${i * 22.5}deg">`).join('');
  return `<div class="medallion" aria-hidden="true"><div class="ring">${ring}</div><img class="sun" src="${big}" alt=""></div>`;
}

let icons: string[] | null = null;
/** ภาพหินสีเดียวสำหรับตกแต่งปุ่ม */
export const gemIcon = (color: number): string =>
  `<img class="gem" src="${(icons ??= makeSprites(120).map((c) => c.toDataURL()))[color]}" alt="">`;
