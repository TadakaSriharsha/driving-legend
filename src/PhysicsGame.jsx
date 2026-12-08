import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Physics, RigidBody, CuboidCollider } from '@react-three/rapier';
import * as THREE from 'three';
import { CarModel, Checkpoint, EngineSound, ParkingBay, RoadWorld, TRAFFIC_SIGNAL_POSITIONS, createCityBuildings, input } from './App.jsx';

function TrafficCar({ start, color, index, positions, direction = 1, highway = false }) {
  const ref = useRef();
  const speed = highway ? 24 + (index % 4) * 2.2 : 5.8 + (index % 4) * 1.2;
  useFrame((state, delta) => {
    if (!ref.current) return;
    const position = ref.current.position;
    if (highway) {
      position.z += speed * delta * direction;
      if (direction > 0 && position.z > 100) position.z = -10000;
      if (direction < 0 && position.z < -10000) position.z = 100;
      ref.current.rotation.y = direction > 0 ? Math.PI : 0;
    } else {
      const nextSignal = (Math.floor(position.z / 84) + 1) * 84;
      const signalDistance = nextSignal - position.z;
      const lightIsRed = Math.sin(state.clock.elapsedTime * 0.32 + Math.floor(nextSignal / 84)) > 0.36;
      const targetSpeed = lightIsRed && signalDistance < 12 && signalDistance > 1.8 ? speed * 0.05 : speed;
      position.z += targetSpeed * delta * direction;
      if (position.z > 130) position.z = -130;
      ref.current.rotation.y = Math.PI;
    }
    positions.current[index] = [position.x, position.z];
  });
  return <group ref={ref} position={start}><CarModel color={color} scale={0.76} type={index % 2 ? 'SEDAN' : 'HATCHBACK'} /></group>;
}

function Traffic({ playerPosition, collision, paused, mode }) {
  const startPositions = [-118, -94, -70, -46, 42, 66, 90, 114, -130, -106, -82];
  const highway = mode === 'highway';
  const cars = useMemo(() => highway
    ? Array.from({ length: 20 }, (_, i) => {
      const direction = i % 2 === 0 ? 1 : -1;
      const lane = 1.8 + (Math.floor(i / 2) % 2) * 3.6;
      return {
        start: [direction > 0 ? -lane : lane, ROAD_SURFACE_Y + 0.06, -160 - Math.floor(i / 2) * 850],
        direction,
        highway: true,
        color: ['#7e99aa', '#d2b368', '#5b7f69', '#a67d79', '#bec4c8'][i % 5],
      };
    })
    : Array.from({ length: 11 }, (_, i) => ({
      start: [i % 2 ? 2.1 : -2.1, ROAD_SURFACE_Y + 0.06, startPositions[i]],
      color: ['#7e99aa', '#d2b368', '#5b7f69', '#a67d79', '#bec4c8'][i % 5],
    })), [highway]);
  const positions = useRef([]);
  const cooldown = useRef(0);
  useFrame((_, delta) => {
    if (paused) return;
    cooldown.current -= delta;
    if (cooldown.current > 0) return;
    if (positions.current.some((position) => position && Math.abs(position[0] - playerPosition.current[0]) < 1.6 && Math.abs(position[1] - playerPosition.current[2]) < 3.1)) {
      cooldown.current = 1.3;
      collision('traffic');
    }
  });
  return <>{cars.map((car, i) => <TrafficCar key={i} {...car} index={i} positions={positions} />)}</>;
}

const GEAR_SPEED_FACTORS = [0.2, 0.36, 0.53, 0.7, 0.86, 1];
const ROAD_SURFACE_Y = -0.2;
const CAR_BODY_Y = ROAD_SURFACE_Y + 0.16;

