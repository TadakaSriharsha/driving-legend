import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Html, Stars } from '@react-three/drei';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft, ArrowUp, Award, BatteryCharging, Check, ChevronDown, ChevronLeft, ChevronRight,
  CircleHelp, Clock3, Coins, Gauge, Headphones, Map, Pause, Play, RotateCcw,
  Route, Settings as SettingsIcon, Shield, ShoppingBag, Volume2,
  Wind, Wrench, Zap,
} from 'lucide-react';
import * as THREE from 'three';
import { ACHIEVEMENTS, DAILY_CHALLENGES, DEFAULT_STATS, applyProgress, normalizeProgress } from './progression.js';

const CARS = [
  { id: 'pulse', name: 'Pulse GT', type: 'SPORTS', price: 0, color: '#f05b35', top: 218, accel: 8.2, brake: 9.2, handling: 7.8, weight: 1240 },
  { id: 'metro', name: 'Metro S', type: 'HATCHBACK', price: 700, color: '#50a8ff', top: 174, accel: 6.1, brake: 7.4, handling: 8.6, weight: 1180 },
  { id: 'solace', name: 'Solace LX', type: 'SEDAN', price: 1200, color: '#d3d8df', top: 192, accel: 6.8, brake: 8, handling: 7.3, weight: 1510 },
  { id: 'summit', name: 'Summit X', type: 'SUV', price: 1750, color: '#8e9b64', top: 182, accel: 6.4, brake: 7.2, handling: 6.7, weight: 1930 },
  { id: 'volt', name: 'Volt E', type: 'ELECTRIC', price: 2300, color: '#50dfb3', top: 205, accel: 9.1, brake: 8.8, handling: 8.1, weight: 1640 },
  { id: 'monarch', name: 'Monarch V', type: 'LUXURY', price: 3200, color: '#a18cff', top: 211, accel: 7.7, brake: 8.5, handling: 7.6, weight: 1760 },
  { id: 'rally', name: 'Rally R', type: 'SPORTS', price: 4100, color: '#f4c84b', top: 232, accel: 9.4, brake: 9.1, handling: 9.2, weight: 1120 },
  { id: 'terra', name: 'Terra 4', type: 'SUV', price: 4900, color: '#ec785f', top: 190, accel: 7.1, brake: 7.7, handling: 7.2, weight: 1860 },
];
export const CITIES = [
  { id: 'meridian', name: 'Meridian', district: 'MERIDIAN · DISTRICT 01', daySky: '#9aafb1', nightSky: '#111923', ground: '#20282b', road: '#30363a', sidewalk: '#59605d', buildingColors: ['#1a2730', '#202b32', '#26343a', '#17232c', '#29343a'], windowColor: '#f1bf79', heights: [8, 24], treeColor: '#42614c' },
  { id: 'sol', name: 'Sol Coast', district: 'SOL COAST · MARINA DISTRICT', daySky: '#d8bba0', nightSky: '#251b22', ground: '#38332e', road: '#48413b', sidewalk: '#887d6d', buildingColors: ['#a7795b', '#c0946c', '#8d6654', '#d2ad7d', '#a88c72'], windowColor: '#ffe0a2', heights: [5, 14], treeColor: '#64724a' },
  { id: 'alpine', name: 'Alpine City', district: 'ALPINE CITY · NORTH QUARTER', daySky: '#a9c1d0', nightSky: '#121b2b', ground: '#202b32', road: '#303a43', sidewalk: '#65727a', buildingColors: ['#35454d', '#47555a', '#293a43', '#566165', '#33414b'], windowColor: '#b8deef', heights: [10, 28], treeColor: '#3e5b50' },
];
export const TRAFFIC_SIGNAL_POSITIONS = [-84, 0, 84].flatMap((z) => [-1, 1].map((side) => ({ x: side * 5.2, z, phase: Math.floor(z / 84) })));
const WEATHER_OPTIONS = ['Clear', 'Cloudy', 'Rain', 'Thunderstorm', 'Snow', 'Fog'];
const PhysicsGame = lazy(() => import('./PhysicsGame.jsx'));
const MODES = [
  { id: 'free', title: 'Free drive', subtitle: 'Your city. Your pace.', icon: Wind, tag: 'EXPLORE' },
  { id: 'parking', title: 'Parking challenge', subtitle: 'Precision is everything.', icon: Map, tag: '90 SEC' },
  { id: 'traffic', title: 'Traffic run', subtitle: 'Read the road ahead.', icon: Shield, tag: 'RULES APPLY' },
  { id: 'trial', title: 'Time trial', subtitle: 'Beat the clock. Own the line.', icon: Clock3, tag: '2 MIN' },
  { id: 'drift', title: 'Drift trial', subtitle: 'Link clean slides. Chase the combo.', icon: Gauge, tag: '90 SEC' },
  { id: 'highway', title: 'Highway drive', subtitle: 'Open road. Fast lanes.', icon: Route, tag: 'HIGH SPEED' },
  { id: 'career', title: 'Career', subtitle: 'Build your driving legacy.', icon: Award, tag: '3 MISSIONS' },
  { id: 'coin-run', title: 'Coin run', subtitle: 'Sweep the streets for tokens.', icon: Coins, tag: '8 TOKENS' },
];
const COLORS = ['#f05b35', '#50a8ff', '#50dfb3', '#f4c84b', '#a18cff', '#edf0f4', '#292e34', '#e77d92'];
const DEFAULT_SAVE = { coins: 1600, xp: 0, level: 1, unlocked: ['pulse'], selected: 'pulse', paint: {}, wheels: {}, upgrades: {}, completed: [], best: 0, stats: DEFAULT_STATS, daily: null, achievements: [], settings: { quality: 'High', weather: 'Clear', time: 'Dynamic', city: 'meridian', sound: true, wheel: false, transmission: 'Automatic' } };

function readSave() {
  try {
    const stored = JSON.parse(localStorage.getItem('drive-legends-save') || 'null');
    if (!stored) return normalizeProgress(DEFAULT_SAVE);
    const save = { ...DEFAULT_SAVE, ...stored, settings: { ...DEFAULT_SAVE.settings, ...stored.settings } };
    if (!CITIES.some((city) => city.id === save.settings.city)) save.settings.city = DEFAULT_SAVE.settings.city;
    if (!WEATHER_OPTIONS.includes(save.settings.weather)) save.settings.weather = DEFAULT_SAVE.settings.weather;
    save.unlocked = Array.isArray(save.unlocked) ? [...new Set(['pulse', ...save.unlocked.filter((id) => CARS.some((car) => car.id === id))])] : ['pulse'];
    if (!save.unlocked.includes(save.selected)) save.selected = save.unlocked[0];
    return normalizeProgress(save);
  } catch (error) {
    console.warn('Could not load local driver progress:', error);
    return normalizeProgress(DEFAULT_SAVE);
  }
}

function useSave() {
  const [save, setSave] = useState(readSave);
  useEffect(() => localStorage.setItem('drive-legends-save', JSON.stringify(save)), [save]);
  return [save, setSave];
}

