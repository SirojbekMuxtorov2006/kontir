import { GameEngine } from './src/core/GameEngine.js';
import { UIManager } from './src/ui/UIManager.js';

// Entry point for VANGUARD: TACTICAL OPS
const canvas = document.getElementById('game-canvas');
const ui = new UIManager();
const engine = new GameEngine(canvas, ui);
ui.attachEngine(engine);

// Expose for debugging/testing if needed
window.__VANGUARD__ = { engine, ui };
