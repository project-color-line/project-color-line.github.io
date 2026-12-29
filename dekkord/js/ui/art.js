// All grafikk er tegnet som vektorer: masken, kortene, avatarene og ikonene.
import { html } from './lib.js';

// Signaturen: to små, skrå øyne i et smalt snitt.
export const Mark = ({ size = 48, color = 'var(--accent)', eyes = 'var(--bg)', tilt = -9, cls = '' }) => html`
  <svg class=${'mark ' + cls} width=${size} height=${size * 0.42} viewBox="0 0 74 31" aria-hidden="true">
    <g transform=${`rotate(${tilt} 37 15.5)`}><rect x="1" y="5" width="72" height="21" rx="10.5" style=${{ fill: color }} />
      <rect x="18" y="12.4" width="14.5" height="6.4" rx="2.8" transform="rotate(14 25 15.6)" style=${{ fill: eyes }} />
      <rect x="41" y="12.4" width="14.5" height="6.4" rx="2.8" transform="rotate(-15 48 15.6)" style=${{ fill: eyes }} /></g>
  </svg>`;

const STAR = 'M0-10 1.9-1.9 10 0 1.9 1.9 0 10-1.9 1.9-10 0-1.9-1.9Z';
export const Star = ({ x, y, s = 1, color = 'var(--accent)', cls = '' }) => html`<svg class=${'star ' + cls} style=${{ left: x, top: y, width: 20 * s + 'px', height: 20 * s + 'px' }} viewBox="-10 -10 20 20" aria-hidden="true"><path d=${STAR} style=${{ fill: color }} /></svg>`;

