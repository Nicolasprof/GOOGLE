import React, {
  useState,
  useEffect,
  useRef,
  type ChangeEvent,
  type MouseEvent,
} from 'react';
import {
  Trash2,
  Upload,
  Crosshair,
  Users,
  AlertCircle,
  Download,
  ArrowLeftRight,
  FileUp,
} from 'lucide-react';

// --- CONFIGURAÇÕES E CONSTANTES DE ESTILO ---
const STORAGE_KEY = 'pdf_walkers_v6_final';

const COLORS = {
  sky: '#87CEEB',
  road: '#2A2A2A',
  sidewalk: '#999999',
  ground: '#3b3b3b',
  textBg: 'rgba(0, 0, 0, 0.8)',
  text: '#FFFFFF',
};

const SKIN_TONES = ['#FFDCB1', '#E0AC69', '#8D5524', '#C68642', '#F1C27D', '#FFAD60'];
const HAIR_COLORS = ['#000000', '#4A321F', '#B55239', '#E6CEA0', '#555555', '#F0E68C'];

type Gender = 'male' | 'female';
type HairStyle =
  | 'bald'
  | 'short'
  | 'spikey'
  | 'parted'
  | 'long'
  | 'ponytail'
  | 'bob'
  | 'afro';
type Accessory = 'none' | 'glasses' | 'beard' | 'necklace';

interface Walker {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  accessory: Accessory;
  heightMod: number;
  widthMod: number;
  scale: number;
  walkingFrame: number;
  targetX: number;
  state: 'idle' | 'walking';
}

type ParticleType = 'bone' | 'blood' | 'smoke';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  type: ParticleType;
  rotation: number;
  rotSpeed: number;
  scale: number;
}

interface Camera {
  x: number;
  targetX: number;
}

interface MousePos {
  x: number;
  y: number;
}

const randomHueColor = (sat = 65, light = 45): string => {
  const h = Math.floor(Math.random() * 360);
  return `hsl(${h} ${sat}% ${light}%)`;
};

// --- HELPER: DETECÇÃO DE GÊNERO ---
const detectGender = (filename: string): Gender => {
  const clean = filename
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const maleKeywords = [
    'homem',
    'man',
    'male',
    'menino',
    'boy',
    'pai',
    'sr',
    'mr',
    'senhor',
    'dr',
    'joao',
    'pedro',
    'carlos',
    'lucas',
    'gabriel',
    'paulo',
    'matheus',
    'felipe',
    'bruno',
    'rodrigo',
    'gustavo',
    'andre',
    'marcos',
    'rafael',
    'daniel',
    'marcelo',
    'eduardo',
    'guilherme',
    'leandro',
    'tiago',
    'ricardo',
    'luciano',
    'jorge',
    'fernando',
    'fabio',
    'leonardo',
    'alexandre',
    'caio',
    'vitor',
    'thiago',
    'avo',
    'avô',
    'tio',
    'filho',
    'neto',
    'sobrinho',
    'marido',
    'namorado',
  ];

  const femaleKeywords = [
    'mulher',
    'woman',
    'female',
    'menina',
    'girl',
    'mae',
    'mãe',
    'sra',
    'mrs',
    'ms',
    'senhora',
    'dra',
    'maria',
    'ana',
    'julia',
    'clara',
    'fernanda',
    'patricia',
    'aline',
    'sandra',
    'camila',
    'amanda',
    'bruna',
    'jessica',
    'leticia',
    'beatriz',
    'larissa',
    'mariana',
    'vanessa',
    'carol',
    'caroline',
    'carolina',
    'dani',
    'daniela',
    'gabriela',
    'renata',
    'avó',
    'avo',
    'tia',
    'filha',
    'neta',
    'sobrinha',
    'esposa',
    'namorada',
  ];

  if (maleKeywords.some((k) => clean.includes(k))) return 'male';
  if (femaleKeywords.some((k) => clean.includes(k))) return 'female';

  return Math.random() > 0.5 ? 'male' : 'female';
};

