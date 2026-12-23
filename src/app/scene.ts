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

const line = (body: string) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

// วาดเองแทนอีโมจิ เพราะอีโมจิหน้าตาต่างกันตามเครื่อง และสีไม่เปลี่ยนตามปุ่มที่เลือก
export const LEVEL_ICON = {
  50: line('<path d="M4 10h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h1.500a2.500 2.500 0 0 1 0 5H16M8 3c-1 1.300 1 2.200 0 3.500M12 3c-1 1.300 1 2.200 0 3.500"/>'), // แก้วกาแฟ
  100: line('<path d="M9 4V2.500M3.800 6.200 2.700 5.100M14.200 6.200l1.100-1.100M2.500 11H1.500M5.600 12.600A4 4 0 1 1 12.700 9.500"/><path d="M9 20a3.500 3.500 0 0 1 0-7 5 5 0 0 1 9.500 1.200A3 3 0 0 1 18.500 20z"/>'), // แดดบ่ายกับเมฆ
  200: line('<path d="M3 12a9 9 0 0 1 18 0zM12 3v-.5M12 12v9M8 12c0-4 1.500-7.500 4-9 2.500 1.500 4 5 4 9M6 21h12"/>'), // ร่มชายหาด
} as const;

let icons: string[] | null = null;
/** ภาพหินสีเดียวสำหรับตกแต่งปุ่ม */
export const gemIcon = (color: number): string =>
  `<img class="gem" src="${(icons ??= makeSprites(120).map((c) => c.toDataURL()))[color]}" alt="">`;