export const input = { forward: false, reverse: false, left: false, right: false, steer: 0, handbrake: false, horn: false, nitro: false, shiftUp: false, shiftDown: false };
export function CarModel({ color = '#f05b35', scale = 1, wheels = true, type = 'SPORTS', wheelStyle = 'Alloy', wheelSpeed = 0, steering = 0, suspension }) {
  const wheelRefs = useRef([]);
  const model = useRef();
  const sideWindowShape = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.68, -0.17);
    shape.lineTo(-0.46, 0.17);
    shape.lineTo(0.42, 0.17);
    shape.lineTo(0.68, -0.17);
    shape.closePath();
    return shape;
  }, []);
  const isSuv = type === 'SUV';
  const isHatch = type === 'HATCHBACK' || type === 'ELECTRIC';
  const bodyLength = isHatch ? 3.2 : 3.55;
  const bodyHeight = isSuv ? 0.7 : 0.56;
  const cabinHeight = isSuv ? 0.72 : isHatch ? 0.63 : 0.56;
  const rimColor = wheelStyle === 'Blackout' ? '#29343a' : wheelStyle === 'Copper' ? '#bf8060' : '#b6c1ca';
  useFrame((_, delta) => {
    wheelRefs.current.forEach((wheel, index) => {
      if (!wheel) return;
      wheel.rotation.x -= delta * wheelSpeed / 0.34;
      wheel.rotation.y = index < 2 ? steering * 0.42 : 0;
      wheel.position.y = 0.28 + (suspension?.[index] || 0);
    });
    if (model.current) model.current.rotation.z = THREE.MathUtils.damp(model.current.rotation.z, -steering * Math.min(Math.abs(wheelSpeed) / 12, 0.055), 6, delta);
  });
  return (
    <group ref={model} scale={scale}>
      <mesh castShadow position={[0, bodyHeight / 2 + 0.15, 0]}><boxGeometry args={[isSuv ? 1.94 : 1.84, bodyHeight, bodyLength]} /><meshStandardMaterial color={color} metalness={0.62} roughness={0.28} /></mesh>
      <mesh castShadow position={[0, bodyHeight + cabinHeight * 0.48, -0.12]}><boxGeometry args={[isSuv ? 1.62 : 1.55, cabinHeight, isHatch ? 1.7 : 1.75]} /><meshStandardMaterial color="#18232c" metalness={0.52} roughness={0.24} /></mesh>
      <mesh position={[0, bodyHeight + cabinHeight * 0.48, -0.11]}><boxGeometry args={[1.42, cabinHeight * 0.7, isHatch ? 1.52 : 1.58]} /><meshStandardMaterial color="#172834" metalness={0.3} roughness={0.18} /></mesh>
      <mesh position={[0, bodyHeight + cabinHeight * 0.36, -0.94]}><boxGeometry args={[1.44, 0.06, 0.035]} /><meshStandardMaterial color="#263a47" metalness={0.4} roughness={0.16} /></mesh>
      {[-1, 1].map((side) => (
        <group key={`side-detail-${side}`}>
          <mesh position={[side * 0.79, bodyHeight + cabinHeight * 0.48, -0.12]} rotation={[0, side * Math.PI / 2, 0]}>
            <shapeGeometry args={[sideWindowShape]} />
            <meshStandardMaterial color="#31505e" metalness={0.42} roughness={0.17} />
          </mesh>
          <mesh position={[side * 0.79, bodyHeight + cabinHeight * 0.48, 0.12]}><boxGeometry args={[0.035, cabinHeight * 0.62, 0.06]} /><meshStandardMaterial color={color} metalness={0.62} roughness={0.28} /></mesh>
          <mesh position={[side * 1.03, bodyHeight + 0.26, -0.48]} castShadow><boxGeometry args={[0.2, 0.11, 0.24]} /><meshStandardMaterial color={color} metalness={0.62} roughness={0.28} /></mesh>
          <mesh position={[side * 0.925, 0.47, 0.34]}><boxGeometry args={[0.035, 0.045, 0.2]} /><meshStandardMaterial color="#aebbc0" metalness={0.82} roughness={0.24} /></mesh>
          <mesh position={[side * 0.91, 0.24, 0]}><boxGeometry args={[0.09, 0.11, 1.25]} /><meshStandardMaterial color="#252c30" metalness={0.36} roughness={0.52} /></mesh>
        </group>
      ))}
      <mesh position={[0, bodyHeight + 0.16, -0.55]}><boxGeometry args={[0.035, 0.018, 0.82]} /><meshStandardMaterial color="#c7a68a" metalness={0.6} roughness={0.34} /></mesh>
      <mesh position={[0, 0.34, -bodyLength / 2 - 0.06]}><boxGeometry args={[1.12, 0.14, 0.08]} /><meshStandardMaterial color="#101619" metalness={0.42} roughness={0.38} /></mesh>
      <mesh position={[0, 0.36, -bodyLength / 2 - 0.105]}><boxGeometry args={[0.16, 0.045, 0.015]} /><meshStandardMaterial color="#a9b5b8" metalness={0.82} roughness={0.24} /></mesh>
      <mesh position={[0, 0.2, -bodyLength / 2 - 0.1]}><boxGeometry args={[1.92, 0.07, 0.2]} /><meshStandardMaterial color="#171c1f" metalness={0.34} roughness={0.46} /></mesh>
      <mesh position={[-1.01, bodyHeight + 0.18, -0.48]} castShadow><boxGeometry args={[0.24, 0.12, 0.32]} /><meshStandardMaterial color={color} metalness={0.58} roughness={0.28} /></mesh>
      <mesh position={[1.01, bodyHeight + 0.18, -0.48]} castShadow><boxGeometry args={[0.24, 0.12, 0.32]} /><meshStandardMaterial color={color} metalness={0.58} roughness={0.28} /></mesh>
      <mesh position={[0, bodyHeight + 0.06, bodyLength / 2 + 0.055]}><boxGeometry args={[1.6, 0.16, 0.11]} /><meshStandardMaterial color="#15191c" metalness={0.4} roughness={0.5} /></mesh>
      <mesh position={[0, bodyHeight + 0.06, -bodyLength / 2 - 0.055]}><boxGeometry args={[1.52, 0.14, 0.11]} /><meshStandardMaterial color="#24292d" metalness={0.55} roughness={0.36} /></mesh>
      <mesh position={[-0.58, 0.46, bodyLength / 2 + 0.025]}><boxGeometry args={[0.48, 0.13, 0.06]} /><meshStandardMaterial color="#ff433d" emissive="#c11e18" emissiveIntensity={2.1} /></mesh>
      <mesh position={[0.58, 0.46, bodyLength / 2 + 0.025]}><boxGeometry args={[0.48, 0.13, 0.06]} /><meshStandardMaterial color="#ff433d" emissive="#c11e18" emissiveIntensity={2.1} /></mesh>
      <mesh position={[-0.54, 0.51, -bodyLength / 2 - 0.025]}><boxGeometry args={[0.46, 0.12, 0.07]} /><meshStandardMaterial color="#edf5ff" emissive="#a9d8ff" emissiveIntensity={1.8} /></mesh>
      <mesh position={[0.54, 0.51, -bodyLength / 2 - 0.025]}><boxGeometry args={[0.46, 0.12, 0.07]} /><meshStandardMaterial color="#edf5ff" emissive="#a9d8ff" emissiveIntensity={1.8} /></mesh>
      <mesh position={[0, 0.19, 0.5]}><boxGeometry args={[1.72, 0.1, 0.9]} /><meshStandardMaterial color="#20252b" metalness={0.45} /></mesh>
      {wheels && [-1, 1].flatMap((side) => [-1, 1].map((axle, i) => (
        <group key={`${side}-${axle}`} ref={(el) => { wheelRefs.current[i * 2 + (side === 1 ? 1 : 0)] = el; }} position={[side * 0.94, 0.28, axle * (isHatch ? 0.99 : 1.12)]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.34, 0.34, 0.22, 16]} /><meshStandardMaterial color="#101317" roughness={0.86} /></mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[side * 0.12, 0, 0]}><cylinderGeometry args={[0.19, 0.19, 0.025, wheelStyle === 'Aero' ? 8 : 12]} /><meshStandardMaterial color={rimColor} metalness={0.85} roughness={0.25} /></mesh>
          <mesh rotation={[0, Math.PI / 2, 0]} position={[side * 0.145, 0, 0]}><torusGeometry args={[0.145, 0.014, 6, 16]} /><meshStandardMaterial color={rimColor} metalness={0.9} roughness={0.2} /></mesh>
          {Array.from({ length: wheelStyle === 'Aero' ? 8 : 5 }, (_, spoke) => (
            <mesh key={spoke} position={[side * 0.15, 0, 0]} rotation={[spoke * Math.PI * 2 / (wheelStyle === 'Aero' ? 8 : 5), 0, 0]}>
              <boxGeometry args={[0.026, 0.24, 0.035]} />
              <meshStandardMaterial color={rimColor} metalness={0.88} roughness={0.22} />
            </mesh>
          ))}
          <mesh rotation={[0, 0, Math.PI / 2]} position={[side * 0.17, 0, 0]}><cylinderGeometry args={[0.052, 0.052, 0.025, 12]} /><meshStandardMaterial color="#d1d8da" metalness={0.92} roughness={0.18} /></mesh>
          <mesh position={[side * 0.145, 0.065, 0.11]}><boxGeometry args={[0.035, 0.12, 0.065]} /><meshStandardMaterial color="#b84c3c" metalness={0.45} roughness={0.42} /></mesh>
        </group>
      )))}
    </group>
  );
}

function PreviewCar({ car }) {
  const ref = useRef();
  const drag = useRef({ active: false, x: 0 });
  const [zoom, setZoom] = useState(1);
  useFrame((state, delta) => {
    if (ref.current && !drag.current.active) ref.current.rotation.y += delta * 0.2;
  });
  return <group ref={ref} position={[4.6, -0.4, 0]} scale={zoom} onPointerDown={(event) => { drag.current = { active: true, x: event.nativeEvent.clientX }; }} onPointerMove={(event) => { if (!drag.current.active || !ref.current) return; ref.current.rotation.y += (event.nativeEvent.clientX - drag.current.x) * 0.012; drag.current.x = event.nativeEvent.clientX; }} onPointerUp={() => { drag.current.active = false; }} onPointerLeave={() => { drag.current.active = false; }} onWheel={(event) => { event.stopPropagation(); setZoom((value) => THREE.MathUtils.clamp(value - event.deltaY * 0.001, 0.72, 1.42)); }}><Float speed={1.1} floatIntensity={0.2} rotationIntensity={0}><CarModel color={car.color} type={car.type} wheelStyle={car.wheelStyle} scale={1.1} /></Float></group>;
}

function PreviewCity() {
  const instances = useMemo(() => {
    let seed = 41;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    return Array.from({ length: 60 }, (_, i) => ({
      position: [(i % 10 - 4.5) * 5.2, 1.5 + rand() * 3.5, -14 - Math.floor(i / 10) * 6],
      size: [2.4 + rand() * 1.4, 3 + rand() * 7, 2.5 + rand() * 1.5],
      color: ['#17232d', '#1b2932', '#202c35', '#192630'][i % 4],
    }));
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]} receiveShadow><planeGeometry args={[220, 220]} /><meshStandardMaterial color="#10171c" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.16, -6]}><planeGeometry args={[220, 12]} /><meshStandardMaterial color="#20272b" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, -6]}><planeGeometry args={[220, 0.12]} /><meshBasicMaterial color="#b79a65" /></mesh>
      {instances.map((building, i) => (
        <group key={i} position={building.position}>
          <mesh position={[0, building.size[1] / 2, 0]} castShadow><boxGeometry args={building.size} /><meshStandardMaterial color={building.color} metalness={0.24} roughness={0.76} /></mesh>
          <mesh position={[0, building.size[1] / 2 + 0.03, building.size[2] / 2 + 0.006]}><planeGeometry args={[building.size[0] * 0.7, building.size[1] * 0.68]} /><meshBasicMaterial color="#f4a45f" transparent opacity={0.12} /></mesh>
        </group>
      ))}
      <Stars radius={100} depth={30} count={900} factor={3} saturation={0.15} fade speed={0.3} />
      <pointLight position={[7, 11, 1]} color="#ff7049" intensity={30} distance={40} />
    </group>
  );
}

export function createCityBuildings(cityId = 'meridian') {
  const city = CITIES.find((item) => item.id === cityId) || CITIES[0];
  const cityIndex = CITIES.indexOf(city);
  let seed = 12 + cityIndex * 837;
  const rand = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
  const blocks = [];
  for (let x = -4; x <= 3; x++) for (let z = -4; z <= 3; z++) {
    if (Math.abs(x) < 1 && Math.abs(z) < 1) continue;
    const height = city.heights[0] + rand() * (city.heights[1] - city.heights[0]);
    blocks.push({ position: [x * 28 + 14 + (rand() - 0.5) * 2, height / 2, z * 28 + 14 + (rand() - 0.5) * 2], scale: [5.4 + rand() * 3, height, 5.4 + rand() * 3], color: city.buildingColors[Math.floor(rand() * city.buildingColors.length)] });
  }
  return blocks;
}

