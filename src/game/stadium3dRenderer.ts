import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { type ClubLite, type MatchSnapshot, PITCH, type PlayerEntity, type TeamSide } from './types';

// World scale: 1000x620 simulation units -> 104m x 68m FIFA 3D pitch centered at (0,0,0)
const FIELD_LEN = 104;
const FIELD_WID = 68;
const SCALE_X = FIELD_LEN / PITCH.WIDTH;
const SCALE_Z = FIELD_WID / PITCH.HEIGHT;

function toWorldX(simX: number): number {
  return (simX - PITCH.WIDTH / 2) * SCALE_X;
}
function toWorldZ(simY: number): number {
  return (simY - PITCH.HEIGHT / 2) * SCALE_Z;
}
function toWorldY(simZ: number): number {
  return simZ * 0.085;
}

const SKIN_PALETTE = [0x6d4428, 0x8d5524, 0xc68642, 0x4a2b18, 0xd9a066, 0x5c3820];
const HAIR_PALETTE = [0x111827, 0x1f1612, 0x2b1d14, 0x0b0f1a, 0x3b2818, 0x1c1917];

const _lookTarget = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _projVec = new THREE.Vector3();

interface ConfettiDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

interface ArticulatedPlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torso: THREE.Mesh;
  stripe: THREE.Mesh;
  shorts: THREE.Mesh;
  head: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftSock: THREE.Mesh;
  rightSock: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  selectionRing: THREE.Mesh;
  stridePhase: number;
  kickImpulse: number;
  prevBallOwned: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  // Base emerald turf
  ctx.fillStyle = '#1d7e39';
  ctx.fillRect(0, 0, w, h);

  // DLS-style subtle vertical bands + iconic concentric circular mowing rings!
  const bandCount = 18;
  const bw = w / bandCount;
  for (let i = 0; i < bandCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(38, 152, 66, 0.36)' : 'rgba(18, 95, 42, 0.32)';
    ctx.fillRect(i * bw, 0, bw, h);
  }

  const cx = w / 2;
  const cy = h / 2;
  for (let r = 1480; r >= 120; r -= 110) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 55;
    ctx.strokeStyle = Math.floor(r / 110) % 2 === 0 ? 'rgba(56, 178, 82, 0.24)' : 'rgba(14, 78, 34, 0.2)';
    ctx.stroke();
  }

  // Subtle organic turf grain
  for (let i = 0; i < 6500; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(gx, gy, 3, 2);
  }

  // Crisp chalk markings with slight inner margin so lines stay inside turf plane
  const m = 44;
  const pw = w - m * 2;
  const ph = h - m * 2;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 6;

  // Touchlines & goal lines
  ctx.strokeRect(m, m, pw, ph);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(cx, m);
  ctx.lineTo(cx, m + ph);
  ctx.stroke();

  const centerR = (PITCH.CENTER_RADIUS / PITCH.HEIGHT) * ph;
  ctx.beginPath();
  ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(248, 250, 252, 0.95)';
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();

  // Penalty & 6-yard boxes
  const penW = (PITCH.PENALTY_W / PITCH.WIDTH) * pw;
  const penH = (PITCH.PENALTY_H / PITCH.HEIGHT) * ph;
  const sixW = (PITCH.SIX_W / PITCH.WIDTH) * pw;
  const sixH = (PITCH.SIX_H / PITCH.HEIGHT) * ph;
  const penSpotOffset = penW * 0.72;

  ctx.strokeRect(m, cy - penH / 2, penW, penH);
  ctx.strokeRect(m + pw - penW, cy - penH / 2, penW, penH);
  ctx.strokeRect(m, cy - sixH / 2, sixW, sixH);
  ctx.strokeRect(m + pw - sixW, cy - sixH / 2, sixW, sixH);

  // Penalty spots & D arcs
  ctx.beginPath();
  ctx.arc(m + penSpotOffset, cy, 6, 0, Math.PI * 2);
  ctx.arc(m + pw - penSpotOffset, cy, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(m + penSpotOffset, cy, centerR * 0.85, -0.66, 0.66);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m + pw - penSpotOffset, cy, centerR * 0.85, Math.PI - 0.66, Math.PI + 0.66);
  ctx.stroke();

  // Corner arcs
  const cR = 26;
  ctx.beginPath();
  ctx.arc(m, m, cR, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m + pw, m, cR, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m + pw, m + ph, cR, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(m, m + ph, cR, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Classic hexagonal/pentagonal football panels + gold trim
  const spots = [
    [64, 64],
    [192, 64],
    [320, 64],
    [448, 64],
    [128, 168],
    [256, 168],
    [384, 168],
    [0, 168],
    [512, 168],
  ];
  for (const [sx, sy] of spots) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      const px = sx + Math.cos(a) * 28;
      const py = sy + Math.sin(a) * 28;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#eab308';
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAdBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const items = [
    { bg: '#0A1E3D', fg: '#FACC15', text: 'SADIQ FC' },
    { bg: '#15803D', fg: '#FFFFFF', text: 'CHAMPIONS CUP' },
    { bg: '#0284C7', fg: '#FFFFFF', text: 'DREAM MATCHDAY' },
    { bg: '#1E293B', fg: '#FACC15', text: 'PLAY LIVE FRIENDS' },
  ];
  const segW = canvas.width / items.length;
  items.forEach((item, idx) => {
    ctx.fillStyle = item.bg;
    ctx.fillRect(idx * segW, 0, segW, canvas.height);
    ctx.fillStyle = item.fg;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.text, idx * segW + segW / 2, canvas.height / 2);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(5, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.6)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function parseHexColor(hex: string, fallback: number): number {
  try {
    return new THREE.Color(hex).getHex();
  } catch {
    return fallback;
  }
}

export class Stadium3DController {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private disposables: Array<{ dispose: () => void }> = [];
  private playerRigs = new Map<number, ArticulatedPlayerRig>();
  private ballGroup: THREE.Group;
  private ballMesh: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private crowdMesh: THREE.InstancedMesh | null = null;
  private goalNets: THREE.Mesh[] = [];
  private confetti: ConfettiDot[] = [];
  private animTime = 0;
  private disposed = false;
  private camX = 0;
  private camY = 18.5;
  private camZ = 42;
  private lookX = 0;
  private lookZ = -2;
  private lastTeamKeys = '';
  private contextLost = false;

  constructor(container: HTMLElement, overlayCanvas: HTMLCanvasElement) {
    this.container = container;
    this.overlayCanvas = overlayCanvas;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071324);
    this.scene.fog = new THREE.FogExp2(0x071324, 0.0038);

    // Mandatory studio environment reflections via PMREM
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envTarget.texture;
    this.disposables.push(envTarget);
    pmrem.dispose();

    // Broadcast TV/DLS telephoto sideline camera
    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 340);
    this.camera.position.set(this.camX, this.camY, this.camZ);
    this.camera.lookAt(0, 0.8, 0);

    this.setupLighting();
    this.buildStadium();

    // Football + ground contact shadow
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const ballGeo = new THREE.SphereGeometry(0.46, 20, 16);
    const ballTex = createBallTexture(maxAniso);
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.34,
      metalness: 0.06,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = !this.isSoftwareGl;
    this.ballGroup = new THREE.Group();
    this.ballGroup.add(this.ballMesh);
    this.scene.add(this.ballGroup);

    const shadowTex = createSoftShadowTexture();
    const ballShadowGeo = new THREE.PlaneGeometry(1.4, 1.4);
    const ballShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.ballShadow = new THREE.Mesh(ballShadowGeo, ballShadowMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.03;
    this.scene.add(this.ballShadow);

    this.disposables.push(ballGeo, ballTex, ballMat, shadowTex, ballShadowGeo, ballShadowMat);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public getIsSoftwareGl(): boolean {
    return this.isSoftwareGl;
  }

  public resize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  public spawnConfetti(simGoalX: number, teamHex: string) {
    this.confetti.length = 0;
    const rect = this.overlayCanvas.getBoundingClientRect();
    const cx = simGoalX > PITCH.WIDTH / 2 ? rect.width * 0.72 : rect.width * 0.28;
    const cy = rect.height * 0.42;
    const colors = ['#FACC15', '#FFFFFF', teamHex, '#38BDF8', '#22C55E'];
    for (let i = 0; i < 85; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 280;
      this.confetti.push({
        x: cx + (Math.random() - 0.5) * 80,
        y: cy + (Math.random() - 0.5) * 60,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 120,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        life: 1.6 + Math.random() * 0.8,
      });
    }
  }

  private setupLighting() {
    // Cool sky/turf hemisphere fill
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x14532d, 0.85);
    this.scene.add(hemi);

    // Warm main floodlight key with crisp ground shadows
    const key = new THREE.DirectionalLight(0xfffbeb, 2.05);
    key.position.set(24, 46, 26);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 5;
    key.shadow.camera.far = 135;
    key.shadow.camera.left = -58;
    key.shadow.camera.right = 58;
    key.shadow.camera.top = 42;
    key.shadow.camera.bottom = -42;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    // Opposite floodlight rim for crisp footballer silhouette separation
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.85);
    rim.position.set(-28, 30, -34);
    this.scene.add(rim);
  }

  private buildStadium() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Stadium outer dark turf apron
    const apronGeo = new THREE.PlaneGeometry(140, 96);
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x0f3b21,
      roughness: 0.92,
      metalness: 0.02,
    });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.03;
    apron.receiveShadow = !this.isSoftwareGl;
    this.scene.add(apron);
    this.disposables.push(apronGeo, apronMat);

    // Main playable pitch with procedural concentric DLS mowed grass + chalk lines
    const pitchTex = createPitchTexture(maxAniso);
    const pitchGeo = new THREE.PlaneGeometry(FIELD_LEN + 8.6, FIELD_WID + 6.4);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.85,
      metalness: 0.02,
    });
    const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
    pitchMesh.rotation.x = -Math.PI / 2;
    pitchMesh.position.y = 0;
    pitchMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(pitchMesh);
    this.disposables.push(pitchTex, pitchGeo, pitchMat);

    // 3D Goals at left (-52) and right (+52)
    this.buildGoal(-FIELD_LEN / 2, -1);
    this.buildGoal(FIELD_LEN / 2, 1);

    // Perimeter LED Ad Boards
    const adTex = createAdBoardTexture(maxAniso);
    const adMat = new THREE.MeshStandardMaterial({
      map: adTex,
      roughness: 0.35,
      metalness: 0.1,
      emissive: new THREE.Color(0x1e293b),
      emissiveIntensity: 0.35,
    });
    const backAdGeo = new THREE.BoxGeometry(118, 1.35, 0.45);
    const sideAdGeo = new THREE.BoxGeometry(0.45, 1.35, 78);

    const northAd = new THREE.Mesh(backAdGeo, adMat);
    northAd.position.set(0, 0.68, -FIELD_WID / 2 - 5.2);
    const southAd = new THREE.Mesh(backAdGeo, adMat);
    southAd.position.set(0, 0.68, FIELD_WID / 2 + 5.2);
    const westAd = new THREE.Mesh(sideAdGeo, adMat);
    westAd.position.set(-FIELD_LEN / 2 - 6.8, 0.68, 0);
    const eastAd = new THREE.Mesh(sideAdGeo, adMat);
    eastAd.position.set(FIELD_LEN / 2 + 6.8, 0.68, 0);
    this.scene.add(northAd, southAd, westAd, eastAd);
    this.disposables.push(adTex, adMat, backAdGeo, sideAdGeo);

    // Stadium concrete stand tiers + canopy roof
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.08 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 });
    const tierGeoNS = new THREE.BoxGeometry(126, 7.5, 14);
    const tierGeoEW = new THREE.BoxGeometry(14, 7.5, 84);

    const northStand = new THREE.Mesh(tierGeoNS, concreteMat);
    northStand.position.set(0, 3.6, -FIELD_WID / 2 - 14.5);
    const southStand = new THREE.Mesh(tierGeoNS, concreteMat);
    southStand.position.set(0, 3.6, FIELD_WID / 2 + 14.5);
    const westStand = new THREE.Mesh(tierGeoEW, concreteMat);
    westStand.position.set(-FIELD_LEN / 2 - 15.5, 3.6, 0);
    const eastStand = new THREE.Mesh(tierGeoEW, concreteMat);
    eastStand.position.set(FIELD_LEN / 2 + 15.5, 3.6, 0);
    this.scene.add(northStand, southStand, westStand, eastStand);

    const roofGeoNS = new THREE.BoxGeometry(132, 0.7, 17);
    const northRoof = new THREE.Mesh(roofGeoNS, railMat);
    northRoof.position.set(0, 11.8, -FIELD_WID / 2 - 15.5);
    const westRoofGeo = new THREE.BoxGeometry(17, 0.7, 92);
    const westRoof = new THREE.Mesh(westRoofGeo, railMat);
    westRoof.position.set(-FIELD_LEN / 2 - 16.5, 11.8, 0);
    const eastRoof = new THREE.Mesh(westRoofGeo, railMat);
    eastRoof.position.set(FIELD_LEN / 2 + 16.5, 11.8, 0);
    this.scene.add(northRoof, westRoof, eastRoof);
    this.disposables.push(concreteMat, railMat, tierGeoNS, tierGeoEW, roofGeoNS, westRoofGeo);

    // Corner floodlight towers
    const pylonGeo = new THREE.CylinderGeometry(0.45, 0.65, 22, 8);
    const lampGeo = new THREE.BoxGeometry(4.4, 2.2, 0.6);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const corners: [number, number][] = [
      [-64, -44],
      [64, -44],
      [-64, 44],
      [64, 44],
    ];
    for (const [cx, cz] of corners) {
      const pylon = new THREE.Mesh(pylonGeo, railMat);
      pylon.position.set(cx, 11, cz);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(cx, 22, cz);
      lamp.lookAt(0, 0, 0);
      this.scene.add(pylon, lamp);
    }
    this.disposables.push(pylonGeo, lampGeo, lampMat);

    // Instanced Stadium Spectators across stands (1 single draw call!)
    const specGeo = new THREE.BoxGeometry(0.62, 0.95, 0.45);
    const specMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 });
    const positions: Array<[number, number, number]> = [];

    // North stand (most visible in broadcast camera)
    for (let row = 0; row < 5; row++) {
      for (let x = -56; x <= 56; x += 2.1) {
        positions.push([x + (row % 2) * 0.4, 2.1 + row * 1.15, -FIELD_WID / 2 - 8.8 - row * 1.9]);
      }
    }
    // West & East goal-end stands
    for (let row = 0; row < 4; row++) {
      for (let z = -34; z <= 34; z += 2.2) {
        positions.push([-FIELD_LEN / 2 - 9.8 - row * 1.9, 2.1 + row * 1.15, z]);
        positions.push([FIELD_LEN / 2 + 9.8 + row * 1.9, 2.1 + row * 1.15, z]);
      }
    }

    const crowd = new THREE.InstancedMesh(specGeo, specMat, positions.length);
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const palette = [0xf8fafc, 0xfacc15, 0xef4444, 0x3b82f6, 0x22c55e, 0xe2e8f0, 0x94a3b8];
    positions.forEach(([px, py, pz], idx) => {
      dummy.position.set(px, py, pz);
      dummy.scale.set(0.9 + (idx % 3) * 0.08, 0.9 + (idx % 4) * 0.07, 1);
      dummy.updateMatrix();
      crowd.setMatrixAt(idx, dummy.matrix);
      tmpColor.setHex(palette[(idx * 7) % palette.length]);
      crowd.setColorAt(idx, tmpColor);
    });
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    crowd.computeBoundingSphere();
    this.crowdMesh = crowd;
    this.scene.add(crowd);
    this.disposables.push(specGeo, specMat);
  }

  private buildGoal(goalX: number, dirSign: 1 | -1) {
    const goalWidth = (PITCH.GOAL_Y_BOTTOM - PITCH.GOAL_Y_TOP) * SCALE_Z; // ~18.8m wide visually
    const goalHeight = 3.6;
    const goalDepth = 3.2;

    const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.4 });
    const postGeo = new THREE.CylinderGeometry(0.14, 0.14, goalHeight, 10);
    const barGeo = new THREE.CylinderGeometry(0.14, 0.14, goalWidth + 0.28, 10);
    const depthBarGeo = new THREE.CylinderGeometry(0.08, 0.08, goalDepth, 8);

    const topPost = new THREE.Mesh(postGeo, postMat);
    topPost.position.set(goalX, goalHeight / 2, -goalWidth / 2);
    const botPost = new THREE.Mesh(postGeo, postMat);
    botPost.position.set(goalX, goalHeight / 2, goalWidth / 2);
    const crossbar = new THREE.Mesh(barGeo, postMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(goalX, goalHeight, 0);

    const backX = goalX + dirSign * goalDepth;
    const backPostTop = new THREE.Mesh(postGeo, postMat);
    backPostTop.position.set(backX, goalHeight / 2, -goalWidth / 2);
    const backPostBot = new THREE.Mesh(postGeo, postMat);
    backPostBot.position.set(backX, goalHeight / 2, goalWidth / 2);
    const backTopBar = new THREE.Mesh(barGeo, postMat);
    backTopBar.rotation.x = Math.PI / 2;
    backTopBar.position.set(backX, goalHeight, 0);

    const sideBarTop = new THREE.Mesh(depthBarGeo, postMat);
    sideBarTop.rotation.z = Math.PI / 2;
    sideBarTop.position.set(goalX + dirSign * (goalDepth / 2), goalHeight, -goalWidth / 2);
    const sideBarBot = new THREE.Mesh(depthBarGeo, postMat);
    sideBarBot.rotation.z = Math.PI / 2;
    sideBarBot.position.set(goalX + dirSign * (goalDepth / 2), goalHeight, goalWidth / 2);

    this.scene.add(topPost, botPost, crossbar, backPostTop, backPostBot, backTopBar, sideBarTop, sideBarBot);

    // Crisp translucent white mesh net
    const netTex = createNetTexture();
    const netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const backNetGeo = new THREE.PlaneGeometry(goalWidth, goalHeight);
    const backNet = new THREE.Mesh(backNetGeo, netMat);
    backNet.position.set(backX, goalHeight / 2, 0);
    backNet.rotation.y = Math.PI / 2;

    const sideNetGeo = new THREE.PlaneGeometry(goalDepth, goalHeight);
    const sideNetA = new THREE.Mesh(sideNetGeo, netMat);
    sideNetA.position.set(goalX + dirSign * (goalDepth / 2), goalHeight / 2, -goalWidth / 2);
    const sideNetB = new THREE.Mesh(sideNetGeo, netMat);
    sideNetB.position.set(goalX + dirSign * (goalDepth / 2), goalHeight / 2, goalWidth / 2);

    const roofNetGeo = new THREE.PlaneGeometry(goalDepth, goalWidth);
    const roofNet = new THREE.Mesh(roofNetGeo, netMat);
    roofNet.rotation.x = Math.PI / 2;
    roofNet.position.set(goalX + dirSign * (goalDepth / 2), goalHeight, 0);

    this.scene.add(backNet, sideNetA, sideNetB, roofNet);
    this.goalNets.push(backNet);
    this.disposables.push(postMat, postGeo, barGeo, depthBarGeo, netTex, netMat, backNetGeo, sideNetGeo, roofNetGeo);
  }

  private ensurePlayersBuilt(snap: MatchSnapshot) {
    const key = `${snap.homeClub.uid}:${snap.homeClub.kitPrimary}:${snap.homeClub.kitSecondary}|${snap.awayClub.uid}:${snap.awayClub.kitPrimary}:${snap.awayClub.kitSecondary}`;
    if (this.lastTeamKeys === key && this.playerRigs.size === snap.players.length) {
      return;
    }
    this.lastTeamKeys = key;

    for (const rig of this.playerRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.playerRigs.clear();

    const shadowTex = createSoftShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.3, 2.3);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ringGeo = new THREE.RingGeometry(0.95, 1.24, 24);
    const ringMatHome = new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
    const ringMatAway = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    this.disposables.push(shadowTex, shadowGeo, shadowMat, ringGeo, ringMatHome, ringMatAway);

    for (const p of snap.players) {
      const club: ClubLite = p.team === 'home' ? snap.homeClub : snap.awayClub;
      const isGk = p.role === 'GK';
      const kitHex = isGk
        ? p.team === 'home'
          ? 0xf59e0b
          : 0x10b981
        : parseHexColor(club.kitPrimary, p.team === 'home' ? 0xf8fafc : 0xdc2626);
      const trimHex = isGk ? 0x0f172a : parseHexColor(club.kitSecondary, 0xfacc15);
      const skinHex = SKIN_PALETTE[(p.id * 3 + p.number) % SKIN_PALETTE.length];
      const hairHex = HAIR_PALETTE[(p.id * 5 + p.number) % HAIR_PALETTE.length];

      const root = new THREE.Group();
      const bodyGroup = new THREE.Group();
      root.add(bodyGroup);

      // Materials (varied roughness for cloth, skin, leather boots)
      const kitMat = new THREE.MeshStandardMaterial({ color: kitHex, roughness: 0.65, metalness: 0.05 });
      const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.55, metalness: 0.12 });
      const shortsMat = new THREE.MeshStandardMaterial({ color: isGk ? 0x0f172a : kitHex, roughness: 0.72, metalness: 0.04 });
      const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.62, metalness: 0.02 });
      const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85, metalness: 0.02 });
      const bootMat = new THREE.MeshStandardMaterial({ color: p.id % 2 === 0 ? 0xf8fafc : 0x0f172a, roughness: 0.3, metalness: 0.25 });
      const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.05 });

      // Grounded bottom-center human proportions (~2.45m visual stature so players pop clearly like DLS!)
      const shortsGeo = new THREE.BoxGeometry(0.74, 0.42, 0.46);
      const shorts = new THREE.Mesh(shortsGeo, shortsMat);
      shorts.position.y = 1.06;
      shorts.castShadow = !this.isSoftwareGl;
      bodyGroup.add(shorts);

      const torsoGeo = new THREE.BoxGeometry(0.84, 0.92, 0.48);
      const torso = new THREE.Mesh(torsoGeo, kitMat);
      torso.position.y = 1.72;
      torso.castShadow = !this.isSoftwareGl;
      bodyGroup.add(torso);

      const stripeGeo = new THREE.BoxGeometry(0.24, 0.9, 0.5);
      const stripe = new THREE.Mesh(stripeGeo, trimMat);
      stripe.position.y = 1.72;
      bodyGroup.add(stripe);

      // Head + Hair
      const headGeo = new THREE.SphereGeometry(0.32, 14, 12);
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 2.5;
      head.castShadow = !this.isSoftwareGl;
      bodyGroup.add(head);

      const hairGeo = new THREE.SphereGeometry(0.335, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.set(0, 2.55, -0.02);
      bodyGroup.add(hair);

      // Articulated Arms
      const armGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22);
      const handGeo = new THREE.SphereGeometry(isGk ? 0.14 : 0.1, 8, 8);

      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-0.54, 2.08, 0);
      const leftArmMesh = new THREE.Mesh(armGeo, skinMat);
      leftArmMesh.position.y = -0.32;
      const leftSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.26), kitMat);
      leftSleeve.position.y = -0.12;
      const leftHand = new THREE.Mesh(handGeo, isGk ? gloveMat : skinMat);
      leftHand.position.y = -0.7;
      leftArmPivot.add(leftArmMesh, leftSleeve, leftHand);
      bodyGroup.add(leftArmPivot);

      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.54, 2.08, 0);
      const rightArmMesh = new THREE.Mesh(armGeo, skinMat);
      rightArmMesh.position.y = -0.32;
      const rightSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.26), kitMat);
      rightSleeve.position.y = -0.12;
      const rightHand = new THREE.Mesh(handGeo, isGk ? gloveMat : skinMat);
      rightHand.position.y = -0.7;
      rightArmPivot.add(rightArmMesh, rightSleeve, rightHand);
      bodyGroup.add(rightArmPivot);

      // Articulated Legs + Socks + Boots
      const legGeo = new THREE.BoxGeometry(0.25, 0.54, 0.26);
      const sockGeo = new THREE.BoxGeometry(0.22, 0.44, 0.24);
      const bootGeo = new THREE.BoxGeometry(0.25, 0.18, 0.42);

      const leftLegPivot = new THREE.Group();
      leftLegPivot.position.set(-0.2, 0.96, 0);
      const leftThigh = new THREE.Mesh(legGeo, skinMat);
      leftThigh.position.y = -0.25;
      const leftSock = new THREE.Mesh(sockGeo, trimMat);
      leftSock.position.y = -0.66;
      const leftBoot = new THREE.Mesh(bootGeo, bootMat);
      leftBoot.position.set(0, -0.88, 0.08);
      leftBoot.castShadow = !this.isSoftwareGl;
      leftLegPivot.add(leftThigh, leftSock, leftBoot);
      bodyGroup.add(leftLegPivot);

      const rightLegPivot = new THREE.Group();
      rightLegPivot.position.set(0.2, 0.96, 0);
      const rightThigh = new THREE.Mesh(legGeo, skinMat);
      rightThigh.position.y = -0.25;
      const rightSock = new THREE.Mesh(sockGeo, trimMat);
      rightSock.position.y = -0.66;
      const rightBoot = new THREE.Mesh(bootGeo, bootMat);
      rightBoot.position.set(0, -0.88, 0.08);
      rightBoot.castShadow = !this.isSoftwareGl;
      rightLegPivot.add(rightThigh, rightSock, rightBoot);
      bodyGroup.add(rightLegPivot);

      // Ground contact shadow + active ring
      const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.02;
      root.add(shadowDisc);

      const selectionRing = new THREE.Mesh(ringGeo, p.team === 'home' ? ringMatHome : ringMatAway);
      selectionRing.rotation.x = -Math.PI / 2;
      selectionRing.position.y = 0.04;
      selectionRing.visible = false;
      root.add(selectionRing);

      this.scene.add(root);
      this.playerRigs.set(p.id, {
        root,
        bodyGroup,
        torso,
        stripe,
        shorts,
        head,
        leftArmPivot,
        rightArmPivot,
        leftLegPivot,
        rightLegPivot,
        leftSock,
        rightSock,
        shadowDisc,
        selectionRing,
        stridePhase: (p.id * 1.1) % (Math.PI * 2),
        kickImpulse: 0,
        prevBallOwned: false,
      });

      this.disposables.push(
        kitMat,
        trimMat,
        shortsMat,
        skinMat,
        hairMat,
        bootMat,
        gloveMat,
        shortsGeo,
        torsoGeo,
        stripeGeo,
        headGeo,
        hairGeo,
        armGeo,
        handGeo,
        legGeo,
        sockGeo,
        bootGeo
      );
    }
  }

  public renderFrame(snap: MatchSnapshot, mySide: TeamSide, dt: number) {
    if (this.disposed || this.contextLost) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.animTime += safeDt;

    this.ensurePlayersBuilt(snap);

    // 1. Update ball in 3D space
    const bx = toWorldX(snap.ball.x);
    const bz = toWorldZ(snap.ball.y);
    const by = 0.46 + toWorldY(snap.ball.z);

    this.ballGroup.position.set(bx, by, bz);
    const bSpeed = Math.hypot(snap.ball.vx, snap.ball.vy);
    if (bSpeed > 4) {
      this.ballMesh.rotation.x += (snap.ball.vy * SCALE_Z * safeDt) / 0.46;
      this.ballMesh.rotation.z -= (snap.ball.vx * SCALE_X * safeDt) / 0.46;
    }
    const shadowScale = Math.max(0.42, 1 - toWorldY(snap.ball.z) * 0.08);
    this.ballShadow.position.set(bx, 0.03, bz);
    this.ballShadow.scale.setScalar(shadowScale);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 0.55 - toWorldY(snap.ball.z) * 0.04);

    // 2. Update 3D articulated footballers
    const activeId = mySide === 'home' ? snap.homeControlledId : snap.awayControlledId;
    for (const p of snap.players) {
      const rig = this.playerRigs.get(p.id);
      if (!rig) continue;

      const wx = toWorldX(p.x);
      const wz = toWorldZ(p.y);
      rig.root.position.set(wx, 0, wz);

      // Facing rotation (simulation angle: 0 = +X, PI/2 = +Z) -> in Three.js model faces +Z when rotY=0
      const targetYaw = Math.atan2(Math.cos(p.angle), Math.sin(p.angle));
      rig.bodyGroup.rotation.y = targetYaw;

      if (rig.prevBallOwned && !p.hasBall) {
        rig.kickImpulse = 0.34;
      }
      rig.prevBallOwned = p.hasBall;
      rig.kickImpulse = Math.max(0, rig.kickImpulse - safeDt);

      const speed = Math.hypot(p.vx, p.vy);
      if (p.tackleTimer > 0) {
        // Slide tackle animation!
        rig.bodyGroup.rotation.x = -1.12;
        rig.bodyGroup.position.y = 0.35;
        rig.leftLegPivot.rotation.x = 0.95;
        rig.rightLegPivot.rotation.x = -0.3;
        rig.leftArmPivot.rotation.x = -0.8;
        rig.rightArmPivot.rotation.x = 0.7;
      } else if (rig.kickImpulse > 0) {
        // Kicking follow-through
        const k = rig.kickImpulse / 0.34;
        rig.bodyGroup.rotation.x = -0.14 * k;
        rig.bodyGroup.position.y = 0.06 * k;
        rig.rightLegPivot.rotation.x = -1.25 * Math.sin(k * Math.PI);
        rig.leftLegPivot.rotation.x = 0.25 * k;
        rig.leftArmPivot.rotation.x = -0.7 * k;
        rig.rightArmPivot.rotation.x = 0.55 * k;
      } else if (speed > 12) {
        // Smooth athletic running stride
        const norm = Math.min(1.45, speed / 185);
        rig.stridePhase += safeDt * (6.2 + norm * 6.5);
        const swing = Math.sin(rig.stridePhase) * 0.82 * Math.min(1.15, norm);
        rig.leftLegPivot.rotation.x = swing;
        rig.rightLegPivot.rotation.x = -swing;
        rig.leftArmPivot.rotation.x = -swing * 0.85;
        rig.rightArmPivot.rotation.x = swing * 0.85;
        rig.leftArmPivot.rotation.z = -0.16;
        rig.rightArmPivot.rotation.z = 0.16;
        rig.bodyGroup.rotation.x = 0.15 * norm;
        rig.bodyGroup.position.y = Math.abs(Math.sin(rig.stridePhase)) * 0.1;
      } else {
        // Ready idle stance (GK wider arms)
        rig.leftLegPivot.rotation.x *= 0.75;
        rig.rightLegPivot.rotation.x *= 0.75;
        rig.leftArmPivot.rotation.x *= 0.75;
        rig.rightArmPivot.rotation.x *= 0.75;
        rig.leftArmPivot.rotation.z = p.role === 'GK' ? -0.45 : -0.14;
        rig.rightArmPivot.rotation.z = p.role === 'GK' ? 0.45 : 0.14;
        rig.bodyGroup.rotation.x *= 0.75;
        rig.bodyGroup.position.y = Math.sin(this.animTime * 2.5 + p.id) * 0.025;
      }

      const isActive = p.id === activeId;
      rig.selectionRing.visible = isActive || p.hasBall;
      if (rig.selectionRing.visible) {
        const pulse = 1 + Math.sin(this.animTime * 6) * 0.06;
        rig.selectionRing.scale.setScalar(pulse);
      }
    }

    // 3. Subtle net ripple & crowd excitement during goals
    if (this.crowdMesh) {
      this.crowdMesh.position.y = snap.phase === 'goal' ? Math.abs(Math.sin(this.animTime * 11)) * 0.45 : 0;
    }
    for (const net of this.goalNets) {
      net.scale.x = snap.phase === 'goal' ? 1 + Math.sin(this.animTime * 24) * 0.04 : 1;
    }

    // 4. Smooth DLS Broadcast Camera tracking
    const targetX = bx * 0.68;
    const targetLookZ = bz * 0.52 - 1.5;
    const nearGoalBoost = Math.max(0, (Math.abs(bx) - 24) / 28);
    _camGoal.set(bx * 0.64, 17.6 - nearGoalBoost * 1.4, bz * 0.44 + 41.5 - nearGoalBoost * 2.8);
    _lookTarget.set(targetX, 1.1, targetLookZ);

    const lambda = 5.4;
    this.camX = THREE.MathUtils.damp(this.camX, _camGoal.x, lambda, safeDt);
    this.camY = THREE.MathUtils.damp(this.camY, _camGoal.y, lambda, safeDt);
    this.camZ = THREE.MathUtils.damp(this.camZ, _camGoal.z, lambda, safeDt);
    this.lookX = THREE.MathUtils.damp(this.lookX, _lookTarget.x, lambda * 1.2, safeDt);
    this.lookZ = THREE.MathUtils.damp(this.lookZ, _lookTarget.z, lambda * 1.2, safeDt);

    this.camera.position.set(this.camX, this.camY, this.camZ);
    this.camera.lookAt(this.lookX, 1.1, this.lookZ);

    this.renderer.render(this.scene, this.camera);

    // 5. Crisp 2D projected nameplates, green triangle cursor, shot power & goal banner
    this.renderProjectedOverlay(snap, activeId, safeDt);
  }

  private renderProjectedOverlay(snap: MatchSnapshot, activeId: number, dt: number) {
    const canvas = this.overlayCanvas;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const tw = Math.max(1, Math.round(rect.width * dpr));
    const th = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const w = rect.width;
    const h = rect.height;

    const projectHead = (p: PlayerEntity, yHeight: number): { sx: number; sy: number } | null => {
      _projVec.set(toWorldX(p.x), yHeight, toWorldZ(p.y));
      _projVec.project(this.camera);
      if (_projVec.z > 1) return null;
      return {
        sx: (_projVec.x * 0.5 + 0.5) * w,
        sy: (-_projVec.y * 0.5 + 0.5) * h,
      };
    };

    // Draw player names & green DLS arrow above controlled / ball-carrying footballers
    for (const p of snap.players) {
      const isActive = p.id === activeId;
      if (!isActive && !p.hasBall) continue;
      const head = projectHead(p, 3.3);
      if (!head) continue;

      const club = p.team === 'home' ? snap.homeClub : snap.awayClub;
      const starName = club.stars?.[p.id % 6] || `#${p.number}`;

      // Green / Red triangle indicator (DLS style!)
      const arrowColor = isActive ? '#22C55E' : '#EF4444';
      ctx.fillStyle = arrowColor;
      ctx.beginPath();
      ctx.moveTo(head.sx, head.sy);
      ctx.lineTo(head.sx - 6, head.sy - 9);
      ctx.lineTo(head.sx + 6, head.sy - 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(7, 19, 36, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Player Surname Nameplate
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(7, 19, 36, 0.72)';
      const twText = ctx.measureText(starName).width;
      ctx.fillRect(head.sx - twText / 2 - 5, head.sy - 26, twText + 10, 15);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(starName, head.sx, head.sy - 13);

      // Shot Power Charge Meter under active player when shooting
      if (isActive && p.chargeTime > 0.04) {
        const feet = projectHead(p, 0.15);
        if (feet) {
          const barW = 42;
          ctx.fillStyle = 'rgba(7, 19, 36, 0.85)';
          ctx.fillRect(feet.sx - barW / 2, feet.sy + 6, barW, 6);
          ctx.fillStyle = p.chargeTime > 0.78 ? '#EF4444' : '#FACC15';
          ctx.fillRect(feet.sx - barW / 2 + 1, feet.sy + 7, (barW - 2) * p.chargeTime, 4);
        }
      }
    }

    // Goal Confetti particles
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 280 * dt;
      c.life -= dt;
      if (c.life <= 0) {
        this.confetti.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, c.life * 1.4);
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x, c.y, c.size, c.size * 0.6);
    }
    ctx.globalAlpha = 1;

    // Broadcast Phase Banners (KICK OFF / GOAL! / HALF TIME)
    if (snap.phase === 'goal' && snap.scorerTeam) {
      const scClub = snap.scorerTeam === 'home' ? snap.homeClub : snap.awayClub;
      ctx.fillStyle = 'rgba(7, 19, 36, 0.84)';
      ctx.fillRect(w / 2 - 170, h * 0.18, 340, 74);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2;
      ctx.strokeRect(w / 2 - 170, h * 0.18, 340, 74);

      ctx.fillStyle = '#FACC15';
      ctx.font = '800 34px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GOAL!', w / 2, h * 0.18 + 27);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${scClub.clubName} #${snap.scorerNumber || 9}`, w / 2, h * 0.18 + 54);
    } else if (snap.phase === 'halftime') {
      ctx.fillStyle = 'rgba(7, 19, 36, 0.84)';
      ctx.fillRect(w / 2 - 130, h * 0.18, 260, 56);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(w / 2 - 130, h * 0.18, 260, 56);
      ctx.fillStyle = '#FACC15';
      ctx.font = '800 28px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HALF TIME', w / 2, h * 0.18 + 28);
    } else if (snap.phase === 'kickoff') {
      ctx.fillStyle = 'rgba(7, 19, 36, 0.78)';
      ctx.fillRect(w / 2 - 110, h * 0.18, 220, 46);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 24px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KICK OFF', w / 2, h * 0.18 + 23);
    }

    ctx.restore();
  }

  public dispose() {
    this.disposed = true;
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.playerRigs.clear();
    this.renderer.dispose();
  }
}
