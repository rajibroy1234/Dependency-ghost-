import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { ArrowDownToLine, Maximize2 } from 'lucide-react';

export default function SceneViewport({ playing, preset, duration, onToast }: { playing: boolean; preset: string; duration: number; onToast: (message: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ playing, preset, duration });
  const [ready, setReady] = useState(false);
  live.current = { playing, preset, duration };
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
    catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, el.clientWidth / Math.max(1, el.clientHeight), .1, 100);
    camera.position.set(3.5, 2.5, 5.4);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = .07; controls.target.set(0, .55, 0); controls.minDistance = 2.3; controls.maxDistance = 10;
    scene.add(new THREE.HemisphereLight(0xbac6ff, 0x191a22, 2.0));
    const key = new THREE.DirectionalLight(0xf4f2ff, 3.5); key.position.set(3, 5, 4); scene.add(key);
    const rim = new THREE.PointLight(0x777fff, 8, 9); rim.position.set(-3, 2, -2); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: .8, metalness: .1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.045; scene.add(floor);
    const grid = new THREE.GridHelper(10, 32, 0x34374a, 0x20212b); grid.position.y = -.035; (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = .4; scene.add(grid);
    const object = new THREE.Group(); scene.add(object);
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x7888e9, metalness: .22, roughness: .25, clearcoat: .82, clearcoatRoughness: .16 });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(.92, 4), bodyMat); body.position.y = .85; object.add(body);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.68, .035, 12, 100), new THREE.MeshStandardMaterial({ color: 0xc5c9ff, metalness: .65, roughness: .24, emissive: 0x343b83, emissiveIntensity: .45 })); band.position.y = .86; band.rotation.x = Math.PI / 2.3; object.add(band);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, .008, 6, 140), new THREE.MeshBasicMaterial({ color: 0x929aff, transparent: true, opacity: .4 })); ring.rotation.x = 1.08; ring.position.y = .75; object.add(ring);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(.82, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .22 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.028; scene.add(shadow);
    const resize = new ResizeObserver(() => { const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }); resize.observe(el);
    el.replaceChildren(renderer.domElement); setReady(true);
    let raf = 0; const start = performance.now();
    const reset = () => { camera.position.set(3.5, 2.5, 5.4); controls.target.set(0, .55, 0); controls.update(); };
    window.addEventListener('scene-reset', reset);
    const tick = (now: number) => { raf = requestAnimationFrame(tick); const t = (now - start) / 1000; const state = live.current; const phase = (t % state.duration) / state.duration * Math.PI * 2; let bounce = 0;
      if (state.playing) { if (state.preset.includes('bounce')) bounce = Math.abs(Math.sin(phase * 1.5)) * .22; else if (state.preset.includes('squash')) bounce = Math.sin(phase) * .13; else if (state.preset.includes('Orbit')) { object.rotation.y = t * .65; } else if (state.preset.includes('Turntable')) object.rotation.y = t * .5; else bounce = Math.sin(phase * 2) * .1; }
      if (!state.preset.includes('Turntable') && !state.preset.includes('Orbit')) object.rotation.y += ((state.playing ? Math.sin(t * .45) * .16 : 0) - object.rotation.y) * .035;
      body.position.y = .85 + bounce; const squash = state.playing && state.preset.includes('squash') ? 1 - Math.max(0, Math.sin(phase)) * .12 : 1; body.scale.set(1 + (1 - squash) * .6, squash, 1 + (1 - squash) * .6); band.position.y = .86 + bounce; ring.position.y = .75 + bounce; ring.rotation.z = t * .12; shadow.scale.setScalar(1 - bounce * .25); controls.update(); renderer.render(scene, camera); };
    tick(performance.now());
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scene-reset', reset); resize.disconnect(); controls.dispose(); body.geometry.dispose(); bodyMat.dispose(); band.geometry.dispose(); (band.material as THREE.Material).dispose(); ring.geometry.dispose(); (ring.material as THREE.Material).dispose(); floor.geometry.dispose(); (floor.material as THREE.Material).dispose(); shadow.geometry.dispose(); (shadow.material as THREE.Material).dispose(); grid.geometry.dispose(); (grid.material as THREE.Material).dispose(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);
  const exportGlb = () => {
    const scene = new THREE.Scene(); const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(.92, 4), new THREE.MeshStandardMaterial({ color: 0x7888e9, metalness: .22, roughness: .25 })); body.position.y = .85; group.add(body);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.68, .035, 12, 100), new THREE.MeshStandardMaterial({ color: 0xc5c9ff, metalness: .65, roughness: .24 })); band.position.y = .86; band.rotation.x = Math.PI / 2.3; group.add(band); scene.add(group);
    new GLTFExporter().parse(scene, result => { const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ghost-canvas-procedural-preview.glb'; a.click(); URL.revokeObjectURL(a.href); onToast('Procedural preview exported as GLB.'); }, err => { console.error(err); onToast('GLB export failed.'); }, { binary: true });
  };
  return <div className="scene-viewport" ref={host} aria-label="Interactive 3D scene viewport"><div className="viewport-overlay"><span className="axis-label">X <i/> Y <b/> Z <em/></span><span className="object-label">SCENE OBJECT&nbsp; / &nbsp;PROXY MESH</span></div><div className="viewport-actions"><button onClick={exportGlb} title="Export GLB"><ArrowDownToLine size={14}/></button><button onClick={() => window.dispatchEvent(new Event('scene-reset'))} title="Reset view"><Maximize2 size={14}/></button></div>{!ready && <div className="webgl-fallback"><span className="fallback-shape"/><small>WebGL unavailable · showing scene preview</small></div>}</div>;
}