function DayNightRig({ weather, time, daylight, city }) {
  const background = useRef();
  const fog = useRef();
  const hemisphere = useRef();
  const ambient = useRef();
  const sun = useRef();
  const warmLight = useRef();
  const lightning = useRef();
  const dayColor = useMemo(() => new THREE.Color(city.daySky), [city]);
  const nightColor = useMemo(() => new THREE.Color(city.nightSky), [city]);
  const daylightColor = useMemo(() => new THREE.Color('#fff1d2'), []);
  const moonlightColor = useMemo(() => new THREE.Color('#91b5ff'), []);
  const skyColor = useMemo(() => new THREE.Color(), []);
  const lightColor = useMemo(() => new THREE.Color(), []);
  const weatherColor = useMemo(() => new THREE.Color(), []);
  const weatherTint = useMemo(() => new THREE.Color(weather === 'Snow' ? '#bdcbd3' : weather === 'Thunderstorm' ? '#596371' : '#899598'), [weather]);
  const flashColor = useMemo(() => new THREE.Color('#e6f1ff'), []);

  useFrame((state) => {
    const level = time === 'Day' ? 1 : time === 'Night' ? 0 : 0.5 + Math.cos(state.clock.elapsedTime * 0.015) * 0.5;
    const overcast = weather === 'Cloudy' || weather === 'Snow' || weather === 'Thunderstorm';
    const flash = weather === 'Thunderstorm'
      ? Math.pow(Math.max(0, Math.sin(state.clock.elapsedTime * 1.1 + Math.sin(state.clock.elapsedTime * 0.13) * 4)), 48)
      : 0;
    daylight.current = level;
    skyColor.copy(nightColor).lerp(dayColor, level);
    weatherColor.copy(skyColor);
    if (overcast) weatherColor.lerp(weatherTint, weather === 'Thunderstorm' ? 0.52 : 0.32);
    if (flash > 0) weatherColor.lerp(flashColor, Math.min(0.9, flash * 0.8));
    lightColor.copy(moonlightColor).lerp(daylightColor, level);
    if (background.current) background.current.copy(weatherColor);
    if (fog.current) {
      fog.current.color.copy(weatherColor);
      fog.current.near = weather === 'Fog' ? 9 : weather === 'Thunderstorm' ? 28 : weather === 'Snow' ? 32 : weather === 'Rain' ? 40 : weather === 'Cloudy' ? 48 : 65;
      fog.current.far = weather === 'Fog' ? 78 : weather === 'Thunderstorm' ? 92 : weather === 'Snow' ? 105 : weather === 'Rain' ? 130 : weather === 'Cloudy' ? 145 : 185;
    }
    if (hemisphere.current) hemisphere.current.intensity = (0.42 + level * 0.48) * (overcast ? 0.78 : 1);
    if (ambient.current) ambient.current.intensity = (0.35 + level * 0.6) * (overcast ? 0.8 : 1);
    if (sun.current) {
      sun.current.intensity = (0.38 + level * 1.05) * (overcast ? 0.58 : 1) + flash * 3;
      sun.current.color.copy(lightColor).lerp(flashColor, flash);
    }
    if (warmLight.current) warmLight.current.intensity = (1 - level) * 18;
    if (lightning.current) lightning.current.intensity = flash * 2.5;
  });

  return <>
    <color ref={background} attach="background" args={['#9aafb1']} />
    <fog ref={fog} attach="fog" args={['#9aafb1', 65, 185]} />
    <hemisphereLight ref={hemisphere} args={['#d7e8f0', '#34392f', 0.9]} />
    <ambientLight ref={ambient} intensity={0.95} />
    <directionalLight ref={sun} position={[25, 45, 10]} intensity={1.4} color="#fff1d2" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={80} shadow-camera-bottom={-80} />
    <pointLight ref={warmLight} position={[2, 9, 0]} color="#ff984b" intensity={0} distance={48} />
    <directionalLight ref={lightning} position={[-25, 60, -35]} color="#dce9ff" intensity={0} />
  </>;
}

function DynamicStars({ daylight }) {
  const group = useRef();
  useFrame(() => { if (group.current) group.current.visible = daylight.current < 0.22; });
  return <group ref={group}><Stars radius={180} depth={50} count={700} factor={3} fade speed={0.1} /></group>;
}

function HighwayMarkings() {
  const mesh = useRef();
  const count = 2500;
  useEffect(() => {
    if (!mesh.current) return;
    const marker = new THREE.Object3D();
    let index = 0;
    for (let z = 80; z > -19920; z -= 16) for (const x of [-3.6, 3.6]) {
      marker.position.set(x, -0.184, z);
      marker.rotation.set(-Math.PI / 2, 0, 0);
      marker.updateMatrix();
      mesh.current.setMatrixAt(index, marker.matrix);
      index += 1;
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  }, []);
  return <instancedMesh ref={mesh} args={[undefined, undefined, count]}><planeGeometry args={[0.15, 7]} /><meshBasicMaterial color="#e5e0c8" /></instancedMesh>;
}

function HighwaySign({ position, label }) {
  return <group position={position}>
    <mesh position={[0, 2.4, 0]}><cylinderGeometry args={[0.06, 0.08, 4.8, 6]} /><meshStandardMaterial color="#657177" metalness={0.65} /></mesh>
    <mesh position={[0.65, 4.1, 0]}><boxGeometry args={[2.1, 1.15, 0.12]} /><meshStandardMaterial color="#173b35" metalness={0.18} roughness={0.7} /></mesh>
    <Html position={[0.65, 4.1, 0.08]} center distanceFactor={10}><div className="highway-sign-label">{label}</div></Html>
  </group>;
}

function HighwayEnvironment({ weather, time, playerPosition, city }) {
  const daylight = useRef(1);
  const center = -9900;
  const wetRoad = weather === 'Rain' || weather === 'Thunderstorm';
  return <>
    <DayNightRig weather={weather} time={time} daylight={daylight} city={city} />
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.26, center]} receiveShadow><planeGeometry args={[80, 20000]} /><meshStandardMaterial color="#252b2d" roughness={0.96} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, center]} receiveShadow><planeGeometry args={[16, 20000]} /><meshStandardMaterial color={wetRoad ? '#20272b' : weather === 'Snow' ? '#41484b' : '#30363a'} roughness={wetRoad ? 0.22 : 0.76} metalness={wetRoad ? 0.2 : 0.03} /></mesh>
      {[-1, 1].map((side) => <group key={side}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[side * 8.8, -0.19, center]}><planeGeometry args={[1.8, 20000]} /><meshStandardMaterial color="#626662" roughness={0.9} /></mesh>
        <mesh position={[side * 9.8, 0.55, center]}><boxGeometry args={[0.18, 0.72, 20000]} /><meshStandardMaterial color="#8c9697" metalness={0.78} roughness={0.34} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[side * 7.3, -0.18, center]}><planeGeometry args={[0.11, 20000]} /><meshBasicMaterial color="#f2e7c4" /></mesh>
      </group>)}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, center]}><planeGeometry args={[0.16, 20000]} /><meshBasicMaterial color="#f5c769" /></mesh>
      <HighwayMarkings />
      {[-350, -1250, -2800, -4700, -6800, -9100].map((z, index) => <HighwaySign key={z} position={[10.8, 0, z]} label={index < 2 ? 'SPEED LIMIT · 120' : `ROUTE 01 · ${index * 2 + 4} KM`} />)}
    </group>
    <WeatherEffects weather={weather} playerPosition={playerPosition} />
    {time === 'Night' && <Stars radius={180} depth={50} count={700} factor={3} fade speed={0.1} />}
    {time === 'Dynamic' && <DynamicStars daylight={daylight} />}
  </>;
}

export function RoadWorld({ weather, time, buildings, mode = 'city', playerPosition, cityId = 'meridian' }) {
  const city = CITIES.find((item) => item.id === cityId) || CITIES[0];
  const daylight = useRef(1);
  if (mode === 'highway') return <HighwayEnvironment weather={weather} time={time} playerPosition={playerPosition} city={city} />;
  const wetRoad = weather === 'Rain' || weather === 'Thunderstorm';
  const snowy = weather === 'Snow';
  return <>
    <DayNightRig weather={weather} time={time} daylight={daylight} city={city} />
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.26, 0]} receiveShadow><planeGeometry args={[240, 240]} /><meshStandardMaterial color={wetRoad ? '#182126' : snowy ? '#c8d1d2' : city.ground} roughness={wetRoad ? 0.28 : 0.92} metalness={wetRoad ? 0.18 : 0.02} /></mesh>
      {Array.from({ length: 9 }, (_, i) => i - 4).map((n) => (
        <group key={`road-${n}`}>
          {[-1, 1].map((side) => <group key={`sidewalk-${n}-${side}`}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[n * 28 + side * 5.85, -0.135, 0]}><planeGeometry args={[2.2, 240]} /><meshStandardMaterial color={snowy ? '#b9c4c6' : city.sidewalk} roughness={0.92} /></mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.135, n * 28 + side * 5.85]}><planeGeometry args={[240, 2.2]} /><meshStandardMaterial color={snowy ? '#b9c4c6' : city.sidewalk} roughness={0.92} /></mesh>
          </group>)}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[n * 28, -0.2, 0]} receiveShadow><planeGeometry args={[9.5, 240]} /><meshStandardMaterial color={snowy ? '#42494b' : city.road} roughness={wetRoad ? 0.22 : 0.78} metalness={wetRoad ? 0.22 : 0.03} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, n * 28]} receiveShadow><planeGeometry args={[240, 9.5]} /><meshStandardMaterial color={snowy ? '#42494b' : city.road} roughness={wetRoad ? 0.22 : 0.78} metalness={wetRoad ? 0.22 : 0.03} /></mesh>
          {Array.from({ length: 12 }, (_, j) => (
            <group key={`marks-${n}-${j}`}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[n * 28, -0.185, (j - 5.5) * 18]}><planeGeometry args={[0.12, 5]} /><meshBasicMaterial color="#c8c0a3" transparent opacity={0.56} /></mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(j - 5.5) * 18, -0.185, n * 28]}><planeGeometry args={[5, 0.12]} /><meshBasicMaterial color="#c8c0a3" transparent opacity={0.56} /></mesh>
            </group>
          ))}
          {[-3.05, 3.05].map((offset) => (
            <group key={`edge-${offset}`}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[n * 28 + offset, -0.182, 0]}><planeGeometry args={[0.09, 240]} /><meshBasicMaterial color="#f1e6b7" transparent opacity={0.8} /></mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.182, n * 28 + offset]}><planeGeometry args={[240, 0.09]} /><meshBasicMaterial color="#f1e6b7" transparent opacity={0.8} /></mesh>
            </group>
          ))}
        </group>
      ))}
      <Crosswalks />
      <Instances buildings={buildings} windowColor={city.windowColor} />
      <StreetDetails daylight={daylight} treeColor={city.treeColor} />
      <TrafficSignals />
      {time === 'Night' && <Stars radius={180} depth={50} count={700} factor={3} fade speed={0.1} />}
      {time === 'Dynamic' && <DynamicStars daylight={daylight} />}
    </group>
    <WeatherEffects weather={weather} playerPosition={playerPosition} />
  </>;
}