const getRandomHair = (gender: Gender): HairStyle => {
  if (gender === 'male') {
    const styles: HairStyle[] = ['bald', 'short', 'spikey', 'parted', 'afro'];
    return styles[Math.floor(Math.random() * styles.length)];
  }
  const styles: HairStyle[] = ['long', 'ponytail', 'bob', 'afro', 'short'];
  return styles[Math.floor(Math.random() * styles.length)];
};

const getRandomAccessory = (gender: Gender): Accessory => {
  const chance = Math.random();
  if (chance > 0.7) {
    if (gender === 'male') {
      return Math.random() > 0.5 ? 'beard' : 'glasses';
    }
    return Math.random() > 0.5 ? 'necklace' : 'glasses';
  }
  return 'none';
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const requestRef = useRef<number>();
  const walkersRef = useRef<Walker[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const mouseRef = useRef<MousePos>({ x: 0, y: 0 });
  const cameraRef = useRef<Camera>({ x: 0, targetX: 0 });
  const keysRef = useRef<Record<string, boolean>>({});
  const shakeRef = useRef(0);
  const bloodOverlayRef = useRef(0);

  const [count, setCount] = useState(0);
  const [mode, setMode] = useState<'view' | 'aim'>('view');

  const saveGame = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(walkersRef.current));
    setCount(walkersRef.current.length);
  };

  const createExplosion = (x: number, y: number) => {
    // Ossos
    for (let i = 0; i < 24; i++) {
      particlesRef.current.push({
        x,
        y: y - 50,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 1) * 25 - 10,
        life: 1.6,
        type: 'bone',
        rotation: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.4,
        scale: 0.8 + Math.random() * 0.6,
      });
    }
    // Sangue
    for (let i = 0; i < 90; i++) {
      particlesRef.current.push({
        x,
        y: y - 40,
        vx: (Math.random() - 0.5) * 22,
        vy: (Math.random() - 0.5) * 20,
        life: 1.2 + Math.random() * 0.6,
        type: 'blood',
        rotation: 0,
        rotSpeed: 0,
        scale: 1 + Math.random() * 2.5,
      });
    }
    // Fumaça
    for (let i = 0; i < 14; i++) {
      particlesRef.current.push({
        x,
        y: y - 60,
        vx: (Math.random() - 0.5) * 10,
        vy: -5 - Math.random() * 6,
        life: 2.0,
        type: 'smoke',
        rotation: Math.random() * Math.PI,
        rotSpeed: 0.08,
        scale: 2 + Math.random() * 3.5,
      });
    }

    shakeRef.current = 30;
    bloodOverlayRef.current = 0.7;
  };

  const downloadJSON = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(walkersRef.current, null, 2));
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', 'cidade_dos_pdfs.json');
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleJsonUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            if (
              window.confirm(
                'Você quer SUBSTITUIR a cidade atual pelo backup? (Cancelar = APENAS ADICIONAR)',
              )
            ) {
              walkersRef.current = parsed;
            } else {
              const newWalkers = parsed.map((w: Walker) => ({
                ...w,
                id: crypto.randomUUID(),
              }));
              walkersRef.current = [...walkersRef.current, ...newWalkers];
            }
            setCount(walkersRef.current.length);
            saveGame();
          } else {
            alert('Arquivo JSON inválido!');
          }
        } catch (err) {
          console.error(err);
          alert('Erro ao ler JSON. Verifique o formato.');
        }
      };
      reader.readAsText(file);
    }
    event.target.value = '';
  };

  const handleFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      const spawnXStart = Math.max(200, cameraRef.current.x + 400);
      const newWalkers: Walker[] = [];
      Array.from(files).forEach((file, i) => {
        const gender = detectGender(file.name);
        newWalkers.push({
          id: crypto.randomUUID(),
          name: file.name,
          x: spawnXStart + i * 140,
          y: 420 + Math.random() * 40,
          vx: 0,
          vy: 0,
          color: randomHueColor(65, 50),
          gender,
          skinColor: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
          hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
          hairStyle: getRandomHair(gender),
          accessory: getRandomAccessory(gender),
          heightMod: 0.9 + Math.random() * 0.2,
          widthMod: 0.9 + Math.random() * 0.2,
          scale: 1,
          walkingFrame: Math.random() * 10,
          targetX: spawnXStart + i * 140,
          state: 'walking',
        });
      });

      walkersRef.current = [...walkersRef.current, ...newWalkers];
      saveGame();
    }

    event.target.value = '';
  };

  const clearAll = () => {
    if (window.confirm('Resetar cidade inteira?')) {
      walkersRef.current = [];
      cameraRef.current = { x: 0, targetX: 0 };
      particlesRef.current = [];
      saveGame();
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    mouseRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleCanvasClick = () => {
    if (mode !== 'aim') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const worldMx = mouseRef.current.x + cameraRef.current.x;
    const worldMy = mouseRef.current.y;

    let hitIndex = -1;
    for (let i = walkersRef.current.length - 1; i >= 0; i--) {
      const w = walkersRef.current[i];
      if (
        worldMx >= w.x - 45 &&
        worldMx <= w.x + 45 &&
        worldMy >= w.y - 130 &&
        worldMy <= w.y + 20
      ) {
        hitIndex = i;
        break;
      }
    }

    if (hitIndex !== -1) {
      const target = walkersRef.current[hitIndex];
      createExplosion(target.x, target.y);
      walkersRef.current.splice(hitIndex, 1);
      saveGame();
    }
  };

  const drawWalker = (ctx: CanvasRenderingContext2D, w: Walker, mode: 'view' | 'aim') => {
    ctx.save();
    ctx.translate(w.x, w.y);

    const sway = Math.sin(w.walkingFrame) * 5;
    const bounce = Math.abs(Math.sin(w.walkingFrame)) * 4;
    const baseScale = 0.9 + (w.y / 900) * 0.4;
    ctx.scale(baseScale * w.widthMod, baseScale * w.heightMod);

    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(sway * 0.01);

    // Pernas
    ctx.fillStyle = '#1a1a1a';
    const legLY = Math.sin(w.walkingFrame) > 0 ? -bounce : 0;
    const legRY = Math.sin(w.walkingFrame) < 0 ? -bounce : 0;
    ctx.fillRect(-10, -28 + legLY, 8, 28);
    ctx.fillRect(2, -28 + legRY, 8, 28);

    // Sapatos
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(-6, 2 + legLY, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6, 2 + legRY, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Roupa / Corpo
    if (w.gender === 'male') {
      ctx.fillStyle = w.color;
      ctx.fillRect(-16, -60 - bounce, 32, 34);

      // Gravata ou botões
      if (w.hairColor === '#000000') {
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(0, -60 - bounce);
        ctx.lineTo(-3, -38 - bounce);
        ctx.lineTo(3, -38 - bounce);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(-1, -60 - bounce, 2, 32);
      }
    } else {
      ctx.fillStyle = w.color;
      ctx.beginPath();
      ctx.moveTo(-12, -60 - bounce);
      ctx.lineTo(12, -60 - bounce);
      ctx.lineTo(22, -22 - bounce);
      ctx.lineTo(-22, -22 - bounce);
      ctx.closePath();
      ctx.fill();

      if (w.accessory === 'necklace') {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -58 - bounce, 9, 0, Math.PI);
        ctx.stroke();
      }
    }

    // Braços
    ctx.strokeStyle = w.gender === 'male' ? w.color : w.skinColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    const armSway = Math.sin(w.walkingFrame) * 10;
    ctx.beginPath();
    ctx.moveTo(-16, -54 - bounce);
    ctx.lineTo(-22, -34 - bounce + armSway);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(16, -54 - bounce);
    ctx.lineTo(22, -34 - bounce - armSway);
    ctx.stroke();

    // Mãos
    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.arc(-22, -34 - bounce + armSway, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(22, -34 - bounce - armSway, 4, 0, Math.PI * 2);
    ctx.fill();

    // Cabeça
    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.arc(0, -72 - bounce, 16, 0, Math.PI * 2);
    ctx.fill();

    // Barba
    if (w.accessory === 'beard') {
      ctx.fillStyle = w.hairColor;
      ctx.beginPath();
      ctx.arc(0, -66 - bounce, 16, 0, Math.PI);
      ctx.fill();
    }

    // Rosto
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = '#222';

    // Olhos grandes estilo cartoon
    if (w.accessory === 'glasses') {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-6, -75 - bounce, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6, -75 - bounce, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2, -75 - bounce);
      ctx.lineTo(2, -75 - bounce);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(-6, -75 - bounce, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(6, -75 - bounce, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boca
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.6;
    if (mode !== 'aim') {
      ctx.beginPath();
      ctx.arc(0, -68 - bounce, 5, 0, Math.PI, false);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, -68 - bounce, 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Cabelo
    ctx.fillStyle = w.hairColor;
    const hy = -78 - bounce;
    switch (w.hairStyle) {
      case 'bald':
        ctx.beginPath();
        ctx.arc(-14, hy + 8, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(14, hy + 8, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'spikey':
        ctx.beginPath();
        ctx.moveTo(-14, hy + 4);
        ctx.lineTo(-6, hy - 10);
        ctx.lineTo(0, hy + 4);
        ctx.lineTo(6, hy - 10);
        ctx.lineTo(14, hy + 4);
        ctx.closePath();
        ctx.fill();
        break;
      case 'afro':
        ctx.beginPath();
        ctx.arc(0, hy, 20, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'parted':
        ctx.beginPath();
        ctx.arc(0, hy + 2, 16, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#1f2937';
        ctx.beginPath();
        ctx.moveTo(0, hy - 4);
        ctx.lineTo(10, hy + 6);
        ctx.stroke();
        break;
      case 'long':
        ctx.beginPath();
        ctx.arc(0, hy + 2, 16, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-18, hy + 2, 36, 40);
        break;
      case 'ponytail':
        ctx.beginPath();
        ctx.arc(0, hy + 2, 16, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(14, hy + 10, 6, 12, 0.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'bob':
        ctx.beginPath();
        ctx.arc(0, hy + 2, 16, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-18, hy + 2, 36, 24);
        break;
      case 'short':
      default:
        ctx.beginPath();
        ctx.arc(0, hy + 2, 16, Math.PI, 0);
        ctx.fill();
        break;
    }

    // Nome COMPLETO do PDF na cabeça
    const text = w.name;
    ctx.font = 'bold 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const metrics = ctx.measureText(text);
    const padding = 10;
    const tw = metrics.width + padding * 2;

    ctx.fillStyle = COLORS.textBg;
    const boxY = -108 - bounce;
    const boxH = 22;
    const radius = 8;

    const left = -tw / 2;
    const top = boxY;
    const right = tw / 2;
    const bottom = boxY + boxH;

    ctx.beginPath();
    ctx.moveTo(left + radius, top);
    ctx.lineTo(right - radius, top);
    ctx.quadraticCurveTo(right, top, right, top + radius);
    ctx.lineTo(right, bottom - radius);
    ctx.quadraticCurveTo(right, bottom, right - radius, bottom);
    ctx.lineTo(left + radius, bottom);
    ctx.quadraticCurveTo(left, bottom, left, bottom - radius);
    ctx.lineTo(left, top + radius);
    ctx.quadraticCurveTo(left, top, left + radius, top);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.text;
    ctx.fillText(text, 0, boxY + 15);

    ctx.restore();
  };

  const gameLoop = () => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) {
      requestRef.current = requestAnimationFrame(gameLoop);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      requestRef.current = requestAnimationFrame(gameLoop);
      return;
    }

    const width = container.clientWidth;
    const height = container.clientHeight;

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const W = canvas.width;
    const H = canvas.height;

    const worldWidth = Math.max(W, walkersRef.current.length * 140 + 1200);

    // Atualiza câmera por teclado / roda
    if (keysRef.current['ArrowRight'] || keysRef.current['KeyD']) {
      cameraRef.current.targetX += 20;
    }
    if (keysRef.current['ArrowLeft'] || keysRef.current['KeyA']) {
      cameraRef.current.targetX -= 20;
    }

    cameraRef.current.targetX = clamp(cameraRef.current.targetX, 0, worldWidth - W);
    cameraRef.current.x += (cameraRef.current.targetX - cameraRef.current.x) * 0.08;

    // Atualiza tremor e overlay
    if (shakeRef.current > 0) {
      shakeRef.current = Math.max(0, shakeRef.current - 1);
    }
    if (bloodOverlayRef.current > 0) {
      bloodOverlayRef.current = Math.max(0, bloodOverlayRef.current - 0.02);
    }

    const camX = cameraRef.current.x;
    const shakeX = (Math.random() - 0.5) * shakeRef.current;
    const shakeY = (Math.random() - 0.5) * shakeRef.current;

    // Fundo
    ctx.save();
    ctx.translate(-camX + shakeX, shakeY);

    const groundY = H * 0.6;

    // Céu gradiente suave
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, '#38bdf8');
    skyGrad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(camX - 200, 0, W + 400, groundY);

    // Cidade ao fundo (prédios simples)
    const buildingWidth = 220;
    const startBuilding = Math.floor(camX / buildingWidth) - 3;
    const endBuilding = Math.floor((camX + W) / buildingWidth) + 3;
    for (let i = startBuilding; i <= endBuilding; i++) {
      const bx = i * buildingWidth;
      const seed = Math.sin(i * 999);
      const bHeight = 260 + Math.abs(seed) * 260;
      const baseY = groundY + 40;
      const hue = (i * 47) % 360;
      ctx.fillStyle = `hsl(${hue} 30% 45%)`;
      ctx.fillRect(bx, baseY - bHeight, buildingWidth - 40, bHeight);

      // janelas
      ctx.fillStyle = seed > 0.1 ? '#fef9c3' : '#1f2937';
      for (let wy = baseY - bHeight + 30; wy < baseY - 10; wy += 50) {
        if (Math.sin(wy * i) > -0.3) {
          ctx.fillRect(bx + 30, wy, 32, 24);
          ctx.fillRect(bx + buildingWidth - 90, wy, 32, 24);
        }
      }
    }

    // Rua
    ctx.fillStyle = COLORS.road;
    ctx.fillRect(camX - 200, groundY, W + 400, H - groundY + 100);
    ctx.fillStyle = '#facc15';
    ctx.globalAlpha = 0.8;
    const dashStart = Math.floor(camX / 180) * 180;
    for (let dash = dashStart; dash < camX + W + 200; dash += 180) {
      ctx.fillRect(dash, groundY + 70, 90, 8);
    }
    ctx.globalAlpha = 1;

    // Calçada
    const sidewalkTop = groundY + 100;
    ctx.fillStyle = COLORS.sidewalk;
    ctx.fillRect(camX - 200, sidewalkTop, W + 400, H - sidewalkTop + 80);
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const tileStart = Math.floor(camX / 90) * 90;
    for (let t = tileStart; t < camX + W + 180; t += 90) {
      ctx.moveTo(t, sidewalkTop);
      ctx.lineTo(t, H + 40);
    }
    ctx.stroke();

    // Caminhada
    const walkTop = sidewalkTop + 8;
    const walkBottom = H - 30;

    // Atualiza walkers
    walkersRef.current.forEach((w, i) => {
      // chance de mudar de alvo
      if (Math.random() < 0.004) {
        const dir = Math.random() > 0.5 ? 1 : -1;
        const distance = 260 + Math.random() * 680;
        w.targetX = w.x + dir * distance;
        w.state = 'walking';
      }

      if (w.state === 'walking') {
        const dx = w.targetX - w.x;
        if (Math.abs(dx) > 6) {
          w.vx += Math.sign(dx) * 0.09;
        } else {
          w.vx *= 0.7;
          if (Math.abs(w.vx) < 0.05) w.state = 'idle';
        }
      }

      // movimento vertical leve
      if (Math.random() < 0.02) {
        w.vy += (Math.random() - 0.5) * 0.4;
      }

      w.vx = clamp(w.vx, -2.6, 2.6);
      w.vy = clamp(w.vy, -1, 1);

      w.x += w.vx;
      w.y += w.vy;

      const laneBase = walkTop + ((i % 4) * (walkBottom - walkTop)) / 4;
      const desiredY = clamp(laneBase, walkTop + 5, walkBottom - 5);
      w.y += (desiredY - w.y) * 0.08;

      if (w.x < 80) {
        w.x = 80;
        w.vx *= -0.6;
        w.targetX = w.x + 300;
      }
      if (w.x > worldWidth - 80) {
        w.x = worldWidth - 80;
        w.vx *= -0.6;
        w.targetX = w.x - 300;
      }

      if (w.y < walkTop) {
        w.y = walkTop;
        w.vy *= -0.6;
      }
      if (w.y > walkBottom) {
        w.y = walkBottom;
        w.vy *= -0.6;
      }

      for (let j = i + 1; j < walkersRef.current.length; j++) {
        const other = walkersRef.current[j];
        const dx = other.x - w.x;
        const dy = other.y - w.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < 2800) {
          const dist = Math.sqrt(distSq) || 1;
          const overlap = (55 - dist) / dist;
          const fx = dx * overlap * 0.04;
          const fy = dy * overlap * 0.04;
          w.vx -= fx;
          w.vy -= fy;
          other.vx += fx;
          other.vy += fy;
        }
      }

      if (Math.abs(w.vx) > 0.05 || Math.abs(w.vy) > 0.05) {
        w.walkingFrame += 0.25;
      }
    });

    // Desenha walkers na frente da calçada
    walkersRef.current.forEach((w) => {
      if (w.x > camX - 120 && w.x < camX + W + 120) {
        drawWalker(ctx, w, mode);
      }
    });

    // Partículas
    particlesRef.current.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.5;
      p.life -= 0.015;
      p.rotation += p.rotSpeed;

      if (p.y > H - 10) {
        p.y = H - 10;
        p.vy *= -0.4;
        p.vx *= 0.8;
      }

      if (p.life > 0 && p.x > camX - 200 && p.x < camX + W + 200) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(p.scale, p.scale);

        if (p.type === 'bone') {
          ctx.fillStyle = '#e5e7eb';
          ctx.beginPath();
          ctx.moveTo(-6, -2);
          ctx.lineTo(6, -2);
          ctx.lineTo(6, 2);
          ctx.lineTo(-6, 2);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.arc(-7, -3, 3, 0, Math.PI * 2);
          ctx.arc(-7, 3, 3, 0, Math.PI * 2);
          ctx.arc(7, -3, 3, 0, Math.PI * 2);
          ctx.arc(7, 3, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.type === 'smoke') {
          ctx.fillStyle = `rgba(107,114,128, ${p.life * 0.4})`;
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(185, 28, 28, ${p.life})`;
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    });
    particlesRef.current = particlesRef.current.filter((p) => p.life > 0);

    ctx.restore();

    // Overlay de sangue na tela
    if (bloodOverlayRef.current > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(185, 28, 28, ${bloodOverlayRef.current * 0.5})`;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(127, 29, 29, ${bloodOverlayRef.current})`;
      ctx.beginPath();
      ctx.arc(W * 0.2, H * 0.3, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W * 0.8, H * 0.65, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.5, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  };

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Walker[];
        if (Array.isArray(parsed)) {
          walkersRef.current = parsed.map((w) => ({
            ...w,
            targetX: w.targetX ?? w.x,
            state: w.state ?? 'walking',
            skinColor: w.skinColor ?? SKIN_TONES[0],
            hairStyle: w.hairStyle ?? 'short',
            accessory: w.accessory ?? 'none',
            hairColor: w.hairColor ?? '#000000',
            heightMod: w.heightMod ?? 1,
            widthMod: w.widthMod ?? 1,
            walkingFrame: w.walkingFrame ?? Math.random() * 10,
          }));
          setCount(walkersRef.current.length);
        }
      } catch (e) {
        console.error('Erro ao carregar save', e);
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      cameraRef.current.targetX += e.deltaY;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('wheel', handleWheel, { passive: false });

    requestRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('wheel', handleWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="flex flex-col h-screen w-full bg-slate-900 font-sans text-white overflow-hidden"
    >
      {/* HUD Superior */}
      <div className="absolute top-0 left-0 w-full p-4 z-20 pointer-events-none flex justify-between items-start">
        <div className="flex flex-col gap-2 pointer-events-auto">
          <div className="bg-black/70 backdrop-blur-md p-3 rounded-xl border border-white/10 shadow-xl flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Users size={20} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-bold uppercase">HABITANTES</p>
              <p className="text-xl font-bold font-mono">{count}</p>
            </div>
          </div>

          {count > 0 && (
            <div className="bg-black/50 p-2 rounded-lg text-xs text-center border border-white/5 animate-pulse flex items-center gap-2 justify-center">
              <ArrowLeftRight size={14} />
              Use as setas ou o mouse para explorar a rua infinita
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pointer-events-auto max-w-2xl">
          <label className="cursor-pointer bg-green-600 hover:bg-green-500 text-white px-4 py-3 rounded-lg font-bold flex items-center gap-2 shadow-lg active:scale-95 transition-all">
            <input
              type="file"
              multiple
              accept=".pdf"
              className="hidden"
              onChange={handleFileUpload}
            />
            <Upload size={18} />
            <span className="hidden sm:inline">Adicionar PDFs</span>
          </label>

          <button
            onClick={() => setMode((m) => (m === 'view' ? 'aim' : 'view'))}
            className={`px-4 py-3 rounded-lg font-bold flex items-center gap-2 transition-all shadow-lg active:scale-95 ${
              mode === 'aim'
                ? 'bg-red-600 ring-2 ring-white animate-pulse'
                : 'bg-slate-700 hover:bg-slate-600'
            }`}
          >
            <Crosshair size={18} />
            <span>{mode === 'aim' ? 'MODO MIRAR' : 'Bazuca'}</span>
          </button>

          <div className="h-full w-px bg-white/20 mx-1" />

          <button
            onClick={downloadJSON}
            className="bg-blue-600 hover:bg-blue-500 p-3 rounded-lg"
            title="Baixar JSON"
          >
            <Download size={18} />
          </button>

          <label
            className="cursor-pointer bg-blue-800 hover:bg-blue-700 p-3 rounded-lg flex items-center justify-center transition-colors"
            title="Carregar JSON"
          >
            <input type="file" accept=".json" className="hidden" onChange={handleJsonUpload} />
            <FileUp size={18} />
          </label>

          <button
            onClick={clearAll}
            className="bg-red-900/80 hover:bg-red-700 p-3 rounded-lg"
            title="Reset"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {/* Mensagem de Vazio */}
      {count === 0 && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none z-0 opacity-70">
          <div className="bg-black/50 p-8 rounded-3xl backdrop-blur-sm border border-white/10 max-w-md">
            <AlertCircle size={64} className="mx-auto mb-4 text-blue-300" />
            <h1 className="text-3xl font-bold mb-2">Rua Vazia</h1>
            <p className="text-gray-200">
              Faça upload de arquivos PDF para criar bonecos caminhando pela cidade.
            </p>
          </div>
        </div>
      )}

      {/* Canvas Principal */}
      <canvas
        ref={canvasRef}
        className={`w-full h-full block touch-none ${
          mode === 'aim'
            ? 'cursor-crosshair'
            : 'cursor-grab active:cursor-grabbing'
        }`}
        onMouseMove={handleMouseMove}
        onClick={handleCanvasClick}
      />
    </div>
  );
};

export default App;
