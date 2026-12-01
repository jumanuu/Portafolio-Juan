import { useEffect, useRef } from "react";
import "../styles/NeuralBackground.css";

// Fondo del modo clásico: una red neuronal. Los nodos flotan despacio, se unen
// con líneas finas cuando están cerca, de vez en cuando un pulso de luz recorre
// una conexión y los nodos se acercan un poco al ratón. Los colores salen de la
// paleta (--c-primary-rgb / --c-primary-light-rgb en globals.css).

const LINK_DIST = 130;
const MOUSE_DIST = 150;
const MAX_PULSES = 6;
const PULSE_SPEED = 1 / 60; // recorre la conexión en ~1 s
const MAX_DPR = 2;

const readColor = (name, fallback) => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
};

const NeuralBackground = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const lineRgb = readColor("--c-primary-rgb", "110, 168, 255");
    const dotRgb = readColor("--c-primary-light-rgb", "124, 192, 255");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let nodes = [];
    let pulses = [];
    let mouse = null;
    let frame = 0;
    let resizeFrame = 0;

    const makeNode = () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.max(30, Math.min(90, Math.round((width * height) / 22000)));
      nodes = nodes.filter((n) => n.x <= width && n.y <= height).slice(0, count);
      while (nodes.length < count) nodes.push(makeNode());
      pulses = [];
    };

    const step = () => {
      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;
        if (mouse) {
          const dx = mouse.x - n.x;
          const dy = mouse.y - n.y;
          if (dx * dx + dy * dy < MOUSE_DIST * MOUSE_DIST) {
            n.x += dx * 0.004;
            n.y += dy * 0.004;
          }
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1;
      const linkSq = LINK_DIST * LINK_DIST;

      // Conexiones entre nodos cercanos
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq >= linkSq) continue;
          const d = Math.sqrt(dSq);
          ctx.strokeStyle = `rgba(${lineRgb}, ${(1 - d / LINK_DIST) * 0.35})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          if (!reduceMotion && pulses.length < MAX_PULSES && Math.random() < 0.0008) {
            pulses.push({ a, b, t: 0 });
          }
        }
      }

      // Líneas tenues hasta el ratón
      if (mouse) {
        for (const n of nodes) {
          const dx = mouse.x - n.x;
          const dy = mouse.y - n.y;
          const dSq = dx * dx + dy * dy;
          if (dSq >= MOUSE_DIST * MOUSE_DIST) continue;
          ctx.strokeStyle = `rgba(${dotRgb}, ${(1 - Math.sqrt(dSq) / MOUSE_DIST) * 0.25})`;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }

      // Pulsos de luz recorriendo una conexión
      pulses = pulses.filter((p) => (p.t += PULSE_SPEED) < 1);
      ctx.fillStyle = `rgba(${dotRgb}, 0.95)`;
      for (const p of pulses) {
        ctx.beginPath();
        ctx.arc(p.a.x + (p.b.x - p.a.x) * p.t, p.a.y + (p.b.y - p.a.y) * p.t, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Nodos
      ctx.fillStyle = `rgba(${dotRgb}, 0.85)`;
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = () => {
      step();
      draw();
      frame = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      if (reduceMotion) draw();
      else frame = requestAnimationFrame(loop);
    };

    const onResize = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resize();
        if (reduceMotion) draw();
      });
    };
    const onMouseMove = (e) => {
      mouse = { x: e.clientX, y: e.clientY };
    };
    const onMouseLeave = () => {
      mouse = null;
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else start();
    };

    resize();
    start();
    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMouseMove);
    document.documentElement.addEventListener("mouseleave", onMouseLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMouseMove);
      document.documentElement.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="neural-bg" aria-hidden="true" />;
};

export default NeuralBackground;
