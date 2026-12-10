// The 3D rat at the top of the page (three.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const MODEL = 'models/scene.gltf';  // the Sketchfab glTF download, in public/models/
const ANIMATION = 0;                 // which animation to play (0 = first). All names are printed in the browser console.
const ZOOM = 1.7;                      // make the rat bigger (1.5) or smaller (0.7)
const TURN = 1.57;                   // how far the rat turns toward the mouse (1.57 = full side view)
const FACE = 0.5;                    // turn the rat left/right if it faces the wrong way

const stage = document.getElementById('stage'), canvas = document.getElementById('rat');
const touchOnly = matchMedia('(hover:none)').matches;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .1, 100);
cam.position.set(0, 0, 7);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(3, 5, 4); scene.add(sun);

const fade = { value: 0 }; let t0 = 0, base = 0;
function dissolve(root) {   // noise dissolve: the rat appears out of grain instead of popping in
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const mat of [].concat(o.material)) {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uFade = fade;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vDis;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvDis = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
varying vec3 vDis; uniform float uFade;
float dh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float dn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),
mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat dz = dn(vDis * 9.); if (dz > uFade) discard;')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb += vec3(1., .62, .71) * (1. - smoothstep(0., .08, uFade - dz)) * step(uFade, 1.05);');
      };
      mat.needsUpdate = true;
    }
  });
}
const fit = () => base && pivot.scale.setScalar(base * Math.min(1, .55 + cam.aspect * .55));   // a bit smaller on narrow phone screens
const pivot = new THREE.Group(); scene.add(pivot);
let mixer, action, clips = [], cur = 0, model, mx = 0, vis = true; const clock = new THREE.Clock();

new GLTFLoader().load(MODEL, gltf => {
  const m = gltf.scene;
  m.traverse(o => o.frustumCulled = false);
  pivot.add(m); model = m; dissolve(m); t0 = performance.now();
  console.log('Rat animations:', gltf.animations.map(a => a.name));
  if (gltf.animations.length && !still) {
    mixer = new THREE.AnimationMixer(m);
    clips = gltf.animations; cur = clips[ANIMATION] ? ANIMATION : 0;
    action = mixer.clipAction(clips[cur]); action.play();
    mixer.update(0);                       // pose the rat at the first animation frame before measuring
  }
  pivot.updateMatrixWorld(true);           // make sure the skeleton is in place before measuring
  const box = new THREE.Box3().setFromObject(m, true), size = box.getSize(new THREE.Vector3());
  const big = Math.max(size.x, size.y, size.z);
  console.log('Rat size before fitting:', size);
  if (isFinite(big) && big > 0) {
    m.position.sub(box.getCenter(new THREE.Vector3()));
    base = ZOOM * 3.4 / big; fit();
  }
}, undefined, () => {   // model files missing: show the Sketchfab viewer instead
  renderer.setAnimationLoop(null);
  stage.innerHTML = '<iframe title="Black Rat 3D model" allowfullscreen allow="autoplay; fullscreen; xr-spatial-tracking" src="https://sketchfab.com/models/3db3acb4140d4de8bd62a171212bad9c/embed?autostart=1&autospin=0.2&ui_theme=dark"></iframe>';
});

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
addEventListener('click', e => {   // click or tap the rat: switch to the next animation
  if (!mixer || clips.length < 2 || !model || !e.target.closest('.hero') || e.target.closest('a,button')) return;
  const r = canvas.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, cam); model.updateMatrixWorld(true);
  model.traverse(o => { if (o.isSkinnedMesh) { o.computeBoundingBox(); o.computeBoundingSphere(); } });
  if (!ray.intersectObject(model, true).length) return;
  cur = (cur + 1) % clips.length;
  const next = mixer.clipAction(clips[cur]);
  next.reset().play(); if (action) action.crossFadeTo(next, .4, false); action = next;
});
addEventListener('pointermove', e => mx = e.clientX / innerWidth * 2 - 1);
new IntersectionObserver(e => vis = e[0].isIntersecting).observe(stage);
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); fit();
}
new ResizeObserver(resize).observe(stage); resize();

renderer.setAnimationLoop(() => {
  if (!vis) return;
  const dt = clock.getDelta(), x = Math.min(1, (performance.now() - t0) / 2200);
  fade.value = still ? 2 : x * x * (3 - 2 * x) * 1.1;
  if (mixer) mixer.update(dt);
  else if (!still) pivot.position.y = Math.sin(clock.elapsedTime * 2) * .08;   // idle bob if the model has no animation
  const aim = touchOnly ? Math.sin(clock.elapsedTime * .5) * .6 : Math.max(-1, Math.min(1, mx * 1.5));   // phones have no mouse, so the rat looks around on its own
  pivot.rotation.y += (FACE + aim * TURN * Math.min(1, cam.aspect / 1.1) - pivot.rotation.y) * .08;
  renderer.render(scene, cam);
});
