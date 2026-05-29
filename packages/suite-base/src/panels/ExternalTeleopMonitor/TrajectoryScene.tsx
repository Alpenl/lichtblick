// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { useEffect, useMemo, useRef, useState } from "react";
import { MeshoptDecoder } from "meshoptimizer";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { Line2 } from "three/examples/jsm/lines/Line2";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial";

export type TrajectoryPoint = {
  timestampSec?: number;
  x: number;
  y: number;
  z: number;
};

export type TrajectorySeries = {
  color: string;
  id: string;
  label: string;
  points: TrajectoryPoint[];
};

export type RobotModelSeries = TrajectorySeries & {
  latestMessage?: Record<string, unknown>;
  magneticEncoderValue?: number;
  robotId: string;
  topic: string;
};

type TrajectorySceneProps = {
  currentTimeSec?: number;
  followLatest: boolean;
  gridScaleMeters: number;
  resetViewToken?: number;
  robots?: RobotModelSeries[];
  series: TrajectorySeries[];
  showAxes: boolean;
  showModel: boolean;
};

type RenderMode = "webgl" | "canvas2d" | "none";

type TargetModelAsset = {
  id: string;
  match: string[];
  type: string;
  upAxis: "Y-up" | "Z-up";
  urdfUrl: string;
};

type LoadedRobotModel = {
  asset: TargetModelAsset;
  model: THREE.Group;
};

type ThreeSceneState = {
  axes: THREE.Group;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  disposed: boolean;
  lineGroup: THREE.Group;
  lineMaterials: LineMaterial[];
  modelGroup: THREE.Group;
  pendingRobotLoads: Map<string, Promise<void>>;
  renderer: THREE.WebGLRenderer;
  robotModels: Map<string, LoadedRobotModel>;
  scene: THREE.Scene;
};

type ParsedJointMetadata = {
  axis: [number, number, number];
  originQuaternion: [number, number, number, number];
};

type UrdfJointRecord = {
  axis?: Element;
  child: string;
  jointType: string;
  name: string;
  origin?: Element;
  parent: string;
};

type RobotPose = {
  orientation?: THREE.Quaternion;
  position: THREE.Vector3;
};

type JointCommand = {
  name: string;
  value: number;
};

type UrdfJointObject = THREE.Object3D & {
  setJointValue?: (value: number) => void;
};

const TARGET_MODEL_ASSETS: readonly TargetModelAsset[] = [
  {
    id: "das_gripper_v2_1",
    match: ["data_collector", "das_gripper", "das_gripper_v2", "das_gripper_v3", "das_gripper_v4", "ego_gripper"],
    type: "das_gripper_v2",
    upAxis: "Y-up",
    urdfUrl: "/genrobot-models/urdf/das_gripper_v2_1/urdf/das_urdf.urdf",
  },
  {
    id: "Finger",
    match: ["das_finger", "finger"],
    type: "das_finger",
    upAxis: "Y-up",
    urdfUrl: "/genrobot-models/urdf/Finger/urdf/Finger.urdf",
  },
  {
    id: "PALM_left",
    match: ["wuji_left_hand", "left_hand", "palm_left"],
    type: "wuji_left_hand",
    upAxis: "Y-up",
    urdfUrl: "/genrobot-models/urdf/PALM/urdf/left-glb.urdf",
  },
  {
    id: "PALM_right",
    match: ["wuji_right_hand", "right_hand", "palm_right"],
    type: "wuji_right_hand",
    upAxis: "Y-up",
    urdfUrl: "/genrobot-models/urdf/PALM/urdf/right-glb.urdf",
  },
] as const;

const TARGET_MODEL_ASSET_LABEL = TARGET_MODEL_ASSETS.map((asset) => asset.id).join(" ");
const TARGET_BACKGROUND_COLOR = 0x2c2c2c;
const TARGET_GRID_COLOR = 0x888888;
const TARGET_CAMERA_FOV = 75;
const TARGET_CAMERA_START = new THREE.Vector3(-0.2, 0.03, 0.2);
const TARGET_CAMERA_LOOK_AT = new THREE.Vector3(0, -0.1, 0);
const TARGET_CAMERA_FIT_DIRECTION = new THREE.Vector3(-0.2, 0.13, 0.2).normalize();
const TARGET_ENVIRONMENT_MAP_URL = "/genrobot-models/bg.exr";
const TARGET_TRAJECTORY_DURATION_SEC = 1.5;
const TARGET_ALL_PATH_MAX_POINTS = 600;
const urdfModelCache = new Map<string, Promise<THREE.Group>>();
const environmentTextureCache = new Map<string, Promise<THREE.DataTexture>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != undefined && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function getVectorRecord(value: unknown): { x: number; y: number; z: number } | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { x, y, z } = value;
  return isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z) ? { x, y, z } : undefined;
}