function CoinRun({ playerPosition, paused, onCollect }) {
  const coins = useRef([]);
  const collected = useRef([]);
  const positions = useMemo(() => {
    const lanes = [-2.4, 2.4, 0, -1.7, 1.7, 0];
    return Array.from({ length: 12 }, (_, index) => [lanes[index % lanes.length], ROAD_SURFACE_Y + 1.2, -18 - index * 14]);
  }, []);

  useFrame((state, delta) => {
    if (paused) return;
    const [playerX, , playerZ] = playerPosition.current;
    positions.forEach(([x, y, z], index) => {
      const coin = coins.current[index];
      if (!coin || collected.current[index]) return;
      coin.rotation.y += delta * 2.5;
      coin.position.y = y + Math.sin(state.clock.elapsedTime * 2 + index) * 0.12;
      if (Math.abs(playerX - x) < 1.7 && Math.abs(playerZ - z) < 2.4) {
        collected.current[index] = true;
        coin.visible = false;
        onCollect();
      }
    });
  });

  return <>{positions.map((position, index) => (
    <group key={index} ref={(node) => { coins.current[index] = node; }} position={position}>
      <mesh><torusGeometry args={[0.48, 0.12, 8, 20]} /><meshStandardMaterial color="#ffd45c" emissive="#c77718" emissiveIntensity={1.8} metalness={0.65} roughness={0.24} /></mesh>
      <mesh><sphereGeometry args={[0.17, 12, 8]} /><meshBasicMaterial color="#fff0a8" /></mesh>
    </group>
  ))}</>;
}

