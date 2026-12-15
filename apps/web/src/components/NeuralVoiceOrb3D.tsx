import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface NeuralVoiceOrb3DProps {
  isSpeaking?: boolean;
  activeMode?: 'inbound' | 'bulk' | 'receptionist';
  activeLang?: string;
  className?: string;
}

const MODE_ACCENT_HEX: Record<'inbound' | 'bulk' | 'receptionist', number> = {
  inbound: 0x10b981, // Emerald 500
  bulk: 0xe4e4e7,    // Zinc 200
  receptionist: 0x34d399, // Emerald 400
};

export function NeuralVoiceOrb3D({
  isSpeaking = false,
  activeMode = 'inbound',
  activeLang = 'hinglish',
  className = '',
}: NeuralVoiceOrb3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isSpeakingRef = useRef(isSpeaking);
  const activeModeRef = useRef(activeMode);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    activeModeRef.current = activeMode;
  }, [activeMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, 5.2);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Outer architectural icosahedron wireframe
    const icoGeo = new THREE.IcosahedronGeometry(1.42, 2);
    const icoMat = new THREE.MeshBasicMaterial({
      color: 0x3f3f46,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    const icoMesh = new THREE.Mesh(icoGeo, icoMat);
    rootGroup.add(icoMesh);

    // 2. Inner acoustic Fibonacci particle sphere
    const particleCount = 360;
    const basePositions = new Float32Array(particleCount * 3);
    const dynamicPositions = new Float32Array(particleCount * 3);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < particleCount; i++) {
      const y = 1 - (i / (particleCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      const r = 1.05;
      const x = Math.cos(theta) * radiusAtY * r;
      const z = Math.sin(theta) * radiusAtY * r;
      const idx = i * 3;
      basePositions[idx] = x;
      basePositions[idx + 1] = y * r;
      basePositions[idx + 2] = z;
      dynamicPositions[idx] = x;
      dynamicPositions[idx + 1] = y * r;
      dynamicPositions[idx + 2] = z;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(dynamicPositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: MODE_ACCENT_HEX[activeModeRef.current],
      size: 0.045,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
    });
    const particleCloud = new THREE.Points(particleGeo, particleMat);
    rootGroup.add(particleCloud);

    // 3. Two independent orbital frequency rings
    const ringGeo1 = new THREE.TorusGeometry(1.85, 0.01, 12, 96);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.35,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI * 0.38;
    ring1.rotation.y = Math.PI * 0.14;
    rootGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(2.1, 0.008, 12, 96);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x52525b,
      transparent: true,
      opacity: 0.3,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = -Math.PI * 0.28;
    ring2.rotation.y = Math.PI * 0.42;
    rootGroup.add(ring2);

    // Mouse parallax tracking
    const targetPointer = { x: 0, y: 0 };
    const currentPointer = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetPointer.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetPointer.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    const handlePointerLeave = () => {
      targetPointer.x = 0;
      targetPointer.y = 0;
    };

    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerleave', handlePointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();
    let currentPulse = 0;

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime();
      const speaking = isSpeakingRef.current;

      // Smoothly interpolate accent color by active mode
      const targetColor = new THREE.Color(MODE_ACCENT_HEX[activeModeRef.current]);
      particleMat.color.lerp(targetColor, 0.08);

      // Smooth speech energy envelope
      const targetPulse = speaking ? 1 : 0;
      currentPulse += (targetPulse - currentPulse) * 0.08;

      if (!prefersReducedMotion) {
        // Mouse parallax
        currentPointer.x += (targetPointer.x - currentPointer.x) * 0.06;
        currentPointer.y += (targetPointer.y - currentPointer.y) * 0.06;
        rootGroup.rotation.y = elapsed * (0.16 + currentPulse * 0.24) + currentPointer.x * 0.35;
        rootGroup.rotation.x = Math.sin(elapsed * 0.35) * 0.1 + currentPointer.y * 0.22;

        // Wireframe breathing
        const breathScale = 1 + Math.sin(elapsed * (speaking ? 5.2 : 1.4)) * (0.02 + currentPulse * 0.06);
        icoMesh.scale.setScalar(breathScale);
        icoMat.opacity = 0.36 + currentPulse * 0.24;

        // Acoustic particle radial modulation
        const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const waveAmp = 0.025 + currentPulse * 0.14;
        const waveFreq = speaking ? 6.5 : 2.0;

        for (let i = 0; i < particleCount; i++) {
          const idx = i * 3;
          const bx = basePositions[idx];
          const by = basePositions[idx + 1];
          const bz = basePositions[idx + 2];
          const wave = Math.sin(elapsed * waveFreq + bx * 3.1 + by * 2.7 + bz * 2.3) * waveAmp;
          const scale = 1 + wave;
          arr[idx] = bx * scale;
          arr[idx + 1] = by * scale;
          arr[idx + 2] = bz * scale;
        }
        posAttr.needsUpdate = true;

        // Orbital rings rotation
        ring1.rotation.z = elapsed * (0.28 + currentPulse * 0.45);
        ring2.rotation.z = -elapsed * (0.18 + currentPulse * 0.3);
        ringMat1.opacity = 0.32 + currentPulse * 0.38;
      }

      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);

      icoGeo.dispose();
      icoMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        className={`relative flex items-center justify-center rounded-2xl border border-[#27272A] bg-[#111113]/80 ${className}`}
        aria-label="Neural Voice Engine Visualization"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className={`h-24 w-24 rounded-full border border-emerald-500/40 flex items-center justify-center ${isSpeaking ? 'animate-pulse bg-emerald-500/10' : 'bg-[#09090B]'}`}>
            <div className="h-3 w-3 rounded-full bg-emerald-400" />
          </div>
          <span className="font-mono-code text-[11px] uppercase tracking-widest text-[#A1A1AA]">
            Sarvam Neural Core · {activeLang}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full select-none ${className}`}>
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="Interactive 3D Neural Voice Engine"
      />
      {/* Minimal telemetry HUD overlay inside orb frame */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] font-mono-code text-[#A1A1AA]">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27272A] bg-[#09090B]/85 px-2.5 py-1 backdrop-blur-sm">
          <span className={`h-1.5 w-1.5 rounded-full ${isSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-400'}`} />
          {isSpeaking ? 'SYNTHESIZING STREAM' : 'NEURAL ENGINE READY'}
        </span>
        <span className="rounded-full border border-[#27272A] bg-[#09090B]/85 px-2.5 py-1 uppercase backdrop-blur-sm tabular-nums">
          {activeLang} · &lt;420ms
        </span>
      </div>
    </div>
  );
}