function getQuaternionRecord(value: unknown): { w: number; x: number; y: number; z: number } | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { w, x, y, z } = value;
  return isFiniteNumber(w) && isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z)
    ? { w, x, y, z }
    : undefined;
}

function getRobotName(message: Record<string, unknown> | undefined, fallback: string): string {
  const candidate = message?.name ?? message?.robotName ?? message?.robot_name;
  return typeof candidate === "string" && candidate.length > 0 ? candidate : fallback;
}

function getBaseLinkRecord(message: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  const baseLink = message?.baseLink ?? message?.base_link;
  return isRecord(baseLink) ? baseLink : undefined;
}

function getRobotPose(message: Record<string, unknown> | undefined): RobotPose | undefined {
  const directPose = isRecord(message?.pose) ? message.pose : undefined;
  const baseLink = getBaseLinkRecord(message);
  const transform = directPose ?? (isRecord(baseLink?.transform) ? baseLink.transform : undefined);
  const positionRecord = getVectorRecord(transform?.position);
  if (!positionRecord) {
    return undefined;
  }

  const orientationRecord = getQuaternionRecord(transform?.orientation);
  return {
    position: new THREE.Vector3(positionRecord.x, positionRecord.y, positionRecord.z),
    orientation: orientationRecord
      ? new THREE.Quaternion(
          orientationRecord.x,
          orientationRecord.y,
          orientationRecord.z,
          orientationRecord.w,
        )
      : undefined,
  };
}

function normalizeRobotName(name: string, robotId: string): string {
  const normalized = name.trim().toLowerCase();
  if (normalized.length > 0) {
    return normalized;
  }
  return robotId.toLowerCase().includes("finger") ? "das_finger" : "das_gripper";
}

function getAssetForRobot(name: string, robotId: string): TargetModelAsset {
  const normalizedName = normalizeRobotName(name, robotId);
  return (
    TARGET_MODEL_ASSETS.find((asset) => asset.match.includes(normalizedName)) ??
    TARGET_MODEL_ASSETS[0]!
  );
}

function parseNumbers(value: string | null | undefined, fallback: readonly number[]): number[] {
  if (!value) {
    return [...fallback];
  }

  const values = value.trim().split(/\s+/).map(Number);
  return fallback.map<number>((item, index) => {
    const parsed = values[index];
    return parsed != undefined && Number.isFinite(parsed) ? parsed : item;
  });
}

function applyTargetUrdfOrigin(object: THREE.Object3D, origin: Element | null | undefined): void {
  const [x, y, z] = parseNumbers(origin?.getAttribute("xyz"), [0, 0, 0]);
  const [roll, pitch, yaw] = parseNumbers(origin?.getAttribute("rpy"), [0, 0, 0]);
  object.position.set(x!, y!, z!);
  object.quaternion.setFromEuler(new THREE.Euler(roll!, pitch!, yaw!, "ZYX"));
}

function makeGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

function styleLoadedModel(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) {
        continue;
      }
      const standardMaterial = material as THREE.MeshStandardMaterial;
      standardMaterial.side = THREE.DoubleSide;
      standardMaterial.needsUpdate = true;
    }
  });
}

function markReusedModelAsset(object: THREE.Object3D): void {
  object.traverse((child) => {
    child.userData.reusedGenRobotModelAsset = true;
  });
}

function attachJointSetters(root: THREE.Object3D): void {
  const jointsByName: Record<string, UrdfJointObject> = {};
  root.traverse((child) => {
    const metadata = child.userData.urdfJoint as ParsedJointMetadata | undefined;
    if (!metadata) {
      return;
    }

    const axis = new THREE.Vector3(...metadata.axis).normalize();
    const originQuaternion = new THREE.Quaternion(...metadata.originQuaternion);
    const joint = child as UrdfJointObject;
    joint.setJointValue = (value: number) => {
      const jointRotation = new THREE.Quaternion().setFromAxisAngle(axis, value);
      child.quaternion.copy(originQuaternion).multiply(jointRotation);
    };
    jointsByName[child.name] = joint;
  });
  root.userData.joints = jointsByName;
  root.userData.urdfJointNames = Object.keys(jointsByName);
}

