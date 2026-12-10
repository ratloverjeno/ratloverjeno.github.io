// The public pet listings: cards, the pet popup, and the fullscreen photo viewer.
// Everything shown comes from public/data/pets.json, which the admin page edits.
import { esc, fmtPrice, isVideo } from './shared.js';

const $ = s => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cover = p => p.cover || p.gallery[0];   // a pet without a cover uses its first gallery item

let D = { pets: [] };
fetch('data/pets.json?t=' + Date.now()).then(r => r.json()).then(d => {
  D = d; D.pets.forEach(p => { p.price = fmtPrice(p.price || ''); p.extras ||= []; p.gallery ||= []; });
  if (d.shopName) { $('#shop').textContent = d.shopName; document.title = d.shopName; }
  if (d.description !== undefined) $('#desc').textContent = d.description;
  draw();
}).catch(() => $('#grid').innerHTML = '<p>The pets could not be loaded. Please refresh the page.</p>');

function cardPic(u) {
  if (!u) return '<div class="ph">🐾</div>';
  if (isVideo(u)) return `<div class="ph"><video src="${esc(u)}" muted autoplay loop playsinline preload="metadata"></video></div>`;
  return `<div class="ph" style="background-image:url('${esc(u)}')"></div>`;
}
function draw() {
  $('#grid').innerHTML = D.pets.length ? D.pets.map((p, i) => `<div class="card" data-i="${i}" tabindex="0" role="button" aria-label="View ${esc(p.name)}">
    ${cardPic(cover(p))}
    <div class="in"><span class="badge ${esc(String(p.status).toLowerCase())}">${esc(p.status)}</span><h3>${esc(p.name)}</h3>
    <div class="chips">${[p.breed, p.sex, p.age, p.color].filter(Boolean).map(v => `<span>${esc(v)}</span>`).join('')}</div></div></div>`).join('')
    : '<p>No pets are listed right now. Please check back soon.</p>';
}
const g = $('#grid');
g.addEventListener('click', e => { const c = e.target.closest('.card'); if (c) openPet(+c.dataset.i); });
g.addEventListener('keydown', e => { const c = e.target.closest('.card'); if (c && e.key === 'Enter') openPet(+c.dataset.i); });
g.addEventListener('mousemove', e => {
  const c = e.target.closest('.card'); if (!c || still || !matchMedia('(hover:hover)').matches) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  c.style.transform = `perspective(700px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateY(-4px)`;
});
g.addEventListener('mouseout', e => { const c = e.target.closest('.card'); if (c && !c.contains(e.relatedTarget)) c.style.transform = ''; });

const fill = (p, s) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => p[k] ?? '');
const mailto = p => `mailto:${D.contactEmail}?subject=${encodeURIComponent('Interested in ' + p.name)}&body=${encodeURIComponent(fill(p, D.emailTemplate))}`;
function copyEmail(p, btn) {
  const text = `To: ${D.contactEmail}\nSubject: Interested in ${p.name}\n\n${fill(p, D.emailTemplate)}`;
  const done = ok => { const old = btn.textContent; btn.textContent = ok ? 'Copied!' : 'Copy failed'; setTimeout(() => btn.textContent = old, 2000); };
  if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
  else {
    const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(t); t.select(); t.setSelectionRange(0, 99999);
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} t.remove(); done(ok);
  }
}

const FS_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
let mPet = null, mPics = [], mIdx = 0;
const bigEl = u => isVideo(u)
  ? `<video id="big" src="${esc(u)}" muted autoplay loop playsinline controls></video>`
  : `<img id="big" src="${esc(u)}" alt="${esc(mPet.name)}">`;
function setBig(j) {
  mIdx = j; const slot = $('#bigslot'); if (slot) slot.innerHTML = bigEl(mPics[j]);
  document.querySelectorAll('.thumbs > *').forEach((t, k) => t.classList.toggle('on', k === j));
}

/* ---- fullscreen viewer: zoom photos with wheel / pinch / buttons, drag to pan; videos just play ---- */
const lb = $('#lb'), lbimg = $('#lbimg'), lbvid = $('#lbvid'), pts = new Map();
let lbPics = [], lbIdx = 0, sc = 1, tx = 0, ty = 0, sc0 = 1, pinch0 = 1, down = null, multi = false;
const onVideo = () => isVideo(lbPics[lbIdx]);
const lbDist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
function paint() {
  const lim = (a, b) => a > b ? (a - b) / 2 + 40 : 0;
  const mx = lim(lbimg.offsetWidth * sc, innerWidth), my = lim(lbimg.offsetHeight * sc, innerHeight);
  tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty));
  lbimg.style.transform = `translate(-50%,-50%) translate(${tx}px,${ty}px) scale(${sc})`;
}
function zoomAt(f, cx = 0, cy = 0) {   // cx, cy = zoom point, measured from the screen center
  if (onVideo()) return;
  const s2 = Math.min(8, Math.max(1, sc * f));
  tx = cx - (cx - tx) * s2 / sc; ty = cy - (cy - ty) * s2 / sc; sc = s2; paint();
}
function showPic(i) {
  lbIdx = (i + lbPics.length) % lbPics.length; sc = 1; tx = ty = 0;
  const u = lbPics[lbIdx], vid = isVideo(u);
  lbimg.hidden = vid; lbvid.hidden = !vid;
  $('#lbin').hidden = $('#lbout').hidden = vid;
  if (vid) { lbvid.src = u; lbvid.style.transform = 'translate(-50%,-50%)'; lbvid.play().catch(() => {}); }
  else { lbvid.pause(); lbvid.removeAttribute('src'); lbimg.src = u; paint(); }
  $('#lbprev').hidden = $('#lbnext').hidden = lbPics.length < 2;
}
function openLB(list, i) {
  lbPics = list; showPic(i); lb.hidden = false;
  if (lb.requestFullscreen) lb.requestFullscreen().catch(() => {});   // real fullscreen where the browser allows it
}
function closeLB() {
  if (lb.hidden) return;
  lb.hidden = true; lbvid.pause(); setBig(lbIdx);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) closeLB(); });