function DrivingCar({ car, paint, wheelStyle, upgrade, weather, transmission, speed, steering, cameraMode, mode, careerStage, paused, positionRef, onTelemetry, onCollision, onRuleViolation, onFinish }) {
  const body = useRef();
  const { camera } = useThree();
  const forward = useRef(new THREE.Vector3());
  const side = useRef(new THREE.Vector3());
  const lastPos = useRef(new THREE.Vector3());
  const telemetryClock = useRef(0);
  const finished = useRef(false);
  const previousZ = useRef(0);
  const speedingTime = useRef(0);
  const nitroCharge = useRef(100);
  const nitroFlame = useRef();
  const nitroLight = useRef();
  const gear = useRef(1);
  const previousShiftUp = useRef(false);
  const previousShiftDown = useRef(false);
  const driftDuration = useRef(0);
  const driftIdle = useRef(0);
  const driftCombo = useRef(1);
  const driftScoreBank = useRef(0);
  const driftRunScore = useRef(0);
  const steeringResponse = useRef(0);
  const previousForwardSpeed = useRef(0);
  const previousLateralSpeed = useRef(0);
  const suspension = useRef([0, 0, 0, 0]);
  const highwayDistance = useRef(0);
  const highwayFastTime = useRef(0);
  useEffect(() => { finished.current = false; }, [careerStage]);
  const stats = { top: car.top * 0.2778, accel: car.accel * 0.95 * (1 + (upgrade?.engine || 0) * 0.11), brake: car.brake * 2.1 + (upgrade?.brakes || 0) * 3.2, steering: 0.44 + car.handling * 0.038 + (upgrade?.handling || 0) * 0.09 };

  useFrame((state, delta) => {
    if (!body.current || paused) return;
    const rb = body.current;
    const vel = rb.linvel();
    const rotation = rb.rotation();
    const quat = new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w);
    forward.current.set(0, 0, -1).applyQuaternion(quat);
    side.current.set(1, 0, 0).applyQuaternion(quat);
    const forwardSpeed = vel.x * forward.current.x + vel.z * forward.current.z;
    const speed = Math.hypot(vel.x, vel.z);
    const lateral = vel.x * side.current.x + vel.z * side.current.z;
    if (mode === 'highway') {
      highwayDistance.current += Math.max(0, forwardSpeed) * delta;
      highwayFastTime.current = forwardSpeed >= 27.8 ? highwayFastTime.current + delta : 0;
    }
    const frameDelta = Math.max(delta, 1 / 120);
    const longitudinalAcceleration = (forwardSpeed - previousForwardSpeed.current) / frameDelta;
    const lateralAcceleration = (lateral - previousLateralSpeed.current) / frameDelta;
    previousForwardSpeed.current = forwardSpeed;
    previousLateralSpeed.current = lateral;
    const pitchTravel = THREE.MathUtils.clamp(longitudinalAcceleration * 0.005, -0.05, 0.05);
    suspension.current.forEach((travel, index) => {
      const sideSign = index % 2 === 0 ? -1 : 1;
      const axleTravel = index < 2 ? -pitchTravel : pitchTravel;
      const lateralTravel = -lateralAcceleration * sideSign * 0.0035;
      const targetTravel = THREE.MathUtils.clamp(axleTravel + lateralTravel, -0.06, 0.06);
      suspension.current[index] = THREE.MathUtils.damp(travel, targetTravel, 14, delta);
    });
    const manualTransmission = transmission === 'Manual' && car.type !== 'ELECTRIC';
    const shiftUp = input.shiftUp && !previousShiftUp.current;
    const shiftDown = input.shiftDown && !previousShiftDown.current;
    previousShiftUp.current = input.shiftUp;
    previousShiftDown.current = input.shiftDown;
    if (manualTransmission) {
      if (shiftUp) gear.current = Math.min(6, gear.current + 1);
      if (shiftDown) gear.current = Math.max(1, gear.current - 1);
    } else {
      while (gear.current < 6 && speed > stats.top * GEAR_SPEED_FACTORS[gear.current - 1]) gear.current += 1;
      while (gear.current > 1 && speed < stats.top * GEAR_SPEED_FACTORS[gear.current - 2] * 0.72) gear.current -= 1;
    }
    const boosting = input.nitro && input.forward && nitroCharge.current > 0 && speed > 1;
    nitroCharge.current = THREE.MathUtils.clamp(nitroCharge.current + (boosting ? -24 : 8) * delta, 0, 100);
    if (nitroFlame.current) {
      nitroFlame.current.visible = boosting;
      nitroFlame.current.scale.y = 0.8 + Math.sin(state.clock.elapsedTime * 28) * 0.18;
    }
    if (nitroLight.current) nitroLight.current.intensity = boosting ? 3.5 : 0;
    const acceleration = stats.accel;
    const gearTopSpeed = stats.top * GEAR_SPEED_FACTORS[gear.current - 1];
    const speedLimit = (manualTransmission ? gearTopSpeed : stats.top) + (boosting ? 9.5 : 0);
    if (input.forward && forwardSpeed < speedLimit) {
      const throttleLimit = THREE.MathUtils.clamp(1 - Math.max(0, forwardSpeed) / speedLimit, 0.08, 1);
      const boostMultiplier = boosting ? 1.65 : 1;
      rb.applyImpulse({ x: forward.current.x * acceleration * boostMultiplier * throttleLimit * delta * rb.mass(), y: 0, z: forward.current.z * acceleration * boostMultiplier * throttleLimit * delta * rb.mass() }, true);
    }
    if (input.reverse) {
      if (forwardSpeed > 0.2) {
        const brakingImpulse = Math.min(stats.brake * delta, forwardSpeed);
        rb.applyImpulse({ x: -forward.current.x * brakingImpulse * rb.mass(), y: 0, z: -forward.current.z * brakingImpulse * rb.mass() }, true);
      } else {
        const reverseSpeedLimit = stats.top * 0.2;
        if (forwardSpeed > -reverseSpeedLimit) rb.applyImpulse({ x: -forward.current.x * acceleration * 0.62 * delta * rb.mass(), y: 0, z: -forward.current.z * acceleration * 0.62 * delta * rb.mass() }, true);
      }
    }
    const turnInput = THREE.MathUtils.clamp(input.steer + Number(input.left) - Number(input.right), -1, 1);
    const turn = THREE.MathUtils.damp(steeringResponse.current, turnInput, 11, delta);
    steeringResponse.current = turn;
    if (turn && speed > 0.35) {
      const direction = forwardSpeed < -0.2 ? -1 : 1;
      const lowSpeedAssistance = THREE.MathUtils.lerp(1.35, 0.72, THREE.MathUtils.clamp(speed / 18, 0, 1));
      const speedSensitiveSteering = Math.min(speed / 5, 2.1) * lowSpeedAssistance / (1 + speed * 0.018);
      rb.applyTorqueImpulse({ x: 0, y: turn * stats.steering * direction * speedSensitiveSteering * delta, z: 0 }, true);
    }
    const driftAngle = Math.atan2(Math.abs(lateral), Math.max(Math.abs(forwardSpeed), 1)) * (180 / Math.PI);
    const drifting = speed > 8 && Math.abs(turn) > 0.15 && driftAngle >= 8 && driftAngle <= 48;
    if (drifting) {
      driftIdle.current = 0;
      driftDuration.current += delta;
      driftCombo.current = Math.min(5, 1 + Math.floor(driftDuration.current / 1.25));
      driftScoreBank.current += delta * (24 + driftAngle * 1.35) * driftCombo.current;
    } else {
      driftIdle.current += delta;
      if (driftIdle.current > 0.65) {
        driftDuration.current = 0;
        driftCombo.current = 1;
      }
    }
    const wetWeather = weather === 'Rain' || weather === 'Thunderstorm';
    const weatherGrip = weather === 'Snow' ? 3.5 : wetWeather ? 5.2 : 8.2;
    const grip = input.handbrake ? 1.15 : weatherGrip + (upgrade?.handling || 0) * 0.6;
    rb.applyImpulse({ x: -side.current.x * lateral * grip * delta * rb.mass(), y: 0, z: -side.current.z * lateral * grip * delta * rb.mass() }, true);
    const rollingResistance = input.forward ? 0.035 : 0.12;
    const aerodynamicDrag = speed * speed * (weather === 'Snow' ? 0.00145 : wetWeather ? 0.00135 : 0.0011);
    const drag = rollingResistance + aerodynamicDrag;
    if (speed > 0.01) rb.applyImpulse({ x: -vel.x / speed * drag * delta * rb.mass(), y: 0, z: -vel.z / speed * drag * delta * rb.mass() }, true);
    if (input.handbrake && speed > 0.1) rb.applyImpulse({ x: -forward.current.x * stats.brake * 0.6 * delta * rb.mass(), y: 0, z: -forward.current.z * stats.brake * 0.6 * delta * rb.mass() }, true);
    const pos = rb.translation();
    if (mode === 'traffic') {
      const previous = previousZ.current;
      const nextSignal = pos.z < previous ? Math.floor(previous / 84) * 84 : Math.ceil(previous / 84) * 84;
      const crossedSignal = (pos.z < previous && previous > nextSignal && pos.z <= nextSignal)
        || (pos.z > previous && previous < nextSignal && pos.z >= nextSignal);
      if (crossedSignal && Math.sin(state.clock.elapsedTime * 0.32 + Math.floor(nextSignal / 84)) > 0.36) onRuleViolation('red-light');
      speedingTime.current = speed > 13.9 ? speedingTime.current + delta : 0;
      if (speedingTime.current > 1.5) {
        speedingTime.current = 0;
        onRuleViolation('speeding');
      }
    }
    previousZ.current = pos.z;
    positionRef.current[0] = pos.x;
    positionRef.current[1] = pos.y;
    positionRef.current[2] = pos.z;
    const carPosition = new THREE.Vector3(pos.x, pos.y, pos.z);
    const target = new THREE.Vector3(pos.x, pos.y + 0.9, pos.z);
    let cameraOffset;
    if (cameraMode === 1) cameraOffset = new THREE.Vector3(0, 1.24, 0.23).applyQuaternion(quat);
    else if (cameraMode === 2) cameraOffset = new THREE.Vector3(0, 1.5, -0.8).applyQuaternion(quat);
    else if (cameraMode === 3) cameraOffset = new THREE.Vector3(0, 20, 0.1);
    else if (cameraMode === 4) cameraOffset = new THREE.Vector3(6, 3.8, 5.6).applyQuaternion(quat);
    else if (cameraMode === 5) cameraOffset = new THREE.Vector3(0, 2.1, -6).applyQuaternion(quat);
    else cameraOffset = new THREE.Vector3(0, 4.3, 8.4).applyQuaternion(quat);
    const desired = carPosition.clone().add(cameraOffset);
    const cameraDamping = cameraMode === 3 ? 2 : cameraMode === 4 ? 2.8 : THREE.MathUtils.lerp(5.8, 3.4, THREE.MathUtils.clamp(speed / 18, 0, 1));
    camera.position.lerp(desired, 1 - Math.exp(-delta * cameraDamping));
    camera.lookAt(target);
    const targetFov = cameraMode === 3 ? 68 : cameraMode === 4 ? 62 : cameraMode === 5 ? 66 : THREE.MathUtils.clamp(58 + speed * 0.09, 58, 69);
    camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 3.2, delta);
    camera.updateProjectionMatrix();
    telemetryClock.current += delta;
    if (telemetryClock.current > 0.12) {
      telemetryClock.current = 0;
      const gearRatio = THREE.MathUtils.clamp(speed / Math.max(gearTopSpeed, 1), 0, 1);
      const rpm = Math.min(8500, Math.round(900 + gearRatio * 6500 + (input.forward ? 250 : 0)));
      const earnedDriftPoints = Math.floor(driftScoreBank.current);
      driftScoreBank.current -= earnedDriftPoints;
      driftRunScore.current += earnedDriftPoints;
      onTelemetry({
        speed: Math.round(speed * 3.6),
        rpm,
        gear: forwardSpeed < -1 ? 'R' : speed < 0.8 ? 'N' : car.type === 'ELECTRIC' ? 'D' : gear.current,
        x: pos.x,
        z: pos.z,
        steering: turn,
        nitro: nitroCharge.current,
        boosting,
        drifting,
        driftAngle: Math.round(driftAngle),
        driftCombo: driftCombo.current,
        driftPoints: earnedDriftPoints,
        distance: lastPos.current.distanceTo(carPosition),
        highwayDistance: highwayDistance.current,
        highwayFastTime: highwayFastTime.current,
      });
      lastPos.current.copy(carPosition);
      const finish = mode === 'trial' ? new THREE.Vector3(0, 0, -65)
        : mode === 'career' ? new THREE.Vector3(0, 0, -36 - careerStage * 36)
          : mode === 'traffic' ? new THREE.Vector3(0, 0, -100)
            : null;
      const rotationError = Math.abs(rotation.y);
      const reachedParking = mode === 'parking' && Math.abs(pos.x - 2.2) < 1.45 && Math.abs(pos.z + 12) < 2.6 && speed < 0.65 && rotationError < 0.12;
      const reachedDriftGoal = mode === 'drift' && driftRunScore.current >= 1500;
      const reachedHighwayGoal = mode === 'highway' && highwayDistance.current >= 2500 && highwayFastTime.current >= 15;
      if (!finished.current && ((finish && carPosition.distanceTo(finish) < 5) || reachedParking || reachedDriftGoal || reachedHighwayGoal)) {
        finished.current = true;
        onFinish(careerStage);
      }
    }
  });

  useEffect(() => {
    const keyDown = (event) => {
      if (paused) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
      if (event.repeat && event.key.toLowerCase() === 'r') return;
      if (event.key.toLowerCase() === 'w' || event.key === 'ArrowUp') input.forward = true;
      if (event.key.toLowerCase() === 's' || event.key === 'ArrowDown') input.reverse = true;
      if (event.key.toLowerCase() === 'a' || event.key === 'ArrowLeft') input.left = true;
      if (event.key.toLowerCase() === 'd' || event.key === 'ArrowRight') input.right = true;
      if (event.key === ' ') input.handbrake = true;
      if (event.key === 'Shift') input.nitro = true;
      if (event.key.toLowerCase() === 'h') input.horn = true;
      if (event.key.toLowerCase() === 'r') {
        body.current?.setTranslation({ x: mode === 'highway' ? 1.8 : 0, y: CAR_BODY_Y, z: 0 }, true);
        body.current?.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.current?.setAngvel({ x: 0, y: 0, z: 0 }, true);
        body.current?.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        previousForwardSpeed.current = 0;
        previousLateralSpeed.current = 0;
        steeringResponse.current = 0;
        suspension.current.fill(0);
        previousZ.current = 0;
        lastPos.current.set(0, 0, 0);
        finished.current = false;
        nitroCharge.current = 100;
        gear.current = 1;
        driftDuration.current = 0;
        driftIdle.current = 0;
        driftCombo.current = 1;
        driftScoreBank.current = 0;
        driftRunScore.current = 0;
        highwayDistance.current = 0;
        highwayFastTime.current = 0;
      }
      if (event.key.toLowerCase() === 'e') input.shiftUp = true;
      if (event.key.toLowerCase() === 'q') input.shiftDown = true;
    };
    const keyUp = (event) => {
      if (event.key.toLowerCase() === 'w' || event.key === 'ArrowUp') input.forward = false;
      if (event.key.toLowerCase() === 's' || event.key === 'ArrowDown') input.reverse = false;
      if (event.key.toLowerCase() === 'a' || event.key === 'ArrowLeft') input.left = false;
      if (event.key.toLowerCase() === 'd' || event.key === 'ArrowRight') input.right = false;
      if (event.key === ' ') input.handbrake = false;
      if (event.key === 'Shift') input.nitro = false;
      if (event.key.toLowerCase() === 'h') input.horn = false;
      if (event.key.toLowerCase() === 'e') input.shiftUp = false;
      if (event.key.toLowerCase() === 'q') input.shiftDown = false;
    };
    const clearInput = () => {
      Object.keys(input).forEach((key) => { input[key] = false; });
    };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', clearInput);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', clearInput);
      clearInput();
    };
  }, [paused]);

  return <RigidBody ref={body} colliders={false} position={[mode === 'highway' ? 1.8 : 0, CAR_BODY_Y, 0]} mass={car.weight / 1000} linearDamping={0.12} angularDamping={2.2} enabledRotations={[false, true, false]} ccd onCollisionEnter={({ other }) => { if (other.rigidBodyObject?.userData?.kind === 'building') onCollision('obstacle'); }}>
    <CuboidCollider position={[0, 0.36, 0]} args={[0.95, 0.52, 1.8]} />
    <group position={[0, -0.1, 0]}>
      <CarModel color={paint || car.color} type={car.type} wheelStyle={wheelStyle} wheelSpeed={speed / 3.6} steering={steering} suspension={suspension.current} />
      <mesh ref={nitroFlame} position={[0, 0.12, 1.95]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <coneGeometry args={[0.17, 0.85, 8]} />
        <meshBasicMaterial color="#59dfff" transparent opacity={0.82} />
      </mesh>
      <pointLight ref={nitroLight} position={[0, 0.2, 2.15]} color="#43dfff" intensity={0} distance={5} />
    </group>
  </RigidBody>;
}