async function loadUrdfModel(asset: TargetModelAsset): Promise<THREE.Group> {
  const cached = urdfModelCache.get(asset.urdfUrl);
  if (cached) {
    return await cached;
  }

  const promise = (async () => {
    const response = await fetch(asset.urdfUrl);
    if (!response.ok) {
      throw new Error(`Failed to load ${asset.urdfUrl}: ${response.status}`);
    }

    const xmlText = await response.text();
    const xml = new DOMParser().parseFromString(xmlText, "application/xml");
    const loader = makeGltfLoader();
    const linkGroups = new Map<string, THREE.Group>();
    const linkNames = new Set<string>();
    const joints: UrdfJointRecord[] = [];

    for (const link of Array.from(xml.querySelectorAll("robot > link"))) {
      const name = link.getAttribute("name");
      if (!name) {
        continue;
      }

      const linkGroup = new THREE.Group();
      linkGroup.name = name;
      linkGroups.set(name, linkGroup);
      linkNames.add(name);

      for (const visual of Array.from(link.children).filter((child) => child.nodeName.toLowerCase() === "visual")) {
        const mesh = visual.querySelector("geometry > mesh");
        const filename = mesh?.getAttribute("filename");
        if (!filename) {
          continue;
        }

        const meshUrl = new URL(filename, new URL(asset.urdfUrl, window.location.href)).href;
        const gltf = await loader.loadAsync(meshUrl);
        const scale = parseNumbers(mesh?.getAttribute("scale"), [1, 1, 1]);
        gltf.scene.scale.set(scale[0]!, scale[1]!, scale[2]!);
        styleLoadedModel(gltf.scene);

        const visualGroup = new THREE.Group();
        visualGroup.name = visual.getAttribute("name") ?? "URDFVisual";
        applyTargetUrdfOrigin(visualGroup, visual.querySelector("origin"));
        visualGroup.add(gltf.scene);
        linkGroup.add(visualGroup);
      }
    }

    for (const joint of Array.from(xml.querySelectorAll("robot > joint"))) {
      const parent = joint.querySelector("parent")?.getAttribute("link");
      const child = joint.querySelector("child")?.getAttribute("link");
      const name = joint.getAttribute("name");
      if (parent && child && name) {
        joints.push({
          axis: joint.querySelector("axis") ?? undefined,
          child,
          jointType: joint.getAttribute("type") ?? "fixed",
          name,
          origin: joint.querySelector("origin") ?? undefined,
          parent,
        });
      }
    }

    const childLinks = new Set(joints.map((joint) => joint.child));
    const rootName =
      Array.from(linkNames).find((name) => !childLinks.has(name)) ?? Array.from(linkNames)[0];
    const root = linkGroups.get(rootName ?? "") ?? new THREE.Group();
    root.name = asset.id;

    for (const joint of joints) {
      const parent = linkGroups.get(joint.parent);
      const child = linkGroups.get(joint.child);
      if (!parent || !child) {
        continue;
      }

      const jointGroup = new THREE.Group();
      jointGroup.name = joint.name;
      applyTargetUrdfOrigin(jointGroup, joint.origin);
      const axis = parseNumbers(joint.axis?.getAttribute("xyz"), [1, 0, 0]);
      jointGroup.userData.urdfJoint = {
        axis: [axis[0]!, axis[1]!, axis[2]!],
        originQuaternion: [
          jointGroup.quaternion.x,
          jointGroup.quaternion.y,
          jointGroup.quaternion.z,
          jointGroup.quaternion.w,
        ],
      } satisfies ParsedJointMetadata;
      jointGroup.add(child);
      parent.add(jointGroup);
    }

    markReusedModelAsset(root);
    attachJointSetters(root);

    root.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(root);
    if (!bounds.isEmpty()) {
      root.position.y -= bounds.min.y;
    }

    return root;
  })();

  urdfModelCache.set(asset.urdfUrl, promise);
  return await promise;
}

function cloneTargetModel(asset: TargetModelAsset, source: THREE.Group, robot: RobotModelSeries): THREE.Group {
  const clone = source.clone(true);
  clone.name = robot.id;
  clone.userData = {
    ...clone.userData,
    name: getRobotName(robot.latestMessage, robot.label),
    robotId: robot.robotId,
    type: asset.type,
    upAxis: asset.upAxis,
  };
  markReusedModelAsset(clone);
  attachJointSetters(clone);
  return clone;
}

async function loadTargetEnvironmentTexture(): Promise<THREE.DataTexture> {
  const cached = environmentTextureCache.get(TARGET_ENVIRONMENT_MAP_URL);
  if (cached) {
    return await cached;
  }

  const promise = (async () => {
    const texture = await new EXRLoader().loadAsync(TARGET_ENVIRONMENT_MAP_URL);
    texture.colorSpace = THREE.LinearSRGBColorSpace;
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.needsUpdate = true;
    return texture;
  })();

  environmentTextureCache.set(TARGET_ENVIRONMENT_MAP_URL, promise);
  return await promise;
}

async function applyTargetEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
): Promise<void> {
  const texture = await loadTargetEnvironmentTexture();
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  const environmentMap = pmremGenerator.fromEquirectangular(texture).texture;
  scene.environment = environmentMap;
  (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 1.5;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  pmremGenerator.dispose();
}

function disposeScene(scene: THREE.Scene): void {
  scene.traverse((object) => {
    if (object.userData.reusedGenRobotModelAsset === true) {
      return;
    }

    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) {
      material.forEach((item) => {
        (item as THREE.Material & { map?: THREE.Texture }).map?.dispose();
        item.dispose();
      });
    } else {
      (material as (THREE.Material & { map?: THREE.Texture }) | undefined)?.map?.dispose();
      material?.dispose();
    }
  });
}

