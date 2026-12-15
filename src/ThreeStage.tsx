import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ArrowDownToLine, Maximize2 } from 'lucide-react';

type Props = { modelUrl?: string | null; playing?: boolean; preset?: string; duration?: number; onToast?: (message: string) => void };

function disposeTree(root: THREE.Object3D) {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      });
    }
  });
}

export default function SceneViewport({ modelUrl, playing = true, preset = 'Turntable', duration = 4, onToast = () => {} }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ playing, preset, duration });
  const toast = useRef(onToast);
  const scan = useRef<THREE.Group | null>(null);
  const [ready, setReady] = useState(false);
  const [modelState, setModelState] = useState<'proxy' | 'loading' | 'scan' | 'failed'>('proxy');
  live.current = { playing, preset, duration };
  toast.current = onToast;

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
    const object = new THREE.Group(); object.name = 'SceneObject'; scene.add(object);
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x7888e9, metalness: .22, roughness: .25, clearcoat: .82, clearcoatRoughness: .16 });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(.92, 4), bodyMat); body.position.y = .85; object.add(body);
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xc5c9ff, metalness: .65, roughness: .24, emissive: 0x343b83, emissiveIntensity: .45 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(.68, .035, 12, 100), bandMat); band.position.y = .86; band.rotation.x = Math.PI / 2.3; object.add(band);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x929aff, transparent: true, opacity: .4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, .008, 6, 140), ringMat); ring.rotation.x = 1.08; ring.position.y = .75; object.add(ring);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(.82, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .22 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.028; scene.add(shadow);
    const resize = new ResizeObserver(() => { const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }); resize.observe(el);
    el.replaceChildren(renderer.domElement); setReady(true);
    let raf = 0; const start = performance.now();
    const reset = () => { camera.position.set(3.5, 2.5, 5.4); controls.target.set(0, .55, 0); controls.update(); };
    window.addEventListener('scene-reset', reset);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const t = (now - start) / 1000, state = live.current;
      const seconds = Math.max(1, state.duration || 4), phase = (t % seconds) / seconds * Math.PI * 2;
      if (state.playing) {
        object.position.y = state.preset.toLowerCase().includes('bounce') ? Math.abs(Math.sin(phase * 1.5)) * .22 : Math.sin(phase * 2) * .035;
        if (state.preset.toLowerCase().includes('orbit') || state.preset.toLowerCase().includes('turntable')) object.rotation.y = t * Math.PI / 2;
        else object.rotation.y = Math.sin(t * .45) * .16;
        const squash = state.preset.toLowerCase().includes('squash') ? 1 - Math.max(0, Math.sin(phase)) * .12 : 1;
        object.scale.set(1 + (1 - squash) * .6, squash, 1 + (1 - squash) * .6);
      }
      body.position.y = .85; band.position.y = .86; ring.position.y = .75; ring.rotation.z = t * .12;
      shadow.scale.setScalar(1 - Math.max(0, object.position.y) * .25);
      controls.update(); renderer.render(scene, camera);
    };
    tick(performance.now());

    const loader = new GLTFLoader();
    let disposed = false;
    if (modelUrl) {
      setModelState('loading');
      loader.load(modelUrl, (gltf) => {
        if (disposed) { disposeTree(gltf.scene); return; }
        const oldChildren = [...object.children];
        oldChildren.forEach((child) => { object.remove(child); disposeTree(child); });
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDimension = Math.max(size.x, size.y, size.z);
        if (!Number.isFinite(maxDimension) || maxDimension <= 0) { setModelState('failed'); toast.current('The downloaded GLB has no visible geometry.'); return; }
        model.scale.setScalar(1.7 / maxDimension);
        model.position.set(-center.x * model.scale.x, -box.min.y * model.scale.y, -center.z * model.scale.z);
        object.add(model);
        scan.current = model;
        setModelState('scan');
      }, undefined, (error) => { console.error('GLB preview failed', error); if (!disposed) { setModelState('failed'); toast.current('Scan preview could not be loaded; the procedural proxy remains available.'); } });
    } else { scan.current = null; setModelState('proxy'); }

    return () => {
      disposed = true; scan.current = null; cancelAnimationFrame(raf); window.removeEventListener('scene-reset', reset); resize.disconnect(); controls.dispose();
      disposeTree(object); floor.geometry.dispose(); (floor.material as THREE.Material).dispose(); shadow.geometry.dispose(); (shadow.material as THREE.Material).dispose(); grid.geometry.dispose(); (grid.material as THREE.Material).dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [modelUrl]);

  const exportGlb = () => {
    const scene = new THREE.Scene();
    const object = new THREE.Group(); object.name = 'SceneObject';
    if (scan.current) {
      object.add(scan.current.clone(true));
    } else {
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(.92, 4), new THREE.MeshStandardMaterial({ color: 0x7888e9, metalness: .22, roughness: .25 })); body.name = 'ProxyBody'; body.position.y = .85; object.add(body);
      const band = new THREE.Mesh(new THREE.TorusGeometry(.68, .035, 12, 100), new THREE.MeshStandardMaterial({ color: 0xc5c9ff, metalness: .65, roughness: .24 })); band.name = 'ProxyDetail'; band.position.y = .86; band.rotation.x = Math.PI / 2.3; object.add(band);
    }
    scene.add(object);
    const times = [0, 1, 2, 3, 4];
    const bob = new THREE.VectorKeyframeTrack('SceneObject.position', times, [0,0,0, 0,.2,0, 0,0,0, 0,.2,0, 0,0,0]);
    const squash = new THREE.VectorKeyframeTrack('SceneObject.scale', times, [1,1,1, 1.06,.92,1.06, 1,1,1, 1.06,.92,1.06, 1,1,1]);
    const turnValues = times.flatMap(seconds => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), seconds * Math.PI / 2).toArray());
    const turn = new THREE.QuaternionKeyframeTrack('SceneObject.quaternion', times, turnValues);
    const clip = new THREE.AnimationClip('Turntable bounce', 4, [bob, squash, turn]);
    new GLTFExporter().parse(scene, result => { const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = scan.current ? 'ghost-canvas-animated-scan.glb' : 'ghost-canvas-animated-proxy.glb'; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 1000); onToast(scan.current ? 'Animated scan GLB exported.' : 'Animated procedural proxy exported; no scan is loaded.'); }, err => { console.error(err); onToast('GLB export failed.'); }, { binary: true, animations: [clip] });
  };

  return <div className="scene-viewport" ref={host} aria-label="Interactive 3D scene viewport"><div className="viewport-overlay"><span className="axis-label">X <i/> Y <b/> Z <em/></span><span className="object-label">{modelState === 'scan' ? 'RECONSTRUCTED SCAN' : modelState === 'loading' ? 'LOADING SCAN' : modelState === 'failed' ? 'SCAN UNAVAILABLE · PROXY' : 'SCENE OBJECT / PROXY MESH'}</span></div><div className="viewport-actions"><button onClick={exportGlb} title="Export animated GLB"><ArrowDownToLine size={14}/></button><button onClick={() => window.dispatchEvent(new Event('scene-reset'))} title="Reset view"><Maximize2 size={14}/></button></div>{!ready && <div className="webgl-fallback"><span className="fallback-shape"/><small>WebGL unavailable · showing scene preview</small></div>}</div>;
}