function CameraSetup({ cameraMode }) {
  const { camera } = useThree();
  useEffect(() => { camera.fov = cameraMode === 3 ? 68 : cameraMode === 4 ? 62 : cameraMode === 5 ? 66 : 60; camera.updateProjectionMatrix(); }, [camera, cameraMode]);
  return null;
}

function BuildingColliders({ buildings }) {
  return <>{buildings.map((building, index) => <RigidBody key={index} type="fixed" position={building.position} colliders={false} userData={{ kind: 'building' }}><CuboidCollider args={[building.scale[0] / 2, building.scale[1] / 2, building.scale[2] / 2]} /></RigidBody>)}</>;
}

function TrafficSignalColliders({ onCollision }) {
  return <>{TRAFFIC_SIGNAL_POSITIONS.map(({ x, z }) => (
    <RigidBody key={`${x}-${z}`} type="fixed" position={[x, 2.2, z]} colliders={false} onCollisionEnter={() => onCollision('signal')}>
      <CuboidCollider args={[0.14, 2.2, 0.14]} />
      <CuboidCollider position={[0, 2.2, 0]} args={[0.21, 0.48, 0.18]} />
    </RigidBody>
  ))}</>;
}

export default function PhysicsGame({ car, save, mode, transmission, speed, steering, careerStage, onTelemetry, onCollision, onRuleViolation, onFinish, onReady, onTokenCollected, cameraMode, paused }) {
  const playerPosition = useRef([0, 1, 0]);
  const upgrades = save.upgrades[car.id] || {};
  const buildings = useMemo(() => createCityBuildings(save.settings.city), [save.settings.city]);
  useEffect(() => { onReady?.(); }, [onReady]);
  return <>
    <CameraSetup cameraMode={cameraMode} />
    <RoadWorld weather={save.settings.weather} time={save.settings.time} buildings={buildings} mode={mode} playerPosition={playerPosition} cityId={save.settings.city} />
    <EngineSound enabled={save.settings.sound} speed={speed} mode={mode} weather={save.settings.weather} />
    <Physics gravity={[0, -9.81, 0]} timeStep="vary" paused={paused}>
      <RigidBody type="fixed" position={[0, ROAD_SURFACE_Y - 0.25, mode === 'highway' ? -9900 : 0]} userData={{ kind: 'ground' }}><CuboidCollider args={[mode === 'highway' ? 80 : 120, 0.25, mode === 'highway' ? 10100 : 120]} /></RigidBody>
      {mode !== 'highway' && <BuildingColliders buildings={buildings} />}
      {mode !== 'highway' && <TrafficSignalColliders onCollision={onCollision} />}
      <DrivingCar car={car} paint={save.paint[car.id] || car.color} wheelStyle={save.wheels[car.id] || 'Alloy'} upgrade={upgrades} weather={save.settings.weather} transmission={transmission} speed={speed} steering={steering} cameraMode={cameraMode} mode={mode} careerStage={careerStage} paused={paused} positionRef={playerPosition} onTelemetry={onTelemetry} onCollision={onCollision} onRuleViolation={onRuleViolation} onFinish={onFinish} />
      {mode === 'coin-run' ? <CoinRun playerPosition={playerPosition} paused={paused} onCollect={onTokenCollected} /> : <Traffic playerPosition={playerPosition} collision={onCollision} paused={paused} mode={mode} />}
    </Physics>
    {mode === 'parking' && <ParkingBay />}
    {(mode === 'trial' || mode === 'career') && <Checkpoint position={mode === 'career' ? -36 - careerStage * 36 : -65} label={mode === 'career' ? `STAGE ${careerStage + 1} / 3` : 'FINISH'} />}
  </>;
}