function createWebGlContext(canvas: HTMLCanvasElement): WebGLRenderingContext | WebGL2RenderingContext | undefined {
  if (typeof window === "undefined" || window.WebGLRenderingContext == undefined) {
    return undefined;
  }

  const attributes: WebGLContextAttributes = {
    alpha: false,
    antialias: true,
    depth: true,
    failIfMajorPerformanceCaveat: false,
    powerPreference: "high-performance",
    stencil: false,
  };
  const context =
    canvas.getContext("webgl2", attributes) ??
    canvas.getContext("webgl", attributes) ??
    canvas.getContext("experimental-webgl", attributes);

  if (!context) {
    return undefined;
  }

  const webGlContext = context as WebGLRenderingContext | WebGL2RenderingContext;
  const originalGetShaderPrecisionFormat = webGlContext.getShaderPrecisionFormat.bind(webGlContext);
  webGlContext.getShaderPrecisionFormat = (shaderType: number, precisionType: number) =>
    originalGetShaderPrecisionFormat(shaderType, precisionType) ??
    ({
      precision: 23,
      rangeMax: 127,
      rangeMin: 127,
    } as WebGLShaderPrecisionFormat);

  return webGlContext;
}

function getVisiblePoints(points: readonly TrajectoryPoint[], currentTimeSec: number | undefined): TrajectoryPoint[] {
  if (points.length <= 2) {
    return [...points];
  }

  if (currentTimeSec == undefined) {
    return points.slice(-TARGET_ALL_PATH_MAX_POINTS);
  }

  const visible = points.filter((point) => {
    if (point.timestampSec == undefined) {
      return true;
    }
    return point.timestampSec <= currentTimeSec + 0.05 && point.timestampSec >= currentTimeSec - TARGET_TRAJECTORY_DURATION_SEC;
  });

  return visible.length >= 2 ? visible : points.slice(-Math.min(points.length, 2));
}

function makeTargetGrid(gridScaleMeters: number): THREE.GridHelper {
  const divisions = Math.max(1, Math.round(50 / Math.max(gridScaleMeters, 0.001)));
  const grid = new THREE.GridHelper(50, divisions, TARGET_GRID_COLOR, TARGET_GRID_COLOR);
  grid.rotation.x = Math.PI / 2;
  grid.position.set(0, 0, 0);
  return grid;
}