function Instances({ buildings, windowColor }) {
  const mesh = useRef();
  const windows = useRef();
  const windowPositions = useMemo(() => buildings.flatMap((building) => {
    const [x, y, z] = building.position;
    const [width, height, depth] = building.scale;
    const rows = Math.max(1, Math.floor((height - 1) / 1.7));
    const columns = Math.max(2, Math.floor(width / 1.25));
    return Array.from({ length: rows * columns }, (_, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      return [x - width / 2 + (column + 0.5) * width / columns, y - height / 2 + 1 + row * 1.7, z + depth / 2 + 0.018];
    });
  }), [buildings]);
  useEffect(() => {
    if (!mesh.current) return;
    const dummy = new THREE.Object3D();
    buildings.forEach((item, index) => {
      dummy.position.set(...item.position);
      dummy.scale.set(...item.scale);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(index, dummy.matrix);
      mesh.current.setColorAt(index, new THREE.Color(item.color));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    if (windows.current) {
      const dummy = new THREE.Object3D();
      windowPositions.forEach((position, index) => {
        dummy.position.set(...position);
        dummy.updateMatrix();
        windows.current.setMatrixAt(index, dummy.matrix);
      });
      windows.current.instanceMatrix.needsUpdate = true;
    }
  }, [buildings, windowPositions]);
  return <>
    <instancedMesh ref={mesh} args={[undefined, undefined, buildings.length]} castShadow receiveShadow><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial roughness={0.82} metalness={0.08} /></instancedMesh>
    <instancedMesh ref={windows} args={[undefined, undefined, windowPositions.length]}><boxGeometry args={[0.48, 0.72, 0.025]} /><meshStandardMaterial color={windowColor} emissive={windowColor} emissiveIntensity={0.12} roughness={0.34} metalness={0.28} /></instancedMesh>
  </>;
}

function Crosswalks() {
  const intersections = [-84, -28, 28, 84];
  return (
    <group>
      {intersections.flatMap((road) => [-1, 1].map((side) => (
        <group key={`${road}-${side}`} position={[road + side * 6.2, -0.174, road]}>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (i - 3) * 0.65]}><planeGeometry args={[1.4, 0.28]} /><meshBasicMaterial color="#dddcd2" transparent opacity={0.72} /></mesh>
          ))}
        </group>
      )))}
    </group>
  );
}

function TrafficSignals() {
  return <>{TRAFFIC_SIGNAL_POSITIONS.map(({ x, z, phase }) => <Signal key={`${x}-${z}`} position={[x, 0, z]} phase={phase} />)}</>;
}

function Signal({ position, phase }) {
  const red = useRef();
  const green = useRef();
  useFrame((state) => {
    const redLight = Math.sin(state.clock.elapsedTime * 0.32 + phase) > 0.36;
    if (red.current) red.current.material.emissiveIntensity = redLight ? 2 : 0.04;
    if (green.current) green.current.material.emissiveIntensity = redLight ? 0.04 : 2;
  });
  return <group position={position}>
    <mesh position={[0, 2.2, 0]}><cylinderGeometry args={[0.06, 0.09, 4.4, 6]} /><meshStandardMaterial color="#68747a" metalness={0.65} /></mesh>
    <mesh position={[0, 4.4, 0]}><boxGeometry args={[0.38, 0.95, 0.3]} /><meshStandardMaterial color="#151b1e" /></mesh>
    <mesh ref={red} position={[0, 4.63, 0.17]}><sphereGeometry args={[0.1, 8, 8]} /><meshStandardMaterial color="#ff463e" emissive="#ff302a" emissiveIntensity={2} /></mesh>
    <mesh ref={green} position={[0, 4.18, 0.17]}><sphereGeometry args={[0.1, 8, 8]} /><meshStandardMaterial color="#4cffb4" emissive="#36eaa0" emissiveIntensity={0.04} /></mesh>
  </group>;
}

function StreetDetails({ daylight, treeColor }) {
  const bulbs = useRef([]);
  const lights = useRef([]);
  const lampPositions = useMemo(() => {
    const list = [];
    for (let n = -4; n <= 4; n++) for (let z = -4; z <= 4; z++) {
      if (n % 2 === 0 && z % 2 === 0) list.push([n * 28 + 6.8, 0, z * 28 + 6.8]);
    }
    return list;
  }, []);
  useFrame(() => {
    const nightLevel = 1 - daylight.current;
    bulbs.current.forEach((bulb) => {
      if (!bulb) return;
      bulb.material.color.setRGB(0.54 + nightLevel * 0.46, 0.59 + nightLevel * 0.21, 0.61 + nightLevel * 0.04);
      bulb.material.emissiveIntensity = nightLevel * 1.6;
    });
    lights.current.forEach((light) => { if (light) light.intensity = nightLevel * 5; });
  });
  return (
    <group>
      {lampPositions.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 3, 0]}><cylinderGeometry args={[0.07, 0.12, 6, 6]} /><meshStandardMaterial color="#68747a" metalness={0.7} /></mesh>
          <mesh ref={(node) => { bulbs.current[i] = node; }} position={[0.42, 5.9, 0]} rotation={[0, 0, Math.PI / 2]}><boxGeometry args={[0.16, 0.1, 0.75]} /><meshStandardMaterial color="#89969b" emissive="#ffa64d" emissiveIntensity={0} /></mesh>
          {i < 8 && <pointLight ref={(node) => { lights.current[i] = node; }} position={[0.45, 5.7, 0]} color="#ffb562" intensity={0} distance={9} />}
        </group>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <group key={`tree-${i}`} position={[(i % 4 - 1.5) * 24 + 7, 0, (Math.floor(i / 4) - 1) * 24 + 9]}>
          <mesh position={[0, 1, 0]}><cylinderGeometry args={[0.14, 0.2, 2, 7]} /><meshStandardMaterial color="#554b3d" /></mesh>
          <mesh position={[0, 2.4, 0]}><icosahedronGeometry args={[1.1, 1]} /><meshStandardMaterial color={treeColor} roughness={1} /></mesh>
        </group>
      ))}
    </group>
  );
}

function WeatherEffects({ weather, playerPosition }) {
  const overcast = weather === 'Cloudy' || weather === 'Snow' || weather === 'Thunderstorm';
  return <>
    {overcast && <WeatherClouds playerPosition={playerPosition} weather={weather} />}
    {(weather === 'Rain' || weather === 'Thunderstorm') && <WeatherParticles playerPosition={playerPosition} intensity={weather === 'Thunderstorm' ? 2 : 1} />}
    {weather === 'Snow' && <WeatherParticles playerPosition={playerPosition} kind="snow" />}
  </>;
}

function WeatherClouds({ playerPosition, weather }) {
  const clouds = useRef();
  const positions = useMemo(() => Array.from({ length: 10 }, (_, index) => [
    (index % 5 - 2) * 32,
    21 + (index % 3) * 2.5,
    (Math.floor(index / 5) - 0.5) * 48,
  ]), []);
  useFrame((_, delta) => {
    if (!clouds.current) return;
    clouds.current.position.set(playerPosition.current[0], 0, playerPosition.current[2]);
    clouds.current.rotation.y += delta * 0.0015;
  });
  const color = weather === 'Thunderstorm' ? '#3d4757' : weather === 'Snow' ? '#cbd5da' : '#858e91';
  return <group ref={clouds}>
    {positions.map((position, index) => <group key={index} position={position}>
      {[-1, 0, 1].map((offset) => <mesh key={offset} position={[offset * 1.7, Math.abs(offset) * 0.18, 0]} scale={[2.8 - Math.abs(offset) * 0.3, 0.48, 1.1]}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.72} depthWrite={false} />
      </mesh>)}
    </group>)}
  </group>;
}

function WeatherParticles({ playerPosition, kind = 'rain', intensity = 1 }) {
  const particles = useRef();
  const isSnow = kind === 'snow';
  const count = isSnow ? 1100 : 1500 * intensity;
  const positions = useMemo(() => {
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * 80;
      p[i * 3 + 1] = Math.random() * 35;
      p[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    return p;
  }, [count]);
  useFrame((state, delta) => {
    if (!particles.current) return;
    const player = playerPosition.current;
    particles.current.position.set(player[0], 0, player[2]);
    const p = particles.current.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      p[i + 1] -= delta * (isSnow ? 2 : 19 * intensity);
      p[i] += isSnow ? delta * Math.sin(state.clock.elapsedTime + i) * 0.28 : delta * 2 * intensity;
      if (p[i + 1] < 0) p[i + 1] = 32;
    }
    particles.current.geometry.attributes.position.needsUpdate = true;
  });
  return <points ref={particles}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <pointsMaterial color={isSnow ? '#f3f6f7' : '#a8d7eb'} size={isSnow ? 0.13 : intensity > 1 ? 0.09 : 0.075} transparent opacity={isSnow ? 0.82 : intensity > 1 ? 0.62 : 0.48} />
  </points>;
}