$('#lbx').onclick = closeLB;
$('#lbin').onclick = () => zoomAt(1.5);
$('#lbout').onclick = () => zoomAt(1 / 1.5);
$('#lbprev').onclick = () => showPic(lbIdx - 1);
$('#lbnext').onclick = () => showPic(lbIdx + 1);
lb.addEventListener('wheel', e => {
  if (onVideo()) return;
  e.preventDefault();
  zoomAt(Math.exp(-(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * .0015), e.clientX - innerWidth / 2, e.clientY - innerHeight / 2);
}, { passive: false });
lb.addEventListener('dblclick', e => {
  if (e.target.closest('button,video')) return;
  sc > 1 ? zoomAt(1 / sc) : zoomAt(2.5, e.clientX - innerWidth / 2, e.clientY - innerHeight / 2);
});
lb.addEventListener('pointerdown', e => {
  if (e.target.closest('button,video')) return;   // let the video's own controls work
  lb.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 1) { down = [e.clientX, e.clientY]; multi = false; }
  else { multi = true; pinch0 = lbDist(); sc0 = sc; }
});
lb.addEventListener('pointermove', e => {
  const old = pts.get(e.pointerId); if (!old) return;
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) {   // two fingers: pinch to zoom
    const [a, b] = [...pts.values()];
    zoomAt(sc0 * lbDist() / pinch0 / sc, (a[0] + b[0]) / 2 - innerWidth / 2, (a[1] + b[1]) / 2 - innerHeight / 2);
  } else if (sc > 1) { tx += e.clientX - old[0]; ty += e.clientY - old[1]; paint(); }
});
lb.addEventListener('pointerup', e => {
  if (pts.delete(e.pointerId) && !pts.size && !multi && down && sc === 1 && lbPics.length > 1) {   // swipe to change photo
    const dx = e.clientX - down[0], dy = e.clientY - down[1];
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) showPic(lbIdx + (dx < 0 ? 1 : -1));
  }
});
lb.addEventListener('pointercancel', e => pts.delete(e.pointerId));

/* ---- pet popup ---- */
const thumb = (u, j) => isVideo(u)
  ? `<video class="${j ? '' : 'on'}" data-j="${j}" src="${esc(u)}#t=0.1" muted playsinline preload="metadata"></video>`
  : `<img class="${j ? '' : 'on'}" data-j="${j}" src="${esc(u)}" alt="">`;
function openPet(i) {
  const p = mPet = D.pets[i], pics = p.gallery.length ? p.gallery : (cover(p) ? [cover(p)] : []);
  mPics = pics; mIdx = 0;
  const facts = [['Breed', p.breed], ['Sex', p.sex], ['Age', p.age], ['Coat', p.color], ['Price', p.price], ...(p.extras || []).map(x => [x.label, x.value])].filter(f => f[1]).map(f => `<div><b>${esc(f[0])}</b>${esc(f[1])}</div>`).join('');
  $('#mbody').innerHTML = (pics[0] ? `<div class="bigwrap"><div id="bigslot">${bigEl(pics[0])}</div><button class="fs" data-act="full" aria-label="View fullscreen">${FS_ICON}</button></div>` : '<div class="ph0">🐾</div>')
    + (pics.length > 1 ? `<div class="thumbs">${pics.map(thumb).join('')}</div>` : '')
    + `<h2>${esc(p.name)}</h2><span class="badge ${esc(String(p.status).toLowerCase())}">${esc(p.status)}</span>
    <div class="facts">${facts}</div><p>${esc(p.about)}</p><div class="acts"><a class="btn" href="${mailto(p)}">Email about ${esc(p.name)}</a><button class="btn alt" data-act="copy">Copy email</button></div>`;
  $('#modal').hidden = false; $('#x').focus();
}
$('#mbody').addEventListener('click', e => {
  const t = e.target.closest('[data-j],[data-act]'); if (!t) return;
  if (t.dataset.j !== undefined) setBig(+t.dataset.j);
  else if (t.dataset.act === 'full') openLB(mPics, mIdx);
  else if (t.dataset.act === 'copy') copyEmail(mPet, t);
});
const closeM = () => { $('#modal').hidden = true; $('#mbody').innerHTML = ''; };
$('#x').onclick = closeM;
$('#modal').onclick = e => { if (e.target.id === 'modal') closeM(); };
addEventListener('keydown', e => {
  if (!lb.hidden) {
    if (e.key === 'Escape') closeLB();
    else if (e.key === 'ArrowLeft' && lbPics.length > 1) showPic(lbIdx - 1);
    else if (e.key === 'ArrowRight' && lbPics.length > 1) showPic(lbIdx + 1);
    else if (e.key === '+' || e.key === '=') zoomAt(1.4);
    else if (e.key === '-') zoomAt(1 / 1.4);
    return;
  }
  if (e.key === 'Escape' && !$('#modal').hidden) closeM();
});