function makeTargetAxes(size = 2): THREE.Group {
  const axes = new THREE.Group();
  axes.add(makeAxisCylinder("x", 0xff0000, new THREE.Vector3(size / 2, 0, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
  axes.add(makeAxisCone(0xff0000, new THREE.Vector3(size, 0, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
  axes.add(makeAxisCylinder("y", 0x00ff00, new THREE.Vector3(0, size / 2, 0), new THREE.Euler(0, 0, 0)));
  axes.add(makeAxisCone(0x00ff00, new THREE.Vector3(0, size, 0), new THREE.Euler(0, 0, 0)));
  axes.add(makeAxisCylinder("z", 0x0000ff, new THREE.Vector3(0, 0, size / 2), new THREE.Euler(Math.PI / 2, 0, 0)));
  axes.add(makeAxisCone(0x0000ff, new THREE.Vector3(0, 0, size), new THREE.Euler(Math.PI / 2, 0, 0)));
  return axes;
}

function makeAxisCylinder(
  name: string,
  color: THREE.ColorRepresentation,
  position: THREE.Vector3,
  rotation: THREE.Euler,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 2, 32),
    new THREE.MeshBasicMaterial({ color }),
  );
  mesh.name = `${name}_axis`;
  mesh.position.copy(position);
  mesh.rotation.copy(rotation);
  return mesh;
}

function makeAxisCone(
  color: THREE.ColorRepresentation,
  position: THREE.Vector3,
  rotation: THREE.Euler,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.2, 32),
    new THREE.MeshBasicMaterial({ color }),
  );
  mesh.position.copy(position);
  mesh.rotation.copy(rotation);
  return mesh;
}

function toThreeVector(point: TrajectoryPoint): THREE.Vector3 {
  return new THREE.Vector3(point.x, point.y, point.z);
}

function getLatestVector(series: readonly TrajectorySeries[]): THREE.Vector3 | undefined {
  for (let index = series.length - 1; index >= 0; index--) {
    const latest = series[index]?.points.at(-1);
    if (latest) {
      return toThreeVector(latest);
    }
  }
  return undefined;
}

function resetTargetCamera(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  fitTargets: readonly THREE.Object3D[],
): void {
  const bounds = new THREE.Box3();
  const objectBounds = new THREE.Box3();
  let hasBounds = false;

  for (const target of fitTargets) {
    target.updateWorldMatrix(true, true);
    objectBounds.setFromObject(target);
    if (!objectBounds.isEmpty() && objectBounds.getSize(new THREE.Vector3()).lengthSq() >= 1e-12) {
      bounds.union(objectBounds);
      hasBounds = true;
    }
  }

  const center = new THREE.Vector3(0, 0, 0);
  let distance = 0.8;
  if (hasBounds) {
    bounds.getCenter(center);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(sphere.radius, 0.04);
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const aspect = camera.aspect > 0 ? camera.aspect : 1;
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect);
    distance = Math.max(radius / Math.sin(verticalFov / 2), radius / Math.sin(horizontalFov / 2)) * 1.12;
    distance = THREE.MathUtils.clamp(distance, 0.12, controls.maxDistance);
  }

  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(TARGET_CAMERA_FIT_DIRECTION, distance);
  camera.lookAt(center);
  controls.update();
}

function calculateDeltaL(rawMillimeters: number): number {
  const e = 15.51 * Math.cos((33 * Math.PI) / 180);
  const ratio = (rawMillimeters / 2 + e - 19.517) / 62.914;
  return Math.acos(THREE.MathUtils.clamp(ratio, -1, 1)) - (44.47 * Math.PI) / 180;
}

function calculateDasFingerDeltaL(rawMillimeters: number): number {
  const ratio = (30 - rawMillimeters / 2) / 102.86;
  const neutral = 30 / 102.86;
  return Math.acos(THREE.MathUtils.clamp(ratio, -1, 1)) - Math.acos(neutral) - 0.23;
}

function getUrdfJoint(root: THREE.Object3D, name: string): UrdfJointObject | undefined {
  const joints = root.userData.joints;
  if (isRecord(joints)) {
    const joint = joints[name] as UrdfJointObject | undefined;
    if (joint?.setJointValue) {
      return joint;
    }
  }

  let match: UrdfJointObject | undefined;
  root.traverse((child) => {
    if (match || child.name !== name || child.userData.urdfJoint == undefined) {
      return;
    }
    match = child as UrdfJointObject;
  });
  return match;
}

function applyJointValue(root: THREE.Object3D, name: string, value: number): boolean {
  const joint = getUrdfJoint(root, name);
  if (!joint?.setJointValue) {
    return false;
  }
  joint.setJointValue(value);
  return true;
}

function getRobotInfoJointCommands(message: Record<string, unknown> | undefined): JointCommand[] {
  const joints = message?.joints;
  if (!Array.isArray(joints)) {
    return [];
  }

  return joints
    .map((joint): JointCommand | undefined => {
      if (!isRecord(joint) || typeof joint.name !== "string" || joint.name.length === 0) {
        return undefined;
      }
      return {
        name: joint.name,
        value: isFiniteNumber(joint.value) ? joint.value : 0,
      };
    })
    .filter((joint): joint is JointCommand => joint != undefined);
}

function applyRobotInfoJointState(root: THREE.Object3D, message: Record<string, unknown> | undefined): void {
  for (const joint of getRobotInfoJointCommands(message)) {
    applyJointValue(root, joint.name, joint.value);
  }
}

function applyTargetJointState(root: THREE.Object3D, asset: TargetModelAsset, robot: RobotModelSeries): void {
  const magneticEncoderValue = robot.magneticEncoderValue;
  if (magneticEncoderValue == undefined) {
    applyRobotInfoJointState(root, robot.latestMessage);
    return;
  }

  if (asset.type === "das_finger") {
    const delta = calculateDasFingerDeltaL(magneticEncoderValue * 1000);
    applyJointValue(root, "Left_Joint", delta);
    applyJointValue(root, "Right_Joint", -delta);
    return;
  }

  if (asset.type === "das_gripper_v2") {
    const delta = calculateDeltaL(magneticEncoderValue * 1000);
    applyJointValue(root, "Left1_Left", delta);
    applyJointValue(root, "Link2_Left", delta);
    applyJointValue(root, "Link3_Left", -delta);
    applyJointValue(root, "Link1_Right", -delta);
    applyJointValue(root, "Link2_Right", -delta);
    applyJointValue(root, "Link3_Right", -delta);
    return;
  }

  if (asset.type === "das_gripper_v4") {
    applyJointValue(root, "joint_1", calculateDeltaL(magneticEncoderValue * 1000));
    return;
  }

  applyRobotInfoJointState(root, robot.latestMessage);
}

function makeTrajectoryLine(series: TrajectorySeries, points: readonly TrajectoryPoint[]): Line2 | undefined {
  if (points.length < 2) {
    return undefined;
  }

  const positions = points.flatMap((point) => [point.x, point.y, point.z]);
  const geometry = new LineGeometry();
  geometry.setPositions(positions);
  const material = new LineMaterial({
    alphaTest: 0.5,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color(series.color).getHex(),
    depthWrite: false,
    linewidth: 0.002,
    opacity: 0.7,
    transparent: true,
    vertexColors: false,
    worldUnits: true,
  });
  const line = new Line2(geometry, material);
  line.computeLineDistances();
  return line;
}

function disposeObjectResources(object: THREE.Object3D): void {
  if (object.userData.reusedGenRobotModelAsset === true) {
    return;
  }

  const renderable = object as THREE.Object3D & {
    geometry?: { dispose?: () => void };
    material?: THREE.Material | THREE.Material[];
  };
  renderable.geometry?.dispose?.();
  const material = renderable.material;
  if (Array.isArray(material)) {
    material.forEach((item) => {
      (item as THREE.Material & { map?: THREE.Texture }).map?.dispose();
      item.dispose();
    });
  } else {
    (material as (THREE.Material & { map?: THREE.Texture }) | undefined)?.map?.dispose();
    material?.dispose();
  }
}

function removeAndDisposeObject(parent: THREE.Object3D, object: THREE.Object3D): void {
  parent.remove(object);
  object.traverse(disposeObjectResources);
}

function syncTrajectoryLineObjects(
  state: ThreeSceneState,
  visibleSeries: readonly TrajectorySeries[],
): void {
  for (const child of [...state.lineGroup.children]) {
    removeAndDisposeObject(state.lineGroup, child);
  }
  state.lineMaterials = [];

  for (const trajectory of visibleSeries) {
    const line = makeTrajectoryLine(trajectory, trajectory.points);
    if (line) {
      state.lineGroup.add(line);
      state.lineMaterials.push(line.material as LineMaterial);
    }
  }

  const size = state.renderer.getSize(new THREE.Vector2());
  for (const material of state.lineMaterials) {
    material.resolution.set(size.x, size.y);
  }
}

function getSceneFitTargets(state: ThreeSceneState): THREE.Object3D[] {
  return [
    ...state.lineGroup.children,
    ...Array.from(state.robotModels.values()).map((robot) => robot.model),
  ];
}

function getCurrentTrajectoryPoint(
  points: readonly TrajectoryPoint[],
  currentTimeSec: number | undefined,
): TrajectoryPoint | undefined {
  if (points.length === 0) {
    return undefined;
  }

  if (currentTimeSec == undefined) {
    return points.at(-1);
  }

  const cutoffSec = currentTimeSec + 0.05;
  let latestBeforeTime: TrajectoryPoint | undefined;
  let latestUntimed: TrajectoryPoint | undefined;
  for (const point of points) {
    if (point.timestampSec == undefined) {
      latestUntimed = point;
      continue;
    }
    if (point.timestampSec <= cutoffSec) {
      latestBeforeTime = point;
    }
  }

  return latestBeforeTime ?? latestUntimed ?? points[0];
}

function updateTargetRobotModel(
  model: THREE.Group,
  asset: TargetModelAsset,
  robot: RobotModelSeries,
  currentTimeSec: number | undefined,
): void {
  const pose = getRobotPose(robot.latestMessage);
  const currentPoint = getCurrentTrajectoryPoint(robot.points, currentTimeSec);
  if (currentPoint) {
    model.position.copy(toThreeVector(currentPoint));
  } else if (pose) {
    model.position.copy(pose.position);
  }
  pose?.orientation && model.quaternion.copy(pose.orientation);
  applyTargetJointState(model, asset, robot);
}

function resizeCanvasForFallback(canvas: HTMLCanvasElement): { height: number; width: number } {
  const host = canvas.parentElement;
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.max(1, host?.clientWidth ?? canvas.clientWidth);
  const height = Math.max(1, host?.clientHeight ?? canvas.clientHeight);
  canvas.width = Math.floor(width * pixelRatio);
  canvas.height = Math.floor(height * pixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  return { width: canvas.width, height: canvas.height };
}

function drawFallbackTrajectory({
  canvas,
  currentTimeSec,
  gridScaleMeters,
  series,
}: {
  canvas: HTMLCanvasElement;
  currentTimeSec?: number;
  gridScaleMeters: number;
  series: readonly TrajectorySeries[];
}): void {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }

  const { width, height } = resizeCanvasForFallback(canvas);
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#2c2c2c";
  context.fillRect(0, 0, width, height);

  const centerX = width * 0.5;
  const centerY = height * 0.58;
  const scale = Math.min(width, height) / Math.max(gridScaleMeters * 2, 1);

  context.save();
  context.strokeStyle = "rgba(136,136,136,0.22)";
  context.lineWidth = 1;
  for (let index = -25; index <= 25; index++) {
    const offset = index * scale * (gridScaleMeters / 5);
    context.beginPath();
    context.moveTo(centerX - width, centerY + offset);
    context.lineTo(centerX + width, centerY + offset);
    context.stroke();
    context.beginPath();
    context.moveTo(centerX + offset, centerY - height);
    context.lineTo(centerX + offset, centerY + height);
    context.stroke();
  }

  for (const trajectory of series) {
    const visiblePoints = getVisiblePoints(trajectory.points, currentTimeSec);
    if (visiblePoints.length < 2) {
      continue;
    }

    context.strokeStyle = trajectory.color;
    context.globalAlpha = 0.72;
    context.lineWidth = 2;
    context.beginPath();
    visiblePoints.forEach((point, index) => {
      const x = centerX + point.x * scale;
      const y = centerY + point.y * scale - point.z * scale * 1.4;
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    });
    context.stroke();
  }
  context.restore();
}

export function TrajectoryScene({
  currentTimeSec,
  followLatest,
  gridScaleMeters,
  resetViewToken,
  robots = [],
  series,
  showAxes,
  showModel,
}: TrajectorySceneProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const autoFitDoneRef = useRef(false);
  const desiredRobotIdsRef = useRef<Set<string>>(new Set<string>());
  const latestRobotsByIdRef = useRef<Map<string, RobotModelSeries>>(new Map());
  const sceneStateRef = useRef<ThreeSceneState | undefined>();
  const showModelRef = useRef(showModel);
  const [renderMode, setRenderMode] = useState<RenderMode>("none");

  const visibleSeries = useMemo(
    () =>
      series.map((item) => ({
        ...item,
        points: getVisiblePoints(item.points, currentTimeSec),
      })),
    [series, currentTimeSec],
  );

  const sampleCount = useMemo(
    () => series.reduce((sum, item) => sum + item.points.length, 0),
    [series],
  );
  const activeTrackCount = useMemo(
    () => visibleSeries.filter((item) => item.points.length > 0).length,
    [visibleSeries],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const webGlContext = createWebGlContext(canvas);
    if (!webGlContext) {
      drawFallbackTrajectory({ canvas, currentTimeSec, gridScaleMeters, series: visibleSeries });
      setRenderMode(sampleCount > 0 ? "canvas2d" : "none");
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        canvas,
        context: webGlContext as WebGLRenderingContext,
      });
    } catch {
      drawFallbackTrajectory({ canvas, currentTimeSec, gridScaleMeters, series: visibleSeries });
      setRenderMode(sampleCount > 0 ? "canvas2d" : "none");
      return;
    }

    setRenderMode("webgl");
    autoFitDoneRef.current = false;
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setClearColor(TARGET_BACKGROUND_COLOR, 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(TARGET_BACKGROUND_COLOR);
    void applyTargetEnvironmentMap(renderer, scene).catch((error: unknown) => {
      console.warn("Failed to load GenRobot bg.exr environment map", error);
    });

    const camera = new THREE.PerspectiveCamera(TARGET_CAMERA_FOV, 1, 0.1, 1000);
    camera.up.set(0, 0, 1);
    camera.position.copy(TARGET_CAMERA_START);
    camera.lookAt(TARGET_CAMERA_LOOK_AT);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.25;

    const grid = makeTargetGrid(gridScaleMeters);
    scene.add(grid);

    const axes = makeTargetAxes();
    if (showAxes) {
      scene.add(axes);
    }

    const directional = new THREE.DirectionalLight(0xffffff, 1);
    directional.castShadow = true;
    directional.shadow.mapSize.setScalar(1024);
    directional.position.set(5, 30, 5);
    scene.add(directional);
    scene.add(new THREE.AmbientLight(0xffffff, 0.2));

    const lineGroup = new THREE.Group();
    scene.add(lineGroup);
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    const sceneState: ThreeSceneState = {
      axes,
      camera,
      controls,
      disposed: false,
      lineGroup,
      lineMaterials: [],
      modelGroup,
      pendingRobotLoads: new Map(),
      renderer,
      robotModels: new Map(),
      scene,
    };
    sceneStateRef.current = sceneState;

    const resize = () => {
      const host = canvas.parentElement;
      const width = Math.max(1, host?.clientWidth ?? canvas.clientWidth);
      const height = Math.max(1, host?.clientHeight ?? canvas.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      for (const material of sceneState.lineMaterials) {
        material.resolution.set(width, height);
      }
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    let frameId = 0;
    const render = () => {
      frameId = window.requestAnimationFrame(render);
      controls.update();
      renderer.render(scene, camera);
    };
    render();

    return () => {
      sceneState.disposed = true;
      if (sceneStateRef.current === sceneState) {
        sceneStateRef.current = undefined;
      }
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeScene(scene);
      renderer.dispose();
    };
  }, [gridScaleMeters, showAxes]);

  useEffect(() => {
    const state = sceneStateRef.current;
    if (!state) {
      return;
    }

    latestRobotsByIdRef.current = new Map(robots.map((robot) => [robot.id, robot]));
    desiredRobotIdsRef.current = new Set(robots.map((robot) => robot.id));
    showModelRef.current = showModel;

    syncTrajectoryLineObjects(state, visibleSeries);

    const applyCameraState = () => {
      const fitTargets = getSceneFitTargets(state);
      const latestVector = getLatestVector(visibleSeries);
      if (followLatest && latestVector) {
        state.controls.target.copy(latestVector);
        state.camera.position.copy(latestVector).add(TARGET_CAMERA_START);
        state.camera.lookAt(latestVector);
        state.controls.update();
        return;
      }

      if (resetViewToken != undefined && resetViewToken > 0) {
        resetTargetCamera(state.camera, state.controls, fitTargets);
        return;
      }

      const shouldWaitForModels = showModel && robots.length > 0 && state.robotModels.size === 0;
      if (!autoFitDoneRef.current && fitTargets.length > 0 && !shouldWaitForModels) {
        resetTargetCamera(state.camera, state.controls, fitTargets);
        autoFitDoneRef.current = true;
      }
    };

    if (!showModel) {
      for (const [robotId, loaded] of state.robotModels) {
        removeAndDisposeObject(state.modelGroup, loaded.model);
        state.robotModels.delete(robotId);
      }
      applyCameraState();
      return;
    }

    const desiredRobotIds = desiredRobotIdsRef.current;
    for (const [robotId, loaded] of state.robotModels) {
      if (!desiredRobotIds.has(robotId)) {
        removeAndDisposeObject(state.modelGroup, loaded.model);
        state.robotModels.delete(robotId);
      }
    }

    for (const robot of robots) {
      const robotName = getRobotName(robot.latestMessage, robot.label);
      const asset = getAssetForRobot(robotName, robot.robotId);
      const loaded = state.robotModels.get(robot.id);
      if (loaded && loaded.asset.id === asset.id) {
        updateTargetRobotModel(loaded.model, loaded.asset, robot, currentTimeSec);
        continue;
      }

      if (loaded) {
        removeAndDisposeObject(state.modelGroup, loaded.model);
        state.robotModels.delete(robot.id);
      }

      if (state.pendingRobotLoads.has(robot.id)) {
        continue;
      }

      const loadPromise = (async () => {
        try {
          const source = await loadUrdfModel(asset);
          const desiredRobotIds = desiredRobotIdsRef.current;
          if (
            state.disposed ||
            !showModelRef.current ||
            !desiredRobotIds.has(robot.id) ||
            state.robotModels.has(robot.id)
          ) {
            return;
          }

          const latestRobot = latestRobotsByIdRef.current.get(robot.id) ?? robot;
          const model = cloneTargetModel(asset, source, latestRobot);
          updateTargetRobotModel(model, asset, latestRobot, currentTimeSec);
          state.modelGroup.add(model);
          state.robotModels.set(robot.id, { asset, model });
          applyCameraState();
        } catch (error) {
          console.error(`Failed to load GenRobot model asset ${asset.id}`, error);
        } finally {
          state.pendingRobotLoads.delete(robot.id);
        }
      })();
      state.pendingRobotLoads.set(robot.id, loadPromise);
    }

    applyCameraState();
  }, [
    currentTimeSec,
    followLatest,
    gridScaleMeters,
    resetViewToken,
    robots,
    showAxes,
    showModel,
    visibleSeries,
  ]);

  useEffect(() => {
    if (renderMode !== "canvas2d") {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    drawFallbackTrajectory({ canvas, currentTimeSec, gridScaleMeters, series: visibleSeries });
  }, [currentTimeSec, gridScaleMeters, renderMode, visibleSeries]);

  return (
    <div
      data-testid="teleop-trajectory-scene"
      style={{ position: "relative", width: "100%", height: "100%", minHeight: 0 }}
    >
      <canvas
        ref={canvasRef}
        data-engine={`three.js r${THREE.REVISION}`}
        data-testid="teleop-trajectory-canvas"
        style={{ display: "block", width: "100%", height: "100%", touchAction: "none" }}
      />
      <div data-testid="teleop-model-assets" hidden>
        {TARGET_MODEL_ASSET_LABEL} bg.exr
      </div>
      <div data-testid="teleop-trajectory-stats" hidden>
        {activeTrackCount} tracks / {sampleCount} samples
      </div>
      {sampleCount === 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 1,
            display: "grid",
            placeItems: "center",
            color: "rgba(231,237,247,0.64)",
            fontSize: 12,
            letterSpacing: "0.04em",
            pointerEvents: "none",
          }}
        >
          Waiting for trajectory
        </div>
      ) : undefined}
      {renderMode === "canvas2d" && sampleCount > 0 ? (
        <div
          style={{
            position: "absolute",
            right: 12,
            bottom: 12,
            zIndex: 2,
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 4,
            background: "rgba(11,13,18,0.62)",
            color: "rgba(231,237,247,0.72)",
            fontSize: 10,
            padding: "4px 6px",
            pointerEvents: "none",
          }}
        >
          canvas fallback
        </div>
      ) : undefined}
    </div>
  );
}

export const __testInternals = {
  applyJointValue,
  attachJointSetters,
  getCurrentTrajectoryPoint,
  getRobotPose,
  getRobotInfoJointCommands,
};
