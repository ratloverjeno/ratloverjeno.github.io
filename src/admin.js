// The admin page: log in with a GitHub token, edit the pets, save straight to GitHub.
import { esc, fmtPrice, isVideo } from './shared.js';
import * as gh from './github.js';

const DEFAULT_DESC = 'Meet the pets looking for a home. Tap a card to see photos and get in touch.';
const MAX_MB = 50;           // GitHub's limit is 100 MB per file; big uploads are also slow for visitors
const PHOTO_MAX_PX = 2000;   // bigger photos are shrunk to this width/height before uploading
let data = null;
const $ = s => document.querySelector(s);
let tt; const toast = (m, ms = 2500) => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(tt); if (ms) tt = setTimeout(() => t.style.display = 'none', ms); };
const src = u => esc(gh.mediaSrc(u));

/* ---- login ---- */
async function start() {
  const t = gh.savedToken();
  if (!t) return showLogin();
  try { await gh.login(t, !!localStorage.getItem('rat_gh_token')); await open(); }
  catch (e) { showLogin(e.message); }
}
function showLogin(err = '') { $('#app').hidden = true; $('#login').hidden = false; $('#loginErr').textContent = err; $('#tok').focus(); }
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('#loginBtn'); b.disabled = true; b.textContent = 'Checking…'; $('#loginErr').textContent = '';
  try { await gh.login($('#tok').value, $('#remember').checked); $('#tok').value = ''; await open(); }
  catch (er) { $('#loginErr').textContent = er.message; }
  b.disabled = false; b.textContent = 'Log in';
});
async function open() {
  data = await gh.loadData(); data.description ??= DEFAULT_DESC;
  data.pets.forEach(p => { if (p.cover === undefined) p.cover = p.gallery.shift() || ''; p.gallery ||= []; p.extras ||= []; p.id ||= Date.now().toString(36) + Math.random().toString(36).slice(2, 5); p.breed ??= ''; p.price = fmtPrice(p.price || ''); });
  $('#login').hidden = true; $('#app').hidden = false;
  $('#repoNote').textContent = `Saving to github.com/${gh.repoName()}`;
  render();
}
function logout() { gh.logout(); location.href = './'; }
start();

/* ---- editing ---- */
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.k === 'price') {   // keeps the $ and commas as you type
    const fromEnd = t.value.length - (t.selectionStart ?? t.value.length);
    t.value = fmtPrice(t.value); const at = t.value.length - fromEnd; t.setSelectionRange(at, at);
  }
  if (t.dataset.s) data[t.dataset.s] = t.value;
  if (t.dataset.k) data.pets[t.dataset.i][t.dataset.k] = t.value;
  if (t.dataset.x) { const [i, j, f] = t.dataset.x.split(','); data.pets[i].extras[j][f] = t.value; }
  if (t.dataset.k === 'name') { const b = t.closest('.pet').querySelector('.pinfo b'); if (b) b.textContent = t.value || 'Unnamed pet'; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.k && t.tagName === 'SELECT') data.pets[t.dataset.i][t.dataset.k] = t.value;
  if (t.dataset.up) { const i = +t.closest('.pet').dataset.i; t.dataset.up === 'cover' ? setCover(i, t.files) : addFiles(i, t.files); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const pet = b.closest('.pet'), i = pet ? +pet.dataset.i : -1, j = +b.dataset.j;
  e.stopPropagation();
  ({
    theme: toggleTheme, save, logout, add: addPet,
    toggle: () => toggle(i), up: () => move(i, -1), down: () => move(i, 1),
    dup: () => dupPet(i), del: () => delPet(i), addx: () => addExtra(i), delx: () => delExtra(i, j),
    rmimg: () => { data.pets[i].gallery.splice(j, 1); render(); },
    rmcover: () => { data.pets[i].cover = ''; render(); }
  })[b.dataset.act]?.();
});
document.addEventListener('dragover', e => { if (e.target.closest?.('.drop')) e.preventDefault(); });
document.addEventListener('drop', e => {
  const d = e.target.closest?.('.drop'); if (!d || !e.dataTransfer.files.length) return;
  e.preventDefault(); const i = +d.closest('.pet').dataset.i;
  d.dataset.drop === 'cover' ? setCover(i, e.dataTransfer.files) : addFiles(i, e.dataTransfer.files);
});

const inp = (i, k, label, type = 'text') => `<div><label>${label}</label><input type="${type}" data-i="${i}" data-k="${k}"${k === 'price' ? ' inputmode="decimal" placeholder="$0"' : ''} value="${esc(data.pets[i][k])}"></div>`;
const thumb = (u, act, j = 0) => `<div class="th">${isVideo(u) ? `<video src="${src(u)}" muted playsinline preload="metadata"></video>` : `<img src="${src(u)}" alt="">`}<button class="x" data-act="${act}" data-j="${j}" aria-label="Remove">x</button></div>`;