export function EngineSound({ enabled, speed, mode, weather }) {
  const audio = useRef(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const start = () => {
      if (!active || audio.current) return;
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextConstructor) return;
      const context = new AudioContextConstructor();
      const master = context.createGain();
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      const low = context.createOscillator();
      const high = context.createOscillator();
      const horn = context.createOscillator();
      const hornGain = context.createGain();
      const squeal = context.createOscillator();
      const squealGain = context.createGain();
      const reverse = context.createOscillator();
      const reverseGain = context.createGain();
      const boost = context.createOscillator();
      const boostGain = context.createGain();
      const windFilter = context.createBiquadFilter();
      const windGain = context.createGain();
      const rainFilter = context.createBiquadFilter();
      const rainGain = context.createGain();
      const rain = context.createBufferSource();
      const thunderFilter = context.createBiquadFilter();
      const thunderGain = context.createGain();
      const thunder = context.createBufferSource();
      const windBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const noise = windBuffer.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
      const wind = context.createBufferSource();
      wind.buffer = windBuffer;
      wind.loop = true;
      master.gain.value = 0.55;
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      gain.gain.value = 0.0001;
      low.type = 'sawtooth';
      high.type = 'triangle';
      horn.type = 'square';
      horn.frequency.value = 330;
      hornGain.gain.value = 0.0001;
      squeal.type = 'sawtooth';
      squeal.frequency.value = 760;
      squealGain.gain.value = 0.0001;
      reverse.type = 'square';
      reverse.frequency.value = 290;
      reverseGain.gain.value = 0.0001;
      boost.type = 'triangle';
      boost.frequency.value = 560;
      boostGain.gain.value = 0.0001;
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 700;
      windGain.gain.value = 0.0001;
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1500;
      rainFilter.Q.value = 0.55;
      rainGain.gain.value = 0.0001;
      rain.buffer = windBuffer;
      rain.loop = true;
      thunderFilter.type = 'lowpass';
      thunderFilter.frequency.value = 180;
      thunderGain.gain.value = 0.0001;
      thunder.buffer = windBuffer;
      thunder.loop = true;
      low.frequency.value = 48;
      high.frequency.value = 96;
      low.connect(filter);
      high.connect(filter);
      horn.connect(hornGain);
      hornGain.connect(master);
      squeal.connect(squealGain);
      squealGain.connect(master);
      reverse.connect(reverseGain);
      reverseGain.connect(master);
      boost.connect(boostGain);
      boostGain.connect(master);
      wind.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      rain.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      thunder.connect(thunderFilter);
      thunderFilter.connect(thunderGain);
      thunderGain.connect(master);
      filter.connect(gain);
      gain.connect(master);
      master.connect(context.destination);
      low.start();
      high.start();
      horn.start();
      squeal.start();
      reverse.start();
      boost.start();
      wind.start();
      rain.start();
      thunder.start();
      audio.current = { context, gain, low, high, horn, hornGain, squeal, squealGain, reverse, reverseGain, boost, boostGain, wind, windGain, rain, rainGain, rainFilter, thunder, thunderGain, thunderFilter, nextThunderAt: context.currentTime + 5 + Math.random() * 7 };
      context.resume().catch((error) => console.warn('Engine audio could not start:', error));
    };
    window.addEventListener('pointerdown', start, { once: true });
    return () => {
      active = false;
      window.removeEventListener('pointerdown', start);
      if (audio.current) {
        const { context, low, high, horn, squeal, reverse, boost, wind, rain, thunder } = audio.current;
        [low, high, horn, squeal, reverse, boost, wind, rain, thunder].forEach((source) => source.stop());
        context.close().catch((error) => console.warn('Engine audio could not close:', error));
        audio.current = null;
      }
    };
  }, [enabled]);
  useFrame(() => {
    if (!audio.current) return;
    const { context, gain, low, high, hornGain, squeal, squealGain, reverse, reverseGain, boost, boostGain, windGain, rainGain, rainFilter, thunderGain, thunderFilter } = audio.current;
    const now = context.currentTime;
    const engine = Math.min(1, speed / 150);
    low.frequency.setTargetAtTime(42 + engine * 105, now, 0.08);
    high.frequency.setTargetAtTime(84 + engine * 210, now, 0.08);
    gain.gain.setTargetAtTime(0.009 + engine * 0.025, now, 0.12);
    hornGain.gain.setTargetAtTime(input.horn ? 0.035 : 0.0001, now, 0.025);
    squeal.frequency.setTargetAtTime(620 + Math.min(speed, 120) * 2.8, now, 0.08);
    squealGain.gain.setTargetAtTime(input.handbrake && speed > 16 ? 0.018 : 0.0001, now, 0.08);
    reverse.frequency.setTargetAtTime(input.reverse ? 270 + Math.sin(now * 10) * 34 : 290, now, 0.08);
    reverseGain.gain.setTargetAtTime(input.reverse && speed > 1 ? 0.008 : 0.0001, now, 0.08);
    boost.frequency.setTargetAtTime(420 + engine * 420, now, 0.08);
    boostGain.gain.setTargetAtTime(input.nitro && input.forward ? 0.012 : 0.0001, now, 0.08);
    windGain.gain.setTargetAtTime(Math.min(0.012, speed / 12000) * (mode === 'highway' ? 1.35 : 1), now, 0.16);
    rainFilter.frequency.setTargetAtTime(weather === 'Thunderstorm' ? 1050 : 1500, now, 0.25);
    rainGain.gain.setTargetAtTime(weather === 'Thunderstorm' ? 0.075 : weather === 'Rain' ? 0.045 : 0.0001, now, 0.4);
    if (weather === 'Thunderstorm' && now >= audio.current.nextThunderAt) {
      thunderGain.gain.cancelScheduledValues(now);
      thunderGain.gain.setValueAtTime(0.0001, now);
      thunderGain.gain.linearRampToValueAtTime(0.075, now + 0.1);
      thunderGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
      audio.current.nextThunderAt = now + 9 + Math.random() * 14;
    } else if (weather !== 'Thunderstorm') {
      thunderGain.gain.setTargetAtTime(0.0001, now, 0.3);
    }
  });
  return null;
}

export function ParkingBay() {
  return (
    <group position={[2.2, 0, -12]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.13, 0]}><planeGeometry args={[4.2, 8]} /><meshBasicMaterial color="#46d9ad" transparent opacity={0.18} /></mesh>
      {[[-2.2, 0, 0], [2.2, 0, 0], [0, 0, -4.5], [0, 0, 4.5]].map((p, i) => <mesh key={i} position={p}><boxGeometry args={i < 2 ? [0.12, 0.06, 9] : [4.5, 0.06, 0.12]} /><meshBasicMaterial color="#53e1b5" /></mesh>)}
      <Html position={[0, 1, 0]} center distanceFactor={12}><div className="world-label">PARK HERE</div></Html>
    </group>
  );
}

export function Checkpoint({ position = -65, label = 'FINISH' }) {
  const ref = useRef();
  useFrame((state) => { if (ref.current) ref.current.material.opacity = 0.28 + Math.sin(state.clock.elapsedTime * 2.5) * 0.12; });
  return <group position={[0, 0, position]}><mesh ref={ref} position={[0, 2.2, 0]}><torusGeometry args={[4, 0.16, 8, 36]} /><meshBasicMaterial color="#50dfb3" transparent opacity={0.35} /></mesh><Html position={[0, 4.5, 0]} center><div className="world-label">{label}</div></Html></group>;
}

