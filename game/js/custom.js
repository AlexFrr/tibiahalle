// Eigene Items, die es in Tibia nicht gibt (IDs ab 100000)
const PAL = { r: ['#ff6b6b', '#d62828', '#7a0b0b'], b: ['#74b9ff', '#1e66d0', '#0b2f6b'], g: ['#7bed7b', '#21a336', '#0b5418'], y: ['#fff27a', '#e8c21a', '#8a6a00'] };

function pawn(ctx, [hi, mid, dark]) {
  ctx.imageSmoothingEnabled = true;
  // Schatten
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(17, 28, 10, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  const gb = ctx.createLinearGradient(6, 0, 26, 0); gb.addColorStop(0, hi); gb.addColorStop(0.45, mid); gb.addColorStop(1, dark);
  // Fuß
  ctx.fillStyle = gb; ctx.beginPath(); ctx.ellipse(16, 26, 9.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(6.5, 23, 19, 3);
  ctx.beginPath(); ctx.ellipse(16, 23, 9.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  // Körper
  ctx.beginPath(); ctx.moveTo(9, 23); ctx.quadraticCurveTo(14, 18, 13.2, 12); ctx.lineTo(18.8, 12); ctx.quadraticCurveTo(18, 18, 23, 23); ctx.closePath(); ctx.fill();
  // Kragen
  ctx.beginPath(); ctx.ellipse(16, 12.5, 5.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  // Kopf
  const gh = ctx.createRadialGradient(13.5, 6, 1, 16, 8, 7); gh.addColorStop(0, '#ffffff'); gh.addColorStop(0.25, hi); gh.addColorStop(0.7, mid); gh.addColorStop(1, dark);
  ctx.fillStyle = gh; ctx.beginPath(); ctx.arc(16, 8, 5.3, 0, Math.PI * 2); ctx.fill();
  // Kontur
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(16, 8, 5.3, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9, 23); ctx.quadraticCurveTo(14, 18, 13.2, 12.5); ctx.moveTo(23, 23); ctx.quadraticCurveTo(18, 18, 18.8, 12.5); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(16, 26, 9.5, 3.6, 0, 0, Math.PI); ctx.stroke();
  // Glanz
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(11, 19, 1.5, 4);
}

function crown(ctx, [hi, mid, dark]) {
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(17, 27.5, 11, 3, 0, 0, Math.PI * 2); ctx.fill();
  // Samtkappe in Spielerfarbe
  const gc = ctx.createRadialGradient(14, 12, 1, 16, 16, 10); gc.addColorStop(0, hi); gc.addColorStop(0.6, mid); gc.addColorStop(1, dark);
  ctx.fillStyle = gc; ctx.beginPath(); ctx.ellipse(16, 17, 8.5, 7, 0, Math.PI, 0); ctx.fill();
  // Goldkrone
  const gg = ctx.createLinearGradient(5, 0, 27, 0); gg.addColorStop(0, '#fff3a6'); gg.addColorStop(0.4, '#f2c230'); gg.addColorStop(1, '#8a5a00');
  ctx.fillStyle = gg; ctx.beginPath();
  ctx.moveTo(5, 26); ctx.lineTo(5, 14); ctx.lineTo(9.5, 19); ctx.lineTo(12.5, 10); ctx.lineTo(16, 18); ctx.lineTo(19.5, 10); ctx.lineTo(22.5, 19); ctx.lineTo(27, 14); ctx.lineTo(27, 26); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,30,0,0.8)'; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.fillStyle = '#7a4d00'; ctx.fillRect(5, 23, 22, 1);
  // Edelsteine
  for (const [x, y, r] of [[16, 21.5, 2.2], [9.5, 22, 1.5], [22.5, 22, 1.5]]) { ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(x - r / 2, y - r / 2, 1, 1); }
  for (const [x, y] of [[5, 13.5], [12.5, 9.5], [19.5, 9.5], [27, 13.5]]) { ctx.fillStyle = '#fff8d0'; ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill(); }
}

function disc(ctx, hi, mid, dark, r = 11) {
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(17.5, 19, r, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(12, 11, 1, 16, 16, r + 1); g.addColorStop(0, hi); g.addColorStop(0.55, mid); g.addColorStop(1, dark);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(16, 16, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(16, 16, r * 0.62, 0, Math.PI * 2); ctx.stroke();
}
function cross(ctx, color, dark) {
  ctx.imageSmoothingEnabled = true; ctx.lineCap = 'round';
  for (const [w, c, o] of [[7, 'rgba(0,0,0,0.35)', 1.5], [7, dark, 0], [4, color, 0]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(8 + o, 8 + o); ctx.lineTo(24 + o, 24 + o); ctx.moveTo(24 + o, 8 + o); ctx.lineTo(8 + o, 24 + o); ctx.stroke(); }
}
function ring(ctx, color, dark) {
  ctx.imageSmoothingEnabled = true;
  for (const [w, c, o] of [[7, 'rgba(0,0,0,0.35)', 1.5], [7, dark, 0], [4, color, 0]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(16 + o, 16 + o, 8.5, 0, Math.PI * 2); ctx.stroke(); }
}
export const CUSTOM = { c4_red: 100021, c4_yellow: 100022, ttt_x: 100031, ttt_o: 100032, mill_white: 100041, mill_black: 100042 };

export function registerCustom(things) {
  const order = ['r', 'b', 'g', 'y']; const names = {};
  const NM = { r: 'rote', b: 'blaue', g: 'grüne', y: 'gelbe' };
  order.forEach((c, i) => {
    things.addCustom(100001 + i, {}, ctx => pawn(ctx, PAL[c])); names[100001 + i] = 'eine ' + NM[c] + ' Spielfigur';
    things.addCustom(100011 + i, {}, ctx => crown(ctx, PAL[c])); names[100011 + i] = 'eine ' + NM[c] + ' Krone';
  });
  things.addCustom(CUSTOM.c4_red, { stackable: true }, ctx => disc(ctx, '#ff8a8a', '#d01818', '#5a0606')); names[CUSTOM.c4_red] = 'ein roter Spielstein';
  things.addCustom(CUSTOM.c4_yellow, { stackable: true }, ctx => disc(ctx, '#fff7a0', '#f0c419', '#7a5a00')); names[CUSTOM.c4_yellow] = 'ein gelber Spielstein';
  things.addCustom(CUSTOM.ttt_x, { stackable: true }, ctx => cross(ctx, '#ff5050', '#5a0000')); names[CUSTOM.ttt_x] = 'ein Kreuz';
  things.addCustom(CUSTOM.ttt_o, { stackable: true }, ctx => ring(ctx, '#5aa0ff', '#002060')); names[CUSTOM.ttt_o] = 'ein Kreis';
  things.addCustom(CUSTOM.mill_white, { stackable: true }, ctx => disc(ctx, '#ffffff', '#e4e0d8', '#8c877c', 9.5)); names[CUSTOM.mill_white] = 'ein weißer Mühlestein';
  things.addCustom(CUSTOM.mill_black, { stackable: true }, ctx => disc(ctx, '#7a7a7a', '#2a2a2a', '#000000', 9.5)); names[CUSTOM.mill_black] = 'ein schwarzer Mühlestein';
  return names;
}