let openId = null;   // only one pet is open for editing at a time; the rest stay as small icons

function render() {
  const y = scrollY;
  for (const k of ['shopName', 'contactEmail', 'description', 'emailTemplate']) $('#' + k).value = data[k] || '';
  $('#pets').innerHTML = data.pets.length ? data.pets.map(row).join('') : '<div class="box">No pets yet. Click "+ Add a pet" to start.</div>';
  scrollTo(0, y);   // keep the page where it was
}

const row = (p, i) => `<div class="pet${p.id === openId ? ' open' : ''}" data-i="${i}">
  <div class="phead" draggable="true" data-act="toggle">
    <div class="ico"${p.cover ? ` style="background-image:url('${src(p.cover)}')"` : ''}>${p.cover ? '' : '\u{1F43E}'}</div>
    <div class="pinfo"><b>${esc(p.name) || 'Unnamed pet'}</b><small>${[p.breed, p.price].filter(Boolean).map(esc).join(', ') || '&nbsp;'}</small></div>
    <span class="tag ${esc(p.status)}">${esc(p.status)}</span>
    <div class="mv"><button aria-label="Move up" data-act="up">▲</button><button aria-label="Move down" data-act="down">▼</button></div>
  </div>${p.id === openId ? editor(p, i) : ''}</div>`;

