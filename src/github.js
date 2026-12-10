// Saves the admin page's changes straight into your GitHub repository.
// GitHub Pages rebuilds the website after each save (see .github/workflows/deploy.yml),
// so changes go live about a minute later. No server needed.
import { GITHUB_REPO, GITHUB_BRANCH } from './config.js';

const API = 'https://api.github.com';
const KEY = 'rat_gh_token';
export const DATA_PATH = 'public/data/pets.json';
const MEDIA_DIR = 'public/media/';

let token = null, repo = GITHUB_REPO.trim(), branch = GITHUB_BRANCH.trim();
const pending = new Map();   // repo path -> { blob, sha } : uploads not yet saved
const previews = new Map();  // 'media/x.jpg' -> blob: URL, so new uploads show before the site rebuilds

export const repoName = () => repo;

function store(get, k, v) {
  try {
    if (get) return localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
    localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
    if (v) (k ? localStorage : sessionStorage).setItem(KEY, v);
  } catch (e) { return null; }
}
export const savedToken = () => store(true);
export function logout() { store(false); token = null; }

async function gh(path, opts = {}) {
  if (!opts.method || opts.method === 'GET') path += (path.includes('?') ? '&' : '?') + 't=' + Date.now();   // skip the browser cache
  let r;
  try {
    r = await fetch(API + path, { ...opts, headers: {
      Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch (e) { throw new Error('Could not reach GitHub. Check your internet connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(explain(r.status, j.message)); e.status = r.status; throw e; }
  return j;
}
function explain(status, msg) {
  if (status === 401) return 'GitHub did not accept the token. It may be mistyped or expired. Log out and log in with a new one.';
  if (status === 403 || status === 404) return `The token can't write to ${repo || 'the repository'}. Give it "Contents: Read and write" access to that repository.`;
  return 'GitHub said: ' + (msg || 'error ' + status);
}

// Which repository to save to: config.js, else a *.github.io address, else search what the token can write to.
async function findRepo() {
  const h = location.hostname.match(/^([\w-]+)\.github\.io$/i);
  if (h) return h[1] + '/' + (location.pathname.split('/')[1] || h[1] + '.github.io');
  const list = await gh('/user/repos?per_page=100&sort=pushed');
  const mine = list.filter(r => r.permissions && r.permissions.push);
  const named = mine.find(r => r.name.toLowerCase() === 'rat-shop');
  if (named) return named.full_name;
  for (const r of mine.slice(0, 15)) {
    try { await gh(`/repos/${r.full_name}/contents/${DATA_PATH}`); return r.full_name; } catch (e) {}
  }
  throw new Error('Could not find your shop repository with this token. Set GITHUB_REPO in src/config.js, or give the token access to the repo.');
}

export async function login(t, remember) {
  token = t.trim();
  if (!token) throw new Error('Paste your GitHub token first.');
  try {
    if (!repo) repo = await findRepo();
    const info = await gh(`/repos/${repo}`);
    if (!branch) branch = info.default_branch;
    if (info.permissions && !info.permissions.push) throw new Error(`Your GitHub account can't write to ${repo}.`);
  } catch (e) { token = null; throw e; }
  store(false, remember, token);
}

const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

export async function loadData() {
  const f = await gh(`/repos/${repo}/contents/${DATA_PATH}?ref=${encodeURIComponent(branch)}`);
  return JSON.parse(fromB64(f.content));
}

// Adds a file to the next save. Returns the 'media/...' address the website uses.
export function addFile(name, blob) {
  pending.set(MEDIA_DIR + name, { blob, sha: null });
  const url = 'media/' + name;
  previews.set(url, URL.createObjectURL(blob));
  return url;
}
export const mediaSrc = u => previews.get(u) || u;

function blobB64(blob) {
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => no(new Error('Could not read the file.'));
    r.readAsDataURL(blob);
  });
}
function uploadBlob(blob, onPct) {   // XHR instead of fetch, for an upload progress bar
  return blobB64(blob).then(content => new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${API}/repos/${repo}/git/blobs`);
    x.setRequestHeader('Authorization', 'Bearer ' + token);
    x.setRequestHeader('Accept', 'application/vnd.github+json');
    x.setRequestHeader('Content-Type', 'application/json');
    x.upload.onprogress = e => e.lengthComputable && onPct(Math.round(e.loaded / e.total * 100));
    x.onload = () => {
      let j = {}; try { j = JSON.parse(x.responseText); } catch (e) {}
      x.status < 300 ? ok(j.sha) : no(new Error(explain(x.status, j.message)));
    };
    x.onerror = () => no(new Error('Upload to GitHub failed. Check your connection.'));
    x.send(JSON.stringify({ content, encoding: 'base64' }));
  }));
}

// One save = one commit with pets.json plus any new photos and videos it uses.
let chain = Promise.resolve();
export function save(data, onStatus = () => {}) {
  const run = () => doSave(JSON.stringify(data, null, 2) + '\n', onStatus);
  return (chain = chain.then(run, run));
}
async function doSave(json, onStatus) {
  const files = [...pending].filter(([p]) => json.includes('"' + p.slice('public/'.length) + '"'));   // skip uploads that were removed again
  for (const [i, [, f]] of files.entries()) {
    if (f.sha) continue;
    f.sha = await uploadBlob(f.blob, pct => onStatus(`Uploading file ${i + 1} of ${files.length}: ${pct}%`));
  }
  onStatus('Saving…');
  for (let attempt = 0; ; attempt++) {
    const head = (await gh(`/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`)).object.sha;
    const base = (await gh(`/repos/${repo}/git/commits/${head}`)).tree.sha;
    const tree = await gh(`/repos/${repo}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: base, tree: [
      { path: DATA_PATH, mode: '100644', type: 'blob', content: json },
      ...files.map(([path, f]) => ({ path, mode: '100644', type: 'blob', sha: f.sha }))
    ] }) });
    const commit = await gh(`/repos/${repo}/git/commits`, { method: 'POST', body: JSON.stringify({
      message: 'Update pets from the admin page', tree: tree.sha, parents: [head] }) });
    try {
      await gh(`/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha }) });
      break;
    } catch (e) { if (e.status !== 422 || attempt >= 2) throw e; }   // someone else pushed meanwhile: redo on top of it
  }
  for (const [p] of files) pending.delete(p);
}
