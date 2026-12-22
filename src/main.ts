import { App } from './app/App';
import { registerPWA } from './pwa/register';
import './styles/main.css';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('App root not found');

const app = new App(root);
// ให้สคริปต์ทดสอบอ่านกระดานได้ มีเฉพาะตอนพัฒนา ไม่ติดไปกับเว็บจริง
if (import.meta.env.DEV) Object.assign(window, { __app: app });
registerPWA();
