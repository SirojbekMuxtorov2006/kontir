import * as THREE from 'three';

// Procedural PBR Texture Generator (Albedo + Bump + Roughness) with caching
// Ensures rich tactile surfaces with zero external asset loading failures.

class ProceduralTextures {
  constructor() {
    this.cache = new Map();
  }

  _createCanvas(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }

  _makeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  _noise(ctx, size, intensity = 25, mono = true) {
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * intensity;
      if (mono) {
        d[i] = Math.min(255, Math.max(0, d[i] + n));
        d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
        d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
      } else {
        d[i] = Math.min(255, Math.max(0, d[i] + (Math.random() - 0.5) * intensity));
        d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + (Math.random() - 0.5) * intensity));
        d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + (Math.random() - 0.5) * intensity));
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  getMaterial(type, repeatX = 1, repeatY = 1, tint = null) {
    const key = `${type}_${repeatX}_${repeatY}_${tint || 'none'}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 256;
    const albedo = this._createCanvas(size);
    const ctx = albedo.getContext('2d');
    const bump = this._createCanvas(size);
    const bctx = bump.getContext('2d');

    let roughness = 0.8;
    let metalness = 0.05;
    let bumpScale = 0.08;

    switch (type) {
      case 'sand': {
        ctx.fillStyle = '#c8a878';
        ctx.fillRect(0, 0, size, size);
        // Wind ripples
        for (let y = 0; y < size; y += 8) {
          ctx.fillStyle = `rgba(165, 130, 82, ${0.15 + Math.sin(y * 0.2) * 0.1})`;
          ctx.fillRect(0, y, size, 3);
        }
        this._noise(ctx, size, 28);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, size, size);
        this._noise(bctx, size, 60);
        roughness = 0.92;
        bumpScale = 0.06;
        break;
      }
      case 'sandstone': {
        ctx.fillStyle = '#d4ba92';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#9a805a';
        ctx.lineWidth = 2;
        const rows = 8;
        const rh = size / rows;
        for (let r = 0; r < rows; r++) {
          const y = r * rh;
          ctx.fillStyle = r % 2 === 0 ? '#d8bf97' : '#ccb188';
          ctx.fillRect(0, y, size, rh);
          ctx.strokeRect(0, y, size, rh);
          const offset = (r % 2) * 32;
          for (let x = offset; x < size; x += 64) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + rh);
            ctx.stroke();
          }
        }
        this._noise(ctx, size, 24);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.88;
        bumpScale = 0.1;
        break;
      }
      case 'concrete': {
        ctx.fillStyle = '#7e8388';
        ctx.fillRect(0, 0, size, size);
        // Subtle panel seams
        ctx.strokeStyle = 'rgba(40,44,48,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, size - 4, size - 4);
        ctx.beginPath();
        ctx.moveTo(0, size / 2);
        ctx.lineTo(size, size / 2);
        ctx.stroke();
        // Weathering spots
        for (let i = 0; i < 30; i++) {
          ctx.fillStyle = `rgba(50,55,60,${Math.random() * 0.14})`;
          ctx.beginPath();
          ctx.arc(Math.random() * size, Math.random() * size, 6 + Math.random() * 18, 0, Math.PI * 2);
          ctx.fill();
        }
        this._noise(ctx, size, 26);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.85;
        bumpScale = 0.08;
        break;
      }
      case 'asphalt': {
        ctx.fillStyle = '#2d3035';
        ctx.fillRect(0, 0, size, size);
        this._noise(ctx, size, 34);
        // Faint road marking
        ctx.fillStyle = 'rgba(210, 185, 90, 0.22)';
        ctx.fillRect(size / 2 - 4, 0, 8, size * 0.55);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, size, size);
        this._noise(bctx, size, 75);
        roughness = 0.9;
        bumpScale = 0.07;
        break;
      }
      case 'brick': {
        ctx.fillStyle = '#6c5a52';
        ctx.fillRect(0, 0, size, size);
        const bh = 16;
        const bw = 32;
        for (let y = 0; y < size; y += bh) {
          const offset = ((y / bh) % 2) * (bw / 2);
          for (let x = -bw; x < size + bw; x += bw) {
            const shade = 115 + Math.floor(Math.random() * 45);
            ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.45)}, ${Math.floor(shade * 0.35)})`;
            ctx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
          }
        }
        this._noise(ctx, size, 20);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.88;
        bumpScale = 0.14;
        break;
      }
      case 'metal': {
        ctx.fillStyle = tint || '#4c5661';
        ctx.fillRect(0, 0, size, size);
        // Corrugated ribs
        for (let x = 0; x < size; x += 16) {
          const g = ctx.createLinearGradient(x, 0, x + 16, 0);
          g.addColorStop(0, 'rgba(0,0,0,0.28)');
          g.addColorStop(0.5, 'rgba(255,255,255,0.14)');
          g.addColorStop(1, 'rgba(0,0,0,0.28)');
          ctx.fillStyle = g;
          ctx.fillRect(x, 0, 16, size);
        }
        this._noise(ctx, size, 16);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.42;
        metalness = 0.65;
        bumpScale = 0.12;
        break;
      }
      case 'crate': {
        ctx.fillStyle = '#8b6843';
        ctx.fillRect(0, 0, size, size);
        // Planks
        for (let y = 0; y < size; y += 32) {
          ctx.fillStyle = y % 64 === 0 ? '#916e47' : '#805f3c';
          ctx.fillRect(0, y, size, 30);
          ctx.fillStyle = '#4a341e';
          ctx.fillRect(0, y + 30, size, 2);
        }
        // Frame & diagonal brace
        ctx.strokeStyle = '#6b4c2d';
        ctx.lineWidth = 18;
        ctx.strokeRect(9, 9, size - 18, size - 18);
        ctx.beginPath();
        ctx.moveTo(18, 18);
        ctx.lineTo(size - 18, size - 18);
        ctx.stroke();
        this._noise(ctx, size, 20);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.85;
        bumpScale = 0.12;
        break;
      }
      case 'military': {
        ctx.fillStyle = '#4d5844';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#333b2d';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, size - 8, size - 8);
        // Hazard stripes on bottom
        ctx.fillStyle = '#c89e28';
        ctx.fillRect(0, size - 24, size, 24);
        ctx.fillStyle = '#222222';
        for (let x = -24; x < size + 24; x += 28) {
          ctx.beginPath();
          ctx.moveTo(x, size - 24);
          ctx.lineTo(x + 14, size - 24);
          ctx.lineTo(x, size);
          ctx.lineTo(x - 14, size);
          ctx.closePath();
          ctx.fill();
        }
        this._noise(ctx, size, 18);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.7;
        metalness = 0.2;
        bumpScale = 0.08;
        break;
      }
      case 'snow': {
        ctx.fillStyle = '#dde6ef';
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 40; i++) {
          ctx.fillStyle = `rgba(185, 205, 228, ${Math.random() * 0.25})`;
          ctx.beginPath();
          ctx.arc(Math.random() * size, Math.random() * size, 8 + Math.random() * 24, 0, Math.PI * 2);
          ctx.fill();
        }
        this._noise(ctx, size, 16);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, size, size);
        this._noise(bctx, size, 40);
        roughness = 0.78;
        bumpScale = 0.05;
        break;
      }
      case 'ice_wall': {
        ctx.fillStyle = '#9bb3c8';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#6c859c';
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, size - 4, size - 4);
        ctx.fillStyle = 'rgba(235, 245, 255, 0.35)';
        ctx.fillRect(0, 0, size, 32);
        this._noise(ctx, size, 20);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.45;
        metalness = 0.1;
        bumpScale = 0.09;
        break;
      }
      case 'bombsite_a':
      case 'bombsite_b': {
        const label = type === 'bombsite_a' ? 'A' : 'B';
        ctx.fillStyle = '#404448';
        ctx.fillRect(0, 0, size, size);
        this._noise(ctx, size, 22);
        ctx.strokeStyle = '#d93829';
        ctx.lineWidth = 10;
        ctx.strokeRect(12, 12, size - 24, size - 24);
        ctx.fillStyle = '#d93829';
        ctx.font = 'bold 148px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, size / 2, size / 2 + 8);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, size, size);
        roughness = 0.85;
        break;
      }
      case 'building_window': {
        ctx.fillStyle = tint || '#5a6068';
        ctx.fillRect(0, 0, size, size);
        for (let y = 20; y < size - 20; y += 58) {
          for (let x = 20; x < size - 20; x += 58) {
            const lit = Math.random() > 0.65;
            ctx.fillStyle = lit ? '#8fb3c9' : '#26303a';
            ctx.fillRect(x, y, 36, 40);
            ctx.strokeStyle = '#1b2026';
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, 36, 40);
          }
        }
        this._noise(ctx, size, 14);
        bctx.drawImage(albedo, 0, 0);
        roughness = 0.55;
        metalness = 0.2;
        bumpScale = 0.08;
        break;
      }
      default: {
        ctx.fillStyle = tint || '#666666';
        ctx.fillRect(0, 0, size, size);
        this._noise(ctx, size, 20);
        bctx.drawImage(albedo, 0, 0);
      }
    }

    const map = this._makeTexture(albedo, repeatX, repeatY, true);
    const bumpMap = this._makeTexture(bump, repeatX, repeatY, false);

    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale,
      roughness,
      metalness
    });

    this.cache.set(key, mat);
    return mat;
  }
}

export const textures = new ProceduralTextures();
