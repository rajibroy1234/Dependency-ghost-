import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { audioBridge, type StudioMode } from '../core/audioBridge';
import { getVisualAnalyser } from '../audio/engine';
import type { ObjectProfile } from '../data/objects';

type Props = {
  mode: StudioMode;
  profile: ObjectProfile;
  aspect: 'landscape' | 'portrait';
  onCanvas: (canvas: HTMLCanvasElement | null) => void;
};

const vertexShader = `
  uniform float uTime;
  uniform float uBass;
  uniform float uWave;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vEnergy;
  void main() {
    vec3 p = position;
    float ripple = sin(position.x * 5.2 + uTime * 1.35) * cos(position.y * 4.4 - uTime * .8);
    float displacement = ripple * (.025 + uWave * .13) + uBass * .22 + uPulse * .09;
    p += normal * displacement;
    vNormal = normalize(normalMatrix * normal);
    vPosition = p;
    vEnergy = displacement;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uTime;
  uniform float uMid;
  uniform float uTreble;
  uniform float uFlash;
  uniform float uMetalness;
  uniform float uRoughness;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vEnergy;
  void main() {
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0))), 2.4);
    float bands = .5 + .5 * sin(vPosition.y * 7.0 + uTime * 1.7 + uMid * 4.0);
    vec3 base = mix(uColor, uAccent, clamp(fresnel * .88 + bands * uTreble * .28, 0.0, 1.0));
    float polish = mix(.78, 1.18, uMetalness) * (1.0 - uRoughness * .22);
    float glow = (.14 + fresnel * .72 + uTreble * .55 + uFlash * .9 + abs(vEnergy) * 1.7) * polish;
    gl_FragColor = vec4(base * glow, 1.0);
  }
`;

const waterVertex = `
  uniform float uTime;
  uniform float uWave;
  varying vec2 vUv;
  varying float vHeight;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(p.x * 1.1 + uTime * .8) * .12 + cos(p.y * 1.8 - uTime * .55) * .08;
    wave *= .35 + uWave;
    p.z += wave;
    vHeight = wave;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const waterFragment = `
  uniform float uTime;
  uniform float uWave;
  varying vec2 vUv;
  varying float vHeight;
  void main() {
    float lines = .5 + .5 * sin(vUv.x * 72.0 + vUv.y * 34.0 + uTime * 2.0);
    vec3 deep = vec3(.035, .14, .23);
    vec3 crest = vec3(.20, .78, .86);
    vec3 color = mix(deep, crest, clamp(lines * .32 + abs(vHeight) * 2.0 + uWave * .35, 0.0, .85));
    gl_FragColor = vec4(color, .72);
  }