function App() {
  const [save, setSave] = useSave();
  const [screen, setScreen] = useState('menu');
  const [mode, setMode] = useState('free');
  const [cameraMode, setCameraMode] = useState(0);
  const [telemetry, setTelemetry] = useState({ speed: 0, rpm: 900, gear: 'N', x: 0, z: 0, steering: 0, nitro: 100, boosting: false, drifting: false, driftAngle: 0, driftCombo: 1 });
  const [timeLeft, setTimeLeft] = useState(90);
  const [score, setScore] = useState(0);
  const [warning, setWarning] = useState('');
  const [toast, setToast] = useState('');
  const [garageIndex, setGarageIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [runId, setRunId] = useState(0);
  const [careerStage, setCareerStage] = useState(0);
  const [coinTokens, setCoinTokens] = useState(0);
  const [loading, setLoading] = useState(false);
  const selectedCar = CARS.find((car) => car.id === save.selected) || CARS[0];
  const menuCar = CARS[garageIndex] || selectedCar;
  const [quality, setQuality] = useState(save.settings.quality);
  const progressBuffer = useRef({ frames: 0, distance: 0, drift: 0, bestSpeed: 0 });
  const coinRunCount = useRef(0);

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(notify.timeout);
    notify.timeout = window.setTimeout(() => setToast(''), 2300);
  }, []);
  const startGame = useCallback((nextMode) => {
    progressBuffer.current = { frames: 0, distance: 0, drift: 0, bestSpeed: 0 };
    coinRunCount.current = 0;
    setCoinTokens(0);
    setSave((current) => applyProgress(current, { sessions: 1 }));
    setMode(nextMode);
    setTimeLeft(nextMode === 'free' ? 0 : nextMode === 'parking' || nextMode === 'drift' ? 90 : nextMode === 'trial' ? 120 : nextMode === 'highway' ? 180 : 150);
    setScore(0);
    setCareerStage(0);
    setTelemetry({ speed: 0, rpm: 900, gear: 'N', x: 0, z: 0, steering: 0, nitro: 100, boosting: false, drifting: false, driftAngle: 0, driftCombo: 1 });
    setPaused(false);
    setRunResult(null);
    setLoading(true);
    setRunId((value) => value + 1);
    setScreen('game');
  }, [setSave]);
  const flushProgress = useCallback(() => {
    const pending = progressBuffer.current;
    if (!pending.frames) return;
    progressBuffer.current = { frames: 0, distance: 0, drift: 0, bestSpeed: 0 };
    setSave((current) => applyProgress(current, pending));
  }, [setSave]);
  const onGameReady = useCallback(() => setLoading(false), []);
  const navigate = useCallback((nextScreen) => {
    if (nextScreen === 'garage') setGarageIndex(CARS.findIndex((car) => car.id === save.selected));
    setScreen(nextScreen);
  }, [save.selected]);
  const setPaint = (color) => setSave((current) => ({ ...current, paint: { ...current.paint, [menuCar.id]: color } }));
  const setWheels = (wheelStyle) => setSave((current) => ({ ...current, wheels: { ...current.wheels, [menuCar.id]: wheelStyle } }));
  const saveSetting = useCallback((key, value) => {
    setSave((current) => ({ ...current, settings: { ...current.settings, [key]: value } }));
  }, [setSave]);

  useEffect(() => {
    if (screen !== 'game' || paused || mode === 'free' || timeLeft <= 0) return undefined;
    const timer = window.setInterval(() => setTimeLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [screen, paused, mode, timeLeft]);
  useEffect(() => {
    if (timeLeft === 0 && screen === 'game' && mode !== 'free') {
      setPaused(true);
      setRunResult({ type: 'timeout' });
      notify('Time is up — take another run!');
    }
  }, [timeLeft, screen, mode, notify]);
  useEffect(() => {
    const onKey = (event) => {
      if (event.key.toLowerCase() === 'c' && screen === 'game') setCameraMode((value) => (value + 1) % CAMERAS.length);
      if (event.key === 'Escape' && screen === 'game' && !runResult) setPaused((value) => (timeLeft === 0 && mode !== 'free' ? true : !value));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, timeLeft, mode, runResult]);

  const handleCollision = useCallback((kind) => {
    setScore((value) => Math.max(0, value - 100));
    setSave((current) => applyProgress(current, { collisions: 1 }));
    if (kind === 'traffic' || kind === 'signal') {
      setPaused(true);
      setRunResult({ type: 'crash', cause: kind });
      return;
    }
    setWarning('COLLISION  −100');
    window.setTimeout(() => setWarning(''), 1700);
  }, [setSave]);
  const handleRuleViolation = useCallback((kind) => {
    setScore((value) => Math.max(0, value - 50));
    setWarning(kind === 'red-light' ? 'RED LIGHT VIOLATION  −50' : 'SPEED LIMIT EXCEEDED  −50');
    window.setTimeout(() => setWarning(''), 1700);
  }, []);
  const handleFinish = useCallback((stage) => {
    if (mode === 'career' && stage < 2) {
      setCareerStage((value) => value + 1);
      setScore((value) => value + 250);
      flushProgress();
      setSave((current) => applyProgress(current, { rewardCoins: 100, rewardXp: 75 }));
      notify(`Career checkpoint ${stage + 1} cleared! +100 credits · +75 XP`);
      return;
    }
    flushProgress();
    setScore((value) => value + 500);
    setSave((current) => {
      const wasComplete = current.completed.includes(mode);
      return {
        ...applyProgress(current, { missions: 1, rewardCoins: 350, rewardXp: 250 }),
        completed: wasComplete ? current.completed : [...current.completed, mode],
        best: Math.max(current.best, score + 500),
      };
    });
    setPaused(true);
    setRunResult({ type: 'complete', mode });
    notify('Checkpoint reached! +350 credits · +250 XP');
  }, [careerStage, mode, score, setSave, flushProgress, notify]);
  const handleTokenCollected = useCallback(() => {
    if (coinRunCount.current >= 8) return;
    coinRunCount.current += 1;
    const collected = coinRunCount.current;
    setCoinTokens(collected);
    setScore((value) => value + 250);
    setSave((current) => applyProgress(current, { tokens: 1, rewardCoins: 25, rewardXp: 10 }));
    notify('Street token collected! +25 credits · +10 XP');
    if (collected === 8) handleFinish(0);
  }, [handleFinish, notify, setSave]);

  const buyCar = (car) => {
    if (save.unlocked.includes(car.id)) {
      setSave((current) => ({ ...current, selected: car.id }));
      notify(`${car.name} selected`);
      return;
    }
    if (save.coins < car.price) { notify('Not enough credits yet — complete a mission to earn more.'); return; }
    setSave((current) => applyProgress({
      ...current,
      coins: current.coins - car.price,
      unlocked: [...current.unlocked, car.id],
      selected: car.id,
    }));
    notify(`${car.name} added to your garage`);
  };
  const upgrade = (type) => {
    const current = save.upgrades[menuCar.id] || {};
    const level = current[type] || 0;
    const cost = (level + 1) * 400;
    if (level >= 3) { notify('This upgrade is already at maximum level.'); return; }
    if (save.coins < cost) { notify('Earn more credits to install this upgrade.'); return; }
    setSave((value) => ({ ...value, coins: value.coins - cost, upgrades: { ...value.upgrades, [menuCar.id]: { ...current, [type]: level + 1 } } }));
    notify(`${type} upgrade installed`);
  };

  return (
    <main className="app-shell">
      <Canvas className="scene-canvas" shadows dpr={quality === 'High' ? [1, 1.6] : [0.7, 1]} camera={{ position: [0, 4, 12], fov: 58 }} gl={{ antialias: quality !== 'Low', powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}>
        <Suspense fallback={null}>
          {screen === 'game' ? (
            <Suspense fallback={<Html center><div className="physics-loading">PREPARING THE CITY ENGINE<span /></div></Html>}>
                <PhysicsGame key={runId} car={selectedCar} save={save} mode={mode} transmission={save.settings.transmission} speed={telemetry.speed} steering={telemetry.steering} careerStage={careerStage} paused={paused} cameraMode={cameraMode} onReady={onGameReady} onTokenCollected={handleTokenCollected} onTelemetry={(data) => {
                  setTelemetry(data);
                  const scoreEarned = (mode === 'free' ? Math.round(data.distance * 2) : 0) + Math.round(data.driftPoints || 0);
                  if (scoreEarned > 0) setScore((value) => value + scoreEarned);
                  const pending = progressBuffer.current;
                  pending.frames += 1;
                  pending.distance += data.distance || 0;
                  pending.drift += data.driftPoints || 0;
                  pending.bestSpeed = Math.max(pending.bestSpeed, data.speed || 0);
                  if (pending.frames >= 8) flushProgress();
                }} onCollision={handleCollision} onRuleViolation={handleRuleViolation} onFinish={handleFinish} />
            </Suspense>
          ) : (
            <>
              <color attach="background" args={['#101923']} />
              <fog attach="fog" args={['#101923', 28, 95]} />
              <ambientLight intensity={0.65} />
              <directionalLight position={[8, 12, 6]} intensity={2.1} color="#fbe8cd" />
              <PreviewCity />
              <PreviewCar car={screen === 'garage' ? { ...menuCar, color: save.paint[menuCar.id] || menuCar.color, wheelStyle: save.wheels[menuCar.id] || 'Alloy' } : selectedCar} />
            </>
          )}
        </Suspense>
      </Canvas>

      <AnimatePresence mode="wait">
        {screen === 'menu' && <MenuScreen key="menu" save={save} onStart={startGame} onScreen={navigate} />}
        {screen === 'garage' && <GarageScreen key="garage" save={save} car={{ ...menuCar, color: save.paint[menuCar.id] || menuCar.color }} index={garageIndex} setIndex={setGarageIndex} onPaint={setPaint} onWheels={setWheels} onBuy={buyCar} onUpgrade={upgrade} onBack={() => navigate('menu')} />}
        {screen === 'settings' && <SettingsScreen key="settings" save={save} quality={quality} setQuality={setQuality} onSetting={saveSetting} onBack={() => setScreen('menu')} />}
        {screen === 'profile' && <InfoScreen key="profile" type="profile" save={save} onBack={() => navigate('menu')} />}
        {screen === 'leaderboard' && <InfoScreen key="leaderboard" type="leaderboard" save={save} onBack={() => navigate('menu')} />}
        {screen === 'game' && <GameUI key="game" save={save} car={selectedCar} mode={mode} careerStage={careerStage} coinTokens={coinTokens} telemetry={telemetry} timeLeft={timeLeft} score={score} warning={warning} paused={paused} runResult={runResult} setPaused={setPaused} cameraMode={cameraMode} setCameraMode={setCameraMode} onExit={() => { flushProgress(); setLoading(false); navigate('menu'); }} onStart={startGame} />}
      </AnimatePresence>
      {screen === 'game' && loading && <LoadingScreen />}
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>{toast}</motion.div>}</AnimatePresence>
    </main>
  );
}

function LoadingScreen() {
  return <motion.div className="loading-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <div className="loading-panel">
      <div className="loading-brand">D<span>·</span>L <small>DRIVE LEGENDS 3D</small></div>
      <div className="loading-orbit"><i /><i /><i /></div>
      <div className="eyebrow"><span className="live-dot" /> ENGINE STARTING</div>
      <h2>PREPARING YOUR DRIVE</h2>
      <p>Loading the road, traffic, and your selected ride.</p>
      <div className="loading-meter"><i /></div>
    </div>
  </motion.div>;
}

function MenuScreen({ save, onStart, onScreen }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div className="menu-screen overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <header className="topbar">
        <button className="brand-lockup" onClick={() => onScreen('menu')}><span className="brand-mark">D<span>·</span>L</span><span className="brand-name">DRIVE<span> LEGENDS</span><small>3D MOTOR CLUB</small></span></button>
        <nav className="desktop-nav"><button onClick={() => onScreen('garage')}>GARAGE</button><button onClick={() => onScreen('leaderboard')}>LEADERBOARD</button><button onClick={() => onScreen('settings')}>SETTINGS</button></nav>
        <button className="profile-chip" onClick={() => onScreen('profile')}><span className="avatar">R</span><span>Rookie driver<small>LEVEL {String(save.level).padStart(2, '0')}</small></span><ChevronDown size={15} /></button>
      </header>
      <section className="hero-copy">
        <motion.div initial={{ x: -22, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.15 }} className="eyebrow"><span className="live-dot" /> SEASON 01 <i /> CITY LIGHTS</motion.div>
        <motion.h1 initial={{ x: -25, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.23 }}>MASTER THE ROAD.<br /><em>OWN THE DRIVE.</em></motion.h1>
        <p>Every street has a story. Make yours legendary.</p>
        <div className="hero-actions"><button className="button-primary" onClick={() => onStart('free')}><Play size={16} fill="currentColor" /> START DRIVING <span>↗</span></button><button className="button-secondary" onClick={() => onScreen('garage')}><Wrench size={15} /> VISIT GARAGE</button></div>
        <div className="hero-meta"><span><span className="meta-number">08</span> ORIGINAL RIDES</span><i /><span><span className="meta-number">08</span> WAYS TO DRIVE</span><i /><span><span className="meta-number">{save.completed.length}</span> MISSIONS CLEARED</span></div>
      </section>
      <div className="hero-car-label"><div className="label-line" /><small>YOUR CURRENT RIDE</small><strong>{(CARS.find((c) => c.id === save.selected) || CARS[0]).name}</strong><span>01 / 08 <ArrowUp size={12} /></span></div>
      <section className="mode-dock">
        <div className="dock-heading"><span>CHOOSE YOUR DRIVE</span><small>01 — 08</small></div>
        <div className="mode-cards">{MODES.map((item, i) => { const Icon = item.icon; return <motion.button key={item.id} className="mode-card" onClick={() => onStart(item.id)} initial={reduceMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} whileHover={reduceMotion ? undefined : { y: -5, scale: 1.025, transition: { duration: 0.16 } }} whileTap={reduceMotion ? undefined : { scale: 0.98 }} transition={reduceMotion ? { duration: 0 } : { duration: 0.38, delay: 0.18 + i * 0.07, ease: 'easeOut' }}><div className="mode-card-top"><Icon size={16} /><small>{item.tag}</small></div><strong>{item.title}</strong><span>{item.subtitle}</span><div className="mode-card-bottom"><span>0{i + 1}</span><ChevronRight size={14} /></div></motion.button>; })}</div>
      </section>
      <div className="menu-footer"><span>© DRIVE LEGENDS MOTOR CLUB</span><span className="footer-mid"><span className="status-dot" /> CITY SERVICES ONLINE</span><span>BUILD 1.0.4 <b>·</b> <button onClick={() => onScreen('settings')}>SUPPORT</button></span></div>
    </motion.div>
  );
}

function GarageScreen({ save, car, index, setIndex, onPaint, onWheels, onBuy, onUpgrade, onBack }) {
  const unlocked = save.unlocked.includes(car.id);
  const upgradeLevels = save.upgrades[car.id] || {};
  const move = (delta) => setIndex((value) => (value + delta + CARS.length) % CARS.length);
  return (
    <motion.div className="overlay garage-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <header className="topbar subpage-top"><button className="back-button" onClick={onBack}><ArrowLeft size={17} /> BACK TO CLUB</button><div className="page-title"><span>YOUR COLLECTION</span><small>GARAGE & CUSTOMISATION</small></div><div className="credits"><Coins size={16} /><strong>{save.coins.toLocaleString()}</strong><small>CR</small></div></header>
      <div className="garage-layout">
        <div className="garage-side"><div className="eyebrow">01 / 08 <i /> VEHICLE SELECT</div><h1>{car.name.split(' ')[0]}<br /><em>{car.name.split(' ').slice(1).join(' ')}</em></h1><span className="type-pill">{car.type}</span><p className="garage-description">Designed for the city. Tuned for the road. Find the drive that feels like yours.</p><div className="specs">{[['TOP SPEED', car.top, 'km/h'], ['ACCELERATION', car.accel.toFixed(1), 'G'], ['BRAKING', car.brake.toFixed(1), 'G'], ['HANDLING', car.handling.toFixed(1), '/10'], ['WEIGHT', car.weight.toLocaleString(), 'kg']].map(([label, value, unit]) => <div key={label} className="spec-row"><span>{label}</span><div className="spec-bar"><i style={{ width: `${Math.min(96, Number(value) / (label === 'TOP SPEED' ? 2.5 : label === 'WEIGHT' ? 22 : 0.1))}%` }} /></div><strong>{value}<small> {unit}</small></strong></div>)}</div>
          <div className="garage-controls"><button className="circle-arrow" onClick={() => move(-1)}><ChevronLeft /></button><div className="car-pagination">{CARS.map((_, i) => <button key={i} className={index === i ? 'selected' : ''} onClick={() => setIndex(i)} aria-label={`Select vehicle ${i + 1}`} />)}</div><button className="circle-arrow" onClick={() => move(1)}><ChevronRight /></button></div>
          <button className={`button-primary garage-purchase ${unlocked ? 'selected-car' : ''}`} onClick={() => onBuy(car)}>{unlocked ? <><Check size={16} /> {save.selected === car.id ? 'CURRENTLY SELECTED' : 'SELECT VEHICLE'}</> : <><ShoppingBag size={16} /> UNLOCK FOR {car.price.toLocaleString()} CR</>}</button>
        </div>
        <div className="garage-right"><div className="customization-row"><div className="color-custom"><span>PAINT FINISH</span><div className="swatches">{COLORS.map((color) => <button key={color} style={{ backgroundColor: color }} className={car.color === color ? 'active' : ''} onClick={() => onPaint(color)} aria-label={`Paint ${color}`} />)}</div></div><div className="wheel-options"><span>WHEELS</span>{['Alloy', 'Aero', 'Blackout', 'Copper'].map((wheel) => <button key={wheel} className={(save.wheels[car.id] || 'Alloy') === wheel ? 'active' : ''} onClick={() => onWheels(wheel)}>{wheel}</button>)}</div></div>
          <div className="upgrade-panel"><div className="panel-title"><span>PERFORMANCE TUNING</span><small>3 TIERS EACH</small></div>{[['engine', 'Engine', Zap, 'Sharper acceleration'], ['brakes', 'Brakes', Gauge, 'Shorter stopping distance'], ['handling', 'Handling', Wind, 'Improved cornering grip']].map(([key, label, Icon, desc]) => <div key={key} className="upgrade-row"><Icon size={16} /><div className="upgrade-copy"><strong>{label}</strong><small>{desc}</small></div><div className="upgrade-dots">{[0, 1, 2].map((n) => <i className={n < (upgradeLevels[key] || 0) ? 'filled' : ''} key={n} />)}</div><button disabled={!unlocked || (upgradeLevels[key] || 0) >= 3} onClick={() => onUpgrade(key)}>{(upgradeLevels[key] || 0) >= 3 ? 'MAX' : `${((upgradeLevels[key] || 0) + 1) * 400} CR`} <ChevronRight size={13} /></button></div>)}</div>
          <div className="garage-hint"><CircleHelp size={15} /><span>Choose a vehicle and colour, then tune it to your driving style. Upgrades are saved to your garage.</span></div>
        </div>
      </div>
      <div className="garage-rotate"><RotateCcw size={12} /> DRAG TO ROTATE · SCROLL TO INSPECT</div>
    </motion.div>
  );
}

function SettingsScreen({ save, quality, setQuality, onSetting, onBack }) {
  const options = (label, key, values) => <div className="setting-row"><div><strong>{label}</strong><small>{key === 'quality' ? 'Higher detail, shadows, and rendering quality' : key === 'weather' ? 'Atmosphere, precipitation, and road grip' : key === 'transmission' ? 'Choose automatic shifts or take control' : key === 'city' ? 'Explore a different skyline and street palette' : 'Set a fixed time or enable the cycling sky'}</small></div><div className="option-group">{values.map((value) => <button key={value} className={(key === 'quality' ? quality : save.settings[key]) === value ? 'active' : ''} onClick={() => { if (key === 'quality') setQuality(value); onSetting(key, value); }}>{key === 'city' ? CITIES.find((city) => city.id === value)?.name : value}</button>)}</div></div>;
  return <motion.div className="overlay settings-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><header className="topbar subpage-top"><button className="back-button" onClick={onBack}><ArrowLeft size={17} /> BACK TO CLUB</button><div className="page-title"><span>SETTINGS</span><small>MAKE IT YOURS</small></div><span className="settings-badge"><SettingsIcon size={17} /> DRIVER PREFERENCES</span></header><section className="settings-panel"><h2>DRIVING EXPERIENCE</h2>{options('Graphics quality', 'quality', ['Low', 'Medium', 'High'])}{options('City', 'city', CITIES.map((city) => city.id))}{options('City lighting', 'time', ['Day', 'Night', 'Dynamic'])}{options('Weather', 'weather', WEATHER_OPTIONS)}{options('Transmission', 'transmission', ['Automatic', 'Manual'])}<div className="setting-row"><div><strong>Sound effects</strong><small>Engine, road, weather, horn, and boost audio</small></div><button className={`toggle ${save.settings.sound ? 'on' : ''}`} onClick={() => onSetting('sound', !save.settings.sound)}><i /></button></div><div className="setting-row"><div><strong>Steering wheel input</strong><small>Show an on-screen steering control in-game</small></div><button className={`toggle ${save.settings.wheel ? 'on' : ''}`} onClick={() => onSetting('wheel', !save.settings.wheel)}><i /></button></div></section><div className="settings-note"><Headphones size={15} /> Settings and progress are stored locally on this device.</div></motion.div>;
}

function InfoScreen({ type, save, onBack }) {
  const profile = type === 'profile';
  const stats = save.stats || DEFAULT_STATS;
  const daily = save.daily || { progress: {} };
  const distance = stats.distanceMeters >= 1000 ? `${(stats.distanceMeters / 1000).toFixed(1)} km` : `${Math.floor(stats.distanceMeters)} m`;
  return <motion.div className="overlay settings-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <header className="topbar subpage-top"><button className="back-button" onClick={onBack}><ArrowLeft size={17} /> BACK TO CLUB</button><div className="page-title"><span>{profile ? 'DRIVER PROFILE' : 'LEADERBOARD'}</span><small>{profile ? 'YOUR JOURNEY SO FAR' : 'LOCAL CLUB STANDINGS'}</small></div><div className="credits"><Coins size={16} /><strong>{save.coins.toLocaleString()}</strong><small>CR</small></div></header>
    {profile ? <section className="profile-panel">
      <div className="profile-avatar">R</div><div><div className="eyebrow">DRIVER · ROOKIE CLASS</div><h2>ROAD ROOKIE</h2><p>Every street adds to your record. Complete challenges to earn credits and XP.</p></div>
      <div className="level-card"><span>LEVEL</span><strong>{String(save.level).padStart(2, '0')}</strong><div><i style={{ width: `${(save.xp % 1000) / 10}%` }} /></div><small>{save.xp % 1000} / 1000 XP</small></div>
      <div className="profile-stats">
        <div><strong>{save.completed.length}</strong><span>MISSIONS CLEARED</span></div>
        <div><strong>{Math.floor(stats.bestSpeed)}</strong><span>BEST SPEED · KM/H</span></div>
        <div><strong>{distance}</strong><span>TOTAL DISTANCE</span></div>
        <div><strong>{stats.driftPoints.toLocaleString()}</strong><span>DRIFT POINTS</span></div>
        <div><strong>{stats.collisions}</strong><span>COLLISIONS</span></div>
        <div><strong>{stats.creditsEarned.toLocaleString()}</strong><span>CREDITS EARNED</span></div>
        <div><strong>{(stats.coinTokensCollected || 0).toLocaleString()}</strong><span>STREET TOKENS</span></div>
      </div>
      <div className="profile-challenges">
        <section className="profile-subpanel"><div className="panel-title"><span>DAILY CHALLENGES</span><small>LOCAL RESET · {daily.date || 'TODAY'}</small></div>
          {DAILY_CHALLENGES.map((challenge) => {
            const progress = Math.min(challenge.target, daily.progress[challenge.id] || 0);
            return <div className="challenge-card" key={challenge.id}>
              <div><strong>{challenge.title}</strong><small>{challenge.description}</small></div>
              <span>{Math.floor(progress).toLocaleString()} / {challenge.target.toLocaleString()}</span>
              <div className="challenge-meter"><i style={{ width: `${progress / challenge.target * 100}%` }} /></div>
              <small>{daily.claimed?.includes(challenge.id) ? 'REWARD CLAIMED' : `REWARD · ${challenge.rewardCoins} CR · ${challenge.rewardXp} XP`}</small>
            </div>;
          })}
        </section>
        <section className="profile-subpanel"><div className="panel-title"><span>ACHIEVEMENTS</span><small>{save.achievements?.length || 0} / {ACHIEVEMENTS.length} UNLOCKED</small></div>
          <div className="achievement-list">{ACHIEVEMENTS.map((achievement) => {
            const unlocked = save.achievements?.includes(achievement.id);
            return <div className={`achievement-card ${unlocked ? 'unlocked' : ''}`} key={achievement.id}><span>{unlocked ? <Check size={13} /> : <Award size={13} />}</span><div><strong>{achievement.title}</strong><small>{achievement.description}</small></div></div>;
          })}</div>
        </section>
      </div>
    </section> : <section className="leaderboard-panel"><div className="leaderboard-head"><span>RANK</span><span>DRIVER</span><span>CLASS</span><span>BEST SCORE</span></div>{[['01', 'NOVA', 'LEGEND', '12,840'], ['02', 'APEX', 'PRO', '9,650'], ['03', 'VANTA', 'PRO', '8,220'], ['—', 'ROAD ROOKIE (YOU)', 'ROOKIE', save.best.toLocaleString()]].map((r, i) => <div key={r[0]} className={`leaderboard-row ${i === 3 ? 'you' : ''}`}><strong>{r[0]}</strong><span>{r[1]}</span><span>{r[2]}</span><b>{r[3]}</b></div>)}<p className="local-note">Online leaderboards arrive with a future club update. Your best local score is shown above.</p></section>}
  </motion.div>;
}

const CAMERAS = ['CHASE', 'COCKPIT', 'HOOD', 'TOP DOWN', 'CINEMATIC', 'REVERSE'];
function GameUI({ save, car, mode, careerStage, coinTokens, telemetry, timeLeft, score, warning, paused, runResult, setPaused, cameraMode, setCameraMode, onExit, onStart }) {
  const modeName = MODES.find((item) => item.id === mode)?.title || 'Free drive';
  const timer = `${String(Math.floor(timeLeft / 60)).padStart(2, '0')}:${String(timeLeft % 60).padStart(2, '0')}`;
  const collisionTarget = runResult?.cause === 'signal' ? 'a traffic signal' : 'another vehicle';
  const press = (key, value) => (event) => {
    event.preventDefault();
    if (value && event.pointerId !== undefined && event.currentTarget?.setPointerCapture) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // The browser can discard the pointer before capture is established.
      }
    } else if (!value && event.pointerId !== undefined && event.currentTarget?.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture may already have been released by the browser.
      }
    }
    input[key] = value;
  };
  const bindHold = (key) => ({
    onPointerDown: press(key, true),
    onPointerUp: press(key, false),
    onPointerCancel: press(key, false),
    onLostPointerCapture: () => { input[key] = false; },
    onKeyDown: (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) input[key] = true;
    },
    onKeyUp: (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      input[key] = false;
    },
    onBlur: () => { input[key] = false; },
  });
  const tapInput = (key) => {
    input[key] = true;
    window.setTimeout(() => { input[key] = false; }, 90);
  };
  const steerWheel = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const steer = -THREE.MathUtils.clamp((event.clientX - (bounds.left + bounds.width / 2)) / (bounds.width * 0.42), -1, 1);
    input.steer = steer;
    event.currentTarget.style.setProperty('--steer-angle', `${steer * 135}deg`);
  };
  const bindSteerWheel = {
    onPointerDown: (event) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      steerWheel(event);
    },
    onPointerMove: (event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) steerWheel(event); },
    onPointerUp: (event) => {
      input.steer = 0;
      event.currentTarget.style.setProperty('--steer-angle', '0deg');
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    },
    onPointerCancel: (event) => { input.steer = 0; event.currentTarget.style.setProperty('--steer-angle', '0deg'); },
    onLostPointerCapture: (event) => {
      input.steer = 0;
      event.currentTarget.style.setProperty('--steer-angle', '0deg');
    },
  };
  useEffect(() => {
    if (paused) Object.keys(input).forEach((key) => { input[key] = false; });
  }, [paused]);
  return <motion.div className="overlay game-ui" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <div className="game-top"><button className="game-exit" onClick={onExit}><ArrowLeft size={16} /> EXIT DRIVE</button><div className="game-mission"><span className="live-dot" /><div><small>NOW DRIVING · {modeName.toUpperCase()}</small><strong>{mode === 'parking' ? 'Find the marked bay' : mode === 'trial' ? 'Reach the finish checkpoint' : mode === 'traffic' ? 'Obey signals · 50 km/h limit' : mode === 'drift' ? 'Score 1,500 drift points' : mode === 'highway' ? 'Cover 2.5 km · hold 100 km/h for 15 seconds' : mode === 'career' ? `Career checkpoint ${careerStage + 1} of 3` : mode === 'coin-run' ? `Collect 8 street tokens · ${coinTokens} / 8` : 'Explore at your own pace'}</strong></div></div><button className="pause-button" onClick={() => setPaused(true)}><Pause size={15} /> PAUSE</button></div>
    <div className="game-left-hud"><div className="minimap"><div className="map-grid">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ left: `${i * 15}%` }} />)}{Array.from({ length: 7 }, (_, i) => <i key={`h${i}`} className="horizontal" style={{ top: `${i * 15}%` }} />)}<span className="map-player" style={{ left: `${50 + (telemetry.x % 18) * 1.3}%`, top: `${50 + (telemetry.z % 18) * 1.3}%` }} /><span className="map-target" /></div><span><Map size={12} /> {CITIES.find((city) => city.id === save.settings.city)?.district || CITIES[0].district}</span></div><div className="score-box"><small>DRIVE SCORE</small><strong>{String(score).padStart(5, '0')}</strong><span><Coins size={12} /> {save.coins.toLocaleString()} CR</span></div></div>
    <div className="game-right-hud"><label className="camera-switch"><span>CAMERA ANGLE</span><select aria-label="Select camera angle" value={cameraMode} onChange={(event) => setCameraMode(Number(event.target.value))}>{CAMERAS.map((camera, index) => <option key={camera} value={index}>{camera}</option>)}</select><ChevronDown size={14} /></label><div className="speed-card"><div className="speed-ring"><span className="speed-value">{telemetry.speed}</span><span className="speed-unit">KM/H</span><div className="speed-scale">{Array.from({ length: 11 }, (_, i) => <i key={i} className={i < telemetry.speed / 20 ? 'lit' : ''} />)}</div></div><div className="speed-extra"><span>RPM <b>{telemetry.rpm.toLocaleString()}</b></span><span>GEAR <b>{telemetry.gear ?? 'N'}</b></span><span>FUEL <b><BatteryCharging size={14} /> 86%</b></span></div></div><div className={`nitro-card ${telemetry.boosting ? 'boosting' : ''}`}><div className="nitro-label"><span><Zap size={12} /> NITRO</span><strong>{Math.round(telemetry.nitro ?? 100)}%</strong></div><div className="nitro-meter"><i style={{ width: `${telemetry.nitro ?? 100}%` }} /></div><small>{telemetry.boosting ? 'BOOST ACTIVE' : (telemetry.nitro ?? 100) < 100 ? 'RECHARGING' : 'READY · SHIFT + THROTTLE'}</small></div>{mode !== 'free' && <div className="timer-card"><small>{mode === 'parking' ? 'PARKING WINDOW' : mode === 'highway' ? 'HIGHWAY TIME LIMIT' : mode === 'coin-run' ? 'TOKEN RUN TIME' : 'TIME REMAINING'}</small><strong className={timeLeft < 20 ? 'urgent' : ''}>{timer}</strong><span>{mode === 'trial' ? 'FINISH · 0.8 KM' : mode === 'parking' ? 'PARK IN THE GREEN BAY' : mode === 'drift' ? 'DRIFT SCORE · GOAL 1,500' : mode === 'highway' ? `${Math.min(2.5, (telemetry.highwayDistance || 0) / 1000).toFixed(1)} / 2.5 KM · FAST ${Math.floor(telemetry.highwayFastTime || 0)} / 15 S` : mode === 'coin-run' ? `STREET TOKENS · ${coinTokens} / 8 · 25 CR EACH` : 'KEEP IT CLEAN'}</span></div>}</div>
    {telemetry.drifting && <motion.div className="drift-indicator" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}><span>CONTROLLED DRIFT</span><strong>{telemetry.driftAngle}°</strong><small>COMBO ×{telemetry.driftCombo}</small></motion.div>}
    <div className="game-bottom"><div className="control-hint"><span>WASD</span> DRIVE <i /> <span>SHIFT</span> NITRO {save.settings.transmission === 'Manual' && car.type !== 'ELECTRIC' && <> <i /> <span>Q / E</span> GEAR</>} <i /> <span>SPACE</span> HANDBRAKE <i /> <span>H</span> HORN <i /> <span>C</span> CAMERA <i /> <span>R</span> RESET</div><div className="desktop-controls"><div className="steer-pair"><button type="button" className={input.left ? 'active' : ''} aria-label="Steer left" aria-pressed={input.left} {...bindHold('left')}><ChevronLeft /></button><button type="button" className={input.right ? 'active' : ''} aria-label="Steer right" aria-pressed={input.right} {...bindHold('right')}><ChevronRight /></button></div>{save.settings.transmission === 'Manual' && car.type !== 'ELECTRIC' && <div className="gear-pair"><button className="pedal gear-pedal" aria-label="Shift down" {...bindHold('shiftDown')} onClick={() => tapInput('shiftDown')}>−<small>GEAR</small></button><button className="pedal gear-pedal" aria-label="Shift up" {...bindHold('shiftUp')} onClick={() => tapInput('shiftUp')}>+<small>GEAR</small></button></div>}<button className="pedal handbrake-pedal" {...bindHold('handbrake')}>HANDBRAKE</button><button className="pedal horn-pedal" {...bindHold('horn')}><Volume2 size={13} /> HORN</button><button className="pedal brake-pedal" {...bindHold('reverse')}>BRAKE<span>REVERSE</span></button><button className={`pedal nitro-pedal ${telemetry.boosting ? 'active' : ''}`} {...bindHold('nitro')}><Zap size={13} /> BOOST</button><button className="pedal accel-pedal" {...bindHold('forward')}>ACCELERATE<ArrowUp size={14} /></button></div></div>
    {save.settings.wheel && <div className="steering-wheel" {...bindSteerWheel}><div>◉</div><small>STEER</small></div>}
    {warning && <motion.div className="collision-warning" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}><Shield size={15} /> {warning}</motion.div>}
    <AnimatePresence>{paused && <motion.div className="pause-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.div className="pause-panel" initial={{ scale: 0.94, y: 12 }} animate={{ scale: 1, y: 0 }}><div className="eyebrow"><span className="live-dot" /> {runResult?.type === 'complete' || runResult?.type === 'timeout' ? 'RUN COMPLETE' : runResult?.type === 'crash' ? runResult.cause === 'signal' ? 'SIGNAL COLLISION' : 'VEHICLE COLLISION' : 'DRIVE PAUSED'}</div><h2>{runResult?.type === 'timeout' ? 'TIME’S UP' : runResult?.type === 'complete' ? mode === 'coin-run' ? 'TOKEN RUN CLEARED' : 'CHECKPOINT REACHED' : runResult?.type === 'crash' ? 'RUN OVER' : 'TAKE A BREATHER.'}</h2><p>{runResult?.type === 'timeout' ? 'The clock ran out. Give it another try or head back to the club.' : runResult?.type === 'complete' ? mode === 'coin-run' ? `You collected ${coinTokens} street tokens. Your credits and XP are waiting in your driver profile.` : 'You reached the objective. Your rewards have been added to your driver profile.' : runResult?.type === 'crash' ? `Your car hit ${collisionTarget}. This run is over. Try again or return to the club.` : 'Your drive is paused. The city will be right here when you’re ready.'}</p>{!runResult && <button className="button-primary" onClick={() => setPaused(false)}><Play size={15} fill="currentColor" /> RESUME DRIVE</button>}<button className="button-secondary" onClick={onExit}><ArrowLeft size={15} /> EXIT TO CLUB</button>{runResult && <button className="retry-button" onClick={() => onStart(mode)}><RotateCcw size={14} /> DRIVE AGAIN</button>}</motion.div></motion.div>}</AnimatePresence>
  </motion.div>;
}

export default App;
