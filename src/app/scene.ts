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

const icon = (body: string) => `<svg class="icon" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

// วาดเองแทนอีโมจิ เพราะอีโมจิหน้าตาต่างกันตามเครื่อง · สีมีขอบเข้ม จึงเห็นชัดทั้งบนปุ่มครีมและปุ่มเขียวที่เลือกอยู่
export const LEVEL_ICON = {
  50: icon('<path d="M8.500 2.500c-1 1.200 1 2 0 3.300M12 2.500c-1 1.200 1 2 0 3.300" fill="none" stroke="#b98d74" stroke-width="1.700"/><path d="M16 11h1.500a2.700 2.700 0 0 1 0 5.400H15" fill="none" stroke="#a84333" stroke-width="2"/><path d="M4 9h12.500v5.500a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#ec7d68" stroke="#a84333" stroke-width="1.300"/><path d="M5.200 9.700h10.100v1.600H5.200z" fill="#5b2d1e"/><path d="M3 21.700h14.500" stroke="#efb64a" stroke-width="2"/>'), // แก้วกาแฟ
  100: icon('<path d="M9 1.500v1.700M2.700 4.200l1.200 1.200M15.300 4.200l-1.200 1.200M.9 10.300h1.700" stroke="#e8940f" stroke-width="1.900"/><circle cx="9" cy="10" r="4.600" fill="#ffc845" stroke="#d98a12" stroke-width="1.200"/><path d="M9.500 21.300a4 4 0 0 1-.3-8 5.200 5.200 0 0 1 9.900 1.200 3.450 3.450 0 0 1-.3 6.800z" fill="#fff" stroke="#7f9bd8" stroke-width="1.400"/>'), // แดดบ่ายกับเมฆ
  200: icon('<path d="M12 11v10" stroke="#8a4b2c" stroke-width="2"/><path d="M4.500 21.500h15" stroke="#efb64a" stroke-width="2.600"/><path d="M2.500 12.500a9.500 9.500 0 0 1 19 0z" fill="#ec7d68" stroke="#a84333" stroke-width="1.300"/><path d="M8 12.500c0-4.500 1.700-8 4-9.400 2.300 1.400 4 4.900 4 9.400z" fill="#fff3d9" stroke="#a84333" stroke-width="1"/>'), // ร่มชายหาด
} as const;

let icons: string[] | null = null;
/** ภาพหินสีเดียวสำหรับตกแต่งปุ่ม */
export const gemIcon = (color: number): string =>
  `<img class="gem" src="${(icons ??= makeSprites(120).map((c) => c.toDataURL()))[color]}" alt="">`;