const editor = (p, i) => `<div class="pbody">
  <div class="acts end"><button class="alt" data-act="dup">Duplicate</button><button class="del" data-act="del">Delete</button></div>
  <div class="row">${inp(i, 'name', 'Name')}${inp(i, 'breed', 'Breed')}
    <div><label>Sex</label><select data-i="${i}" data-k="sex">${['Female', 'Male'].map(v => `<option ${p.sex === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    ${inp(i, 'age', 'Age (e.g. 8 weeks)')}${inp(i, 'color', 'Coat and markings')}${inp(i, 'price', 'Price')}
    <div><label>Status</label><select data-i="${i}" data-k="status">${['Available', 'Reserved', 'Adopted'].map(v => `<option ${p.status === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  </div>
  <label>Extra details</label>
  ${(p.extras || []).map((x, j) => `<div class="xrow"><input placeholder="Label, e.g. Temperament" value="${esc(x.label)}" data-x="${i},${j},label"><input placeholder="Value, e.g. Calm" value="${esc(x.value)}" data-x="${i},${j},value"><button class="del" data-act="delx" data-j="${j}" aria-label="Remove detail">×</button></div>`).join('')}
  <button class="alt" data-act="addx">+ Add detail</button>
  <label>About this pet</label><textarea rows="3" data-i="${i}" data-k="about">${esc(p.about)}</textarea>
  <label>Cover photo (shown on the pet's card)</label>
  <div class="gal">${p.cover ? thumb(p.cover, 'rmcover') : ''}
    <label class="drop" data-drop="cover" style="margin:0;flex:1;min-width:200px;display:grid;place-items:center">${p.cover ? 'Replace cover photo' : '+ Upload cover photo'}
      <input type="file" accept="image/*" hidden data-up="cover"></label></div>
  <label>Gallery photos and videos</label>
  <div class="gal">${p.gallery.map((u, j) => thumb(u, 'rmimg', j)).join('')}</div>
  <label class="drop" data-drop="gallery">
    + Add photos or videos (click or drop here)
    <input type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" hidden data-up="gallery"></label>
  <p class="hint">Videos play on a loop when someone opens the pet's card. Use MP4 (what phones record) and keep each file under ${MAX_MB} MB. Big photos are shrunk automatically.</p>
</div>`;

function focusPet(i) {   // redraw, then bring that pet to the top of the screen
  render();
  const el = document.querySelector(`.pet[data-i="${i}"]`); if (el) el.scrollIntoView({ block: 'start' });
}
function toggle(i) { const id = data.pets[i].id; openId = openId === id ? null : id; openId ? focusPet(i) : render(); }
function reorder(from, to) {   // the order here is the order on the website
  if (from === to) return;
  data.pets.splice(to, 0, data.pets.splice(from, 1)[0]); render();
  toast('Order changed. Press Save and publish to update the website.');
}
const move = (i, d) => data.pets[i + d] && reorder(i, i + d);

function addPet() {   // new pets go to the top, open and ready to type
  const id = Date.now().toString(36);
  data.pets.unshift({ id, name: 'New pet', breed: '', extras: [], sex: 'Female', age: '', color: '', cover: '', price: '', status: 'Available', about: '', gallery: [] });
  openId = id; focusPet(0);
  const n = document.querySelector('.pet.open input'); if (n) { n.focus({ preventScroll: true }); n.select(); }
}

/* drag a pet onto another to move it (phones use the arrows) */
let dragFrom = null;
document.addEventListener('dragstart', e => {
  const h = e.target.closest && e.target.closest('.phead'); if (!h) return;
  dragFrom = +h.parentNode.dataset.i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'pet'); h.parentNode.classList.add('drag');
});
document.addEventListener('dragover', e => {
  const t = dragFrom !== null && e.target.closest && e.target.closest('.pet'); if (!t) return;
  e.preventDefault(); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); t.classList.add('over');
});
document.addEventListener('drop', e => {
  const t = dragFrom !== null && e.target.closest && e.target.closest('.pet'); if (!t) return;
  e.preventDefault(); const from = dragFrom; dragFrom = null; reorder(from, +t.dataset.i);
});
document.addEventListener('dragend', () => { dragFrom = null; document.querySelectorAll('.drag,.over').forEach(x => x.classList.remove('drag', 'over')); });

function delPet(i) { if (confirm('Delete ' + data.pets[i].name + '?')) { if (data.pets[i].id === openId) openId = null; data.pets.splice(i, 1); render(); } }
function dupPet(i) {
  const c = JSON.parse(JSON.stringify(data.pets[i]));
  c.id = Date.now().toString(36); c.name = (c.name || 'Pet') + ' (copy)';
  data.pets.splice(i + 1, 0, c); openId = c.id; focusPet(i + 1); toast('Duplicated. Edit the copy, then save and publish.');
}
function toggleTheme() {
  const d = document.documentElement, t = d.dataset.theme === 'dark' ? 'light' : 'dark';
  d.dataset.theme = t; try { localStorage.theme = t; } catch (e) {} themeLabel();
}
function themeLabel() { $('#themeBtn').textContent = document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'; }
themeLabel();
function addExtra(i) {
  data.pets[i].extras.push({ label: '', value: '' }); render();
  const rows = document.querySelectorAll('#pets .pet')[i].querySelectorAll('.xrow'); rows[rows.length - 1].querySelector('input').focus();
}
function delExtra(i, j) { data.pets[i].extras.splice(j, 1); render(); }

/* ---- photos and videos ---- */
const newName = ext => Date.now() + '-' + Math.random().toString(16).slice(2, 8) + ext;

// Shrinks big JPEG/PNG/WebP photos so the site loads fast. GIFs are kept as-is so they still move.
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return null;
  let img;
  try { img = await createImageBitmap(file); } catch (e) { return null; }
  const s = Math.min(1, PHOTO_MAX_PX / Math.max(img.width, img.height));
  if (s === 1 && file.size < 1.5e6) { img.close(); return null; }
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); img.close();
  const out = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
  return out && out.size < file.size ? out : null;
}
async function prepare(file) {   // -> 'media/...' address, saved with the next save
  const ext = (file.name.match(/\.\w+$/) || [''])[0].toLowerCase();
  if (file.type.startsWith('video/')) {
    if (!['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) throw new Error(`${file.name}: use an MP4 video.`);
    if (file.size > MAX_MB * 1e6) throw new Error(`${file.name} is ${Math.round(file.size / 1e6)} MB. Videos must be under ${MAX_MB} MB, so trim it first.`);
    return gh.addFile(newName(ext), file);
  }
  if (!file.type.startsWith('image/')) throw new Error(`${file.name}: only photos and videos can be added.`);
  const small = await shrink(file);
  if (small) return gh.addFile(newName('.jpg'), small);
  if (!['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) throw new Error(`${file.name}: use a JPG, PNG, GIF or WebP photo.`);
  if (file.size > MAX_MB * 1e6) throw new Error(`${file.name} is too big (over ${MAX_MB} MB).`);
  return gh.addFile(newName(ext), file);
}
async function setCover(i, files) {
  if (!files[0]) return;
  try { data.pets[i].cover = await prepare(files[0]); render(); await save(); } catch (e) { toast(e.message, 6000); }
}
async function addFiles(i, files) {
  try { for (const f of files) data.pets[i].gallery.push(await prepare(f)); render(); await save(); }
  catch (e) { toast(e.message, 6000); render(); }
}
let saving = false;
async function save() {
  saving = true;
  try {
    await gh.save(data, m => toast(m, 0));
    toast('Saved! The website updates in about a minute.', 4000);
  } catch (e) { toast(e.message, 8000); }
  saving = false;
}
addEventListener('beforeunload', e => { if (saving) e.preventDefault(); });