`;

function geometryFor(profile: ObjectProfile): THREE.BufferGeometry {
  const a = profile.archetype;
  if (a === 'BRITTLE_SOLID') return new THREE.DodecahedronGeometry(1, 1);
  if (a === 'METALLIC_RESONATOR') return new THREE.TorusKnotGeometry(.66, .2, 140, 16, 2, 3);
  if (a === 'FLUID_WATER') return new THREE.SphereGeometry(.91, 80, 52);
  if (a === 'FIRE_PLASMA') return new THREE.TetrahedronGeometry(.98, 3);
  if (a === 'WOOD_ORGANIC') return new THREE.CylinderGeometry(.62, .82, 1.8, 36, 6, false);
  if (a === 'GRANULAR_TERRAIN') return new THREE.IcosahedronGeometry(.97, 2);
  if (a === 'MECHANICAL_ROTOR') return new THREE.TorusGeometry(.68, .25, 18, 80);
  if (a === 'ELASTIC_SOFT') return new THREE.SphereGeometry(.88, 72, 48);
  if (a === 'SCI_FI') return new THREE.OctahedronGeometry(.92, 3);
  return new THREE.BoxGeometry(1.35, 1.55, .72, 5, 5, 4);
}

export default function CanvasViewport({ mode, profile, aspect, onCanvas }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    setWebglError(false);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError(true);
      onCanvas(null);
      return;
    }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
    camera.position.set(0, .25, 5.6);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x08090d, 0);
    host.replaceChildren(renderer.domElement);
    onCanvas(renderer.domElement);

    const color = new THREE.Color(profile.color);
    const accent = new THREE.Color(profile.actions[0]?.tint || '#a78bfa');
    const uniforms = {
      uTime: { value: 0 }, uBass: { value: 0 }, uMid: { value: 0 }, uTreble: { value: 0 },
      uWave: { value: 0 }, uPulse: { value: 0 }, uFlash: { value: 0 },
      uMetalness: { value: profile.metallicness }, uRoughness: { value: profile.roughness },
      uColor: { value: color }, uAccent: { value: accent },
    };
    const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
    const subject = new THREE.Mesh(geometryFor(profile), material);
    subject.position.y = .12;
    scene.add(subject);

    const waterUniforms = { uTime: { value: 0 }, uWave: { value: 0 } };
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 5, 90, 50),
      new THREE.ShaderMaterial({ vertexShader: waterVertex, fragmentShader: waterFragment, uniforms: waterUniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    water.rotation.x = -.22;
    water.position.set(0, -1.28, -.55);
    water.visible = mode !== 'music';
    scene.add(water);

    const starCount = mode === 'nature' ? 250 : 420;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      starPositions[i * 3] = (Math.random() - .5) * 11;
      starPositions[i * 3 + 1] = (Math.random() - .5) * 6;
      starPositions[i * 3 + 2] = (Math.random() - .5) * 5 - 2;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const particleMaterial = new THREE.PointsMaterial({ color: profile.color, size: mode === 'nature' ? .027 : .018, transparent: true, opacity: .58, sizeAttenuation: true });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    const glow = new THREE.PointLight(profile.color, 2.1, 8);
    glow.position.set(1.7, 1.5, 2.6);
    const fill = new THREE.PointLight(0x6253ca, 1.2, 8);
    fill.position.set(-2.2, -1, 1.5);
    scene.add(glow, fill, new THREE.AmbientLight(0xffffff, .25));

    let raf = 0;
    const bins = new Uint8Array(1024);
    const clock = new THREE.Clock();
    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const animate = () => {
      raf = window.requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const activeAnalyser = getVisualAnalyser();
      let bass = 0, mid = 0, treble = 0;
      if (activeAnalyser) {
        const count = Math.min(activeAnalyser.frequencyBinCount, bins.length);
        activeAnalyser.getByteFrequencyData(bins.subarray(0, count));
        const mean = (start: number, end: number) => {
          let sum = 0; let n = 0;
          for (let i = start; i < Math.min(end, count); i += 1) { sum += bins[i]; n += 1; }
          return n ? sum / n / 255 : 0;
        };
        bass = mean(1, 12); mid = mean(12, 90); treble = mean(90, 350);
      } else {
        bass = .035 + Math.sin(elapsed * 1.1) * .025;
        mid = .08 + Math.sin(elapsed * .4) * .025;
        treble = .025 + Math.sin(elapsed * 1.7) * .015;
      }
      audioBridge.bass = bass; audioBridge.mid = mid; audioBridge.treble = treble;
      audioBridge.waveHeight = audioBridge.waveHeight * .94 + bass * .12;
      audioBridge.pulse *= .92;
      audioBridge.lightning *= .86;
      uniforms.uTime.value = elapsed;
      uniforms.uBass.value = bass;
      uniforms.uMid.value = mid;
      uniforms.uTreble.value = treble;
      uniforms.uWave.value = audioBridge.waveHeight;
      uniforms.uPulse.value = audioBridge.pulse;
      uniforms.uFlash.value = audioBridge.lightning;
      waterUniforms.uTime.value = elapsed;
      waterUniforms.uWave.value = audioBridge.waveHeight + mid * .25;
      subject.rotation.y = elapsed * (mode === 'music' ? .15 : .07) + mid * .25;
      subject.rotation.x = Math.sin(elapsed * .25) * .16 + treble * .08;
      const scale = profile.scale * (1 + bass * .14 + audioBridge.pulse * .045);
      subject.scale.setScalar(scale);
      particles.rotation.y = elapsed * .012;
      particles.rotation.z = Math.sin(elapsed * .08) * .04;
      glow.intensity = 1.3 + treble * 3.5 + audioBridge.lightning * 4;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      onCanvas(null);
      subject.geometry.dispose(); material.dispose();
      water.geometry.dispose(); (water.material as THREE.Material).dispose();
      particleGeometry.dispose(); particleMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [mode, profile, aspect, onCanvas]);

  return (
    <div className={`visual-viewport ${aspect}`} ref={hostRef}>
      {webglError && <div className="webgl-fallback"><div className="fallback-orb"/><strong>WebGL unavailable</strong><span>Audio generation still works; enable hardware acceleration for the 3D preview.</span></div>}
      <div className="viewport-vignette"/>
    </div>
  );
}