let uid = 0;
// tone: a = lavendel (fremst), b = lilla, c = mørk
export function CardBack({ tone = 'a', cls = '' }) {
  const id = 'k' + (uid = (uid + 1) % 1e6);
  const line = `var(--k${tone}-line)`;
  return html`<svg class=${'cardback ' + cls} viewBox="-1 -1 121 162" aria-hidden="true">
    <defs>
      <linearGradient id=${id + 'g'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style=${{ stopColor: `var(--k${tone}-1)` }} /><stop offset="1" style=${{ stopColor: `var(--k${tone}-2)` }} /></linearGradient>
      <clipPath id=${id + 'c'}><rect width="119" height="158" rx="15" /></clipPath>
    </defs>
    <rect y="3" x="1" width="119" height="158" rx="15" style=${{ fill: 'var(--k-shadow)' }} />
    <rect width="119" height="158" rx="15" fill=${`url(#${id}g)`} />
    <g clip-path=${`url(#${id}c)`} fill="none" stroke-width=".6" style=${{ stroke: line }}>
      ${Array.from({ length: 9 }, (_, i) => html`<ellipse cx="20.2" cy="37.9" rx=${60.7 + 4 * i} ry=${66.4 + 6 * i} />`)}
      ${Array.from({ length: 9 }, (_, i) => html`<ellipse cx="101.2" cy="156.4" rx=${61.9 + 3 * i} ry=${60 + 5 * i} />`)}
    </g>
    <rect width="119" height="158" rx="15" fill="none" stroke-width=".9" style=${{ stroke: line }} />
    <g transform="translate(59.5 79) rotate(-9)"><rect x="-35.5" y="-10.5" width="71" height="21" rx="10.5" style=${{ fill: 'var(--k-ink)' }} />
      <rect x="-19" y="-3.2" width="14.3" height="6.4" rx="2.9" transform="rotate(13 -12 0)" style=${{ fill: 'var(--k-eye)' }} />
      <rect x="4.5" y="-3.2" width="14.3" height="6.4" rx="2.9" transform="rotate(-16 11.6 0)" style=${{ fill: 'var(--k-eye)' }} /></g>
    <path d=${STAR} transform="translate(16.5 20) scale(.55)" style=${{ fill: 'var(--k-ink)' }} />
    <path d=${STAR} transform="translate(102 139) scale(.55)" style=${{ fill: 'var(--k-ink)' }} />
  </svg>`;
}

export const COLORS = ['#8FA8FF', '#6FC9E8', '#F2B84B', '#F08FB8', '#9CCB5B', '#EE9468', '#C79BF5', '#5FCBAE', '#D8CF62', '#B4AEC9'];
export const COLOR_NAMES = ['Blå', 'Himmelblå', 'Gul', 'Rosa', 'Grønn', 'Oransje', 'Lilla', 'Sjøgrønn', 'Sitron', 'Grå'];
export const SYMBOLS = [
  ['Stjerne', 'M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10Z'],
  ['Måne', 'M15 3a9 9 0 1 0 6 14A8 8 0 0 1 15 3Z'],
  ['Lyn', 'M13.5 2 4.5 13.5H11L9.5 22 19.5 10H13Z'],
  ['Dråpe', 'M12 2.5S5 10.5 5 15a7 7 0 0 0 14 0c0-4.500-7-12.500-7-12.500Z'],
  ['Hjerte', 'M12 21S3 15 3 8.800A4.800 4.800 0 0 1 12 6.300 4.800 4.800 0 0 1 21 8.800C21 15 12 21 12 21Z'],
  ['Fjell', 'M2 20 9 6 13 13 15.500 9 22 20Z'],
  ['Blad', 'M20 3C9 3 4 9 4 15c0 2 .6 3.600 1.500 4.800L15 9.500 7.500 21C16 22 21 14 20 3Z'],
  ['Diamant', 'M7 4H17L22 10 12 21 2 10Z'],
  ['Sol', 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10ZM11 1.500h2v3.500h-2ZM11 19h2v3.500h-2ZM1.500 11H5v2H1.500ZM19 11h3.500v2H19ZM4 5.400 5.400 4 7.900 6.500 6.500 7.900ZM16.100 17.500 17.500 16.100 20 18.600 18.600 20ZM4 18.600 6.500 16.100 7.900 17.500 5.400 20ZM16.100 6.500 18.600 4 20 5.400 17.500 7.900Z'],
  ['Ring', 'M12 2.500a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19Zm0 5a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Z'],
  ['Kløver', 'M12 11.500C5 9 7.500 2 12 5c4.500-3 7 4 0 6.500ZM11.200 12C9 19 2 16.500 5 12 2 7.500 9 5 11.200 12ZM12.800 12C15 5 22 7.500 19 12c3 4.500-4 7-6.200 0ZM12 12.500C19 15 16.500 22 12 19c-4.500 3-7-4 0-6.500Z'],
  ['Bølge', 'M2 10c2.500-5 5-5 7.500-1.500S15 11 17 8s3.500-2 5-1v4c-2-1-3-.5-4.500 1.500-2.500 3-6 3-8.500 0S5 11.500 2 15Zm0 8c2-3 4.500-3 7-.5s6 2.500 8.500 0c1.500-1.500 3-1.500 4.500-.5V21H2Z'],
];
export function Avatar({ p, size = 44, cls = '', symbol = true }) {
  return html`<span class=${'avatar ' + cls} style=${{ '--pc': COLORS[p.color % COLORS.length], '--s': size + 'px' }} aria-hidden="true">
    <b>${[...p.name][0]?.toLocaleUpperCase('nb') ?? '?'}</b>
    ${symbol && html`<svg viewBox="0 0 24 24"><path d=${SYMBOLS[p.symbol % SYMBOLS.length][1]} /></svg>`}</span>`;
}

const I = {
  right: 'M4 12h15M13 6l6 6-6 6', chev: 'M9 5l7 7-7 7', back: 'M15 5l-7 7 7 7', down: 'M5 9l7 7 7-7', check: 'M5 12.500l4.500 4.500L19 7.500', x: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', more: 'M5 12h.01M12 12h.01M19 12h.01', pause: 'M8.500 5v14M15.500 5v14', play: 'M8 5l11 7-11 7Z', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  edit: 'M4 20l1-4L16.500 4.500l3 3L8 19ZM14 7l3 3', up: 'M12 19V5M6 11l6-6 6 6', dn: 'M12 5v14M6 13l6 6 6-6', users: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2.300.8 3.500 2.700 3.500 5.500',
  unlock: 'M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1ZM8 11V7a4 4 0 0 1 7.500-2', qr: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2v2M20 14v2M14 20h2M19 19h1v1', card: 'M7 3.500h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2ZM9 12l2-.500M13.500 11.500l2-.700',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.500 2', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l5 5', share: 'M12 15V3M7.500 7.500 12 3l4.500 4.500M5 12v8h14v-8', lock: 'M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3', quote: 'M5 17c3-1.500 4-4 4-9H4.500v5H8M15 17c3-1.500 4-4 4-9h-4.500v5H18',
  gem: 'M7 4.500h10l4.500 5.500L12 20 2.500 10ZM2.500 10h19M9 10l3 10 3-10M9 10l1.500-5.500M15 10l-1.500-5.500', wifi: 'M3 9.500a13 13 0 0 1 18 0M6 13a8.500 8.500 0 0 1 12 0M9 16.500a4.500 4.500 0 0 1 6 0M12 19.800h.01', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', warn: 'M12 4 2.500 20h19ZM12 10v4.500M12 17.500h.01', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.500M12 7.800h.01', copy: 'M9 9h11v11H9ZM5 15H4V4h11v1', bolt: 'M13 3 5 13.500h6L10 21l8-10.500h-6Z', undo: 'M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-4', save: 'M5 4h11l3 3v13H5ZM8.500 4v5h6V4M8.500 20v-6h7v6',
};
export const Icon = ({ n, size = 22, fill }) => html`<svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" fill=${fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width=${n === 'more' || n === 'grip' ? 3 : 2} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${I[n]} /></svg>`;

const ROLE_ICONS = { sivil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20.500c0-4.500 3.500-6.500 7.500-6.500s7.500 2 7.500 6.500Z', mrwhite: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', agent: 'M12 3a4 4 0 0 0-4 4c0 4-5 3-5 8 0 3.500 2.500 6 5.500 6 2 0 3.500-1 3.500-3 0 2 1.500 3 3.500 3 3 0 5.500-2.500 5.500-6 0-5-5-4-5-8a4 4 0 0 0-4-4Z', muldvarp: 'M3 17c0-6 4-11 9-11s9 5 9 11c0 1.500-1 2-2.500 2h-13C4 19 3 18.500 3 17Z', livvakt: 'M12 2.500 20 5.500V12c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V5.500Z', narr: 'M3 7l5 4 4-7 4 7 5-4-2 11H5ZM5 19.500h14V22H5Z', jeger: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3.200a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600Z' };
export const RoleIcon = ({ role, size = 14 }) => role === 'imposter'
  ? html`<svg class="ri" width=${size * 1.5} height=${size} viewBox="0 0 74 31" aria-hidden="true"><path fill-rule="evenodd" fill="currentColor" d="M11 5H63a10.500 10.500 0 0 1 0 21H11a10.500 10.500 0 0 1 0-21ZM20 11.500l12 2.500-1 5-12-2.500ZM54 11.500 42 14l1 5 12-2.500Z" /></svg>`
  : html`<svg class="ri" width=${size} height=${size} viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d=${ROLE_ICONS[role]} /></svg>`;
export { STAR };
