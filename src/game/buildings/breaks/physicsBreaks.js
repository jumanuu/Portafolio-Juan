import { Quaternion, Vector3 } from "three";

// Controladores de ruptura con física. Cada uno trabaja sobre la lista de
// cuerpos de Rapier de las piezas (individuales o instanciadas) y recibe:
//   ctx = { bodies, parts, homes, rapier, spec, speed, dir: {x, z}, origin: {x, z}, params }
//   s   = estado mutable propio (vive en un ref de BrokenParts)

const UP = new Vector3(0, 1, 0);
const radial = new Vector3();
const axis = new Vector3();
const tmp = new Vector3();
const vel = new Vector3();
const rot = new Quaternion();
const rot2 = new Quaternion();

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

// Dirección horizontal desde el eje del edificio hasta la pieza
const radialOf = (rb, ctx) => {
  const p = rb.translation();
  radial.set(p.x - ctx.origin.x, 0, p.z - ctx.origin.z);
  if (radial.lengthSq() < 0.0001) radial.set(ctx.dir.x, 0, ctx.dir.z);
  return radial.normalize();
};

// Velocidad de salida según el rol de la pieza
const launch = (rb, part, ctx) => {
  const { dir, speed } = ctx;
  const r = radialOf(rb, ctx);
  const lv = part.level;
  let v;
  let w;
  switch (part.role) {
    case "ring": {
      const spin = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 6);
      v = { x: r.x * (2 + speed * 0.15) + dir.x * speed * 0.35, y: 4 + lv * 4 + Math.random() * 2, z: r.z * (2 + speed * 0.15) + dir.z * speed * 0.35 };
      w = { x: rnd(1.5), y: spin, z: rnd(1.5) };
      break;
    }
    case "wedge": {
      // Gira alrededor de la tangente: la parte de arriba se abre hacia fuera (pétalo)
      axis.crossVectors(UP, r).multiplyScalar(2.5 + Math.random() * 1.5);
      v = { x: r.x * (1.5 + speed * 0.12) + dir.x * speed * 0.3, y: 1 + lv * 3, z: r.z * (1.5 + speed * 0.12) + dir.z * speed * 0.3 };
      w = { x: axis.x, y: rnd(0.5), z: axis.z };
      break;
    }
    case "disc": {
      axis.set(dir.x, 0, dir.z);
      axis.crossVectors(UP, axis).multiplyScalar(4 + Math.random() * 3);
      v = { x: dir.x * speed * 0.3, y: 3, z: dir.z * speed * 0.3 };
      w = { x: axis.x, y: rnd(2), z: axis.z };
      break;
    }
    case "core":
      v = { x: dir.x * speed * 0.25 + r.x, y: 8 + Math.random() * 3, z: dir.z * speed * 0.25 + r.z };
      w = { x: rnd(4), y: rnd(4), z: rnd(4) };
      break;
    case "shard":
      v = {
        x: r.x * (3 + speed * 0.15) + dir.x * speed * (0.3 + Math.random() * 0.3) + rnd(1.5),
        y: 2 + Math.random() * 4 + lv * 3,
        z: r.z * (3 + speed * 0.15) + dir.z * speed * (0.3 + Math.random() * 0.3) + rnd(1.5),
      };
      w = { x: rnd(12), y: rnd(12), z: rnd(12) };
      break;
    default:
      v = {
        x: dir.x * speed * (0.3 + Math.random() * 0.4) + r.x * (1 + speed * 0.06) + rnd(2),
        y: 1.5 + Math.random() * 4 + lv * 3,
        z: dir.z * speed * (0.3 + Math.random() * 0.4) + r.z * (1 + speed * 0.06) + rnd(2),
      };
      w = { x: rnd(6), y: rnd(6), z: rnd(6) };
  }
  rb.setLinvel(v, true);
  rb.setAngvel(w, true);
};

// Fragmentos: todas las piezas salen disparadas a la vez
const shatter = {
  initialType: "dynamic",
  start(ctx) {
    ctx.bodies.forEach((rb, i) => launch(rb, ctx.parts[i], ctx));
  },
};

// Vuelco: el edificio entero gira sobre el borde de su base (cinemático) y,
// al acercarse al suelo, cada pieza pasa a física con la velocidad que llevaba.
const RELEASE_ANGLE = 1.25;
const topple = {
  initialType: "kinematicPosition",
  start(ctx, s) {
    const { dir, spec } = ctx;
    const ext = Math.abs(dir.x) * (spec.w / 2) + Math.abs(dir.z) * (spec.d / 2);
    s.pivot = new Vector3(ctx.origin.x + dir.x * ext, 0, ctx.origin.z + dir.z * ext);
    s.axis = new Vector3().crossVectors(UP, new Vector3(dir.x, 0, dir.z)).normalize();
    s.theta = 0;
    s.omega = 0.35 + ctx.speed * 0.02;
    s.k = (1.5 * 25) / Math.max(spec.h, 4); // barra que cae: 3g / 2L
    s.released = false;
  },
  update(ctx, s, dt) {
    if (s.released) return;
    s.omega += s.k * Math.sin(s.theta + 0.06) * dt;
    s.theta = Math.min(RELEASE_ANGLE, s.theta + s.omega * dt);
    rot.setFromAxisAngle(s.axis, s.theta);
    ctx.bodies.forEach((rb, i) => {
      const home = ctx.homes[i];
      tmp.copy(home.pos).sub(s.pivot).applyQuaternion(rot).add(s.pivot);
      rot2.copy(rot).multiply(home.quat);
      rb.setNextKinematicTranslation(tmp);
      rb.setNextKinematicRotation(rot2);
    });
    if (s.theta < RELEASE_ANGLE) return;
    s.released = true;
    axis.copy(s.axis).multiplyScalar(s.omega);
    ctx.bodies.forEach((rb, i) => {
      tmp.copy(ctx.homes[i].pos).sub(s.pivot).applyQuaternion(rot);
      vel.crossVectors(axis, tmp);
      rb.setBodyType(ctx.rapier.RigidBodyType.Dynamic, true);
      rb.setLinvel({ x: vel.x + rnd(1), y: vel.y, z: vel.z + rnd(1) }, true);
      rb.setAngvel({ x: axis.x + rnd(1.5), y: rnd(1.5), z: axis.z + rnd(1.5) }, true);
    });
  },
};

// Derrumbe / cascada: las piezas se sueltan de abajo arriba. Las de la base
// salen despedidas; las demás caen. `sweep` las empuja en horizontal (cascada).
const collapse = {
  initialType: "kinematicPosition",
  start(ctx, s) {
    s.sweep = ctx.params.sweep ?? 0.12;
    s.time = 0;
    s.delays = ctx.parts.map((p) => p.level * (0.5 + s.sweep * 0.6) + Math.random() * 0.05);
    s.active = ctx.parts.map(() => false);
  },
  update(ctx, s, dt) {
    s.time += dt;
    const { dir, speed } = ctx;
    ctx.bodies.forEach((rb, i) => {
      if (s.active[i] || s.time < s.delays[i]) return;
      s.active[i] = true;
      const p = ctx.parts[i];
      rb.setBodyType(ctx.rapier.RigidBodyType.Dynamic, true);
      if (p.level < 0.18) {
        rb.setLinvel({ x: dir.x * speed * 0.55 + rnd(2), y: 2 + Math.random() * 2, z: dir.z * speed * 0.55 + rnd(2) }, true);
        rb.setAngvel({ x: rnd(5), y: rnd(5), z: rnd(5) }, true);
        return;
      }
      // Los pisos de arriba caen, se abren hacia fuera y se inclinan al desplomarse
      const push = speed * s.sweep * (0.35 + (1 - p.level) * 0.35);
      const spread = 1.5 + p.level * 2;
      const r = radialOf(rb, ctx);
      rb.setLinvel({ x: dir.x * push + r.x * spread + rnd(1), y: -2, z: dir.z * push + r.z * spread + rnd(1) }, true);
      rb.setAngvel({ x: rnd(2.5), y: rnd(3) * (0.5 + s.sweep * 2), z: rnd(2.5) }, true);
    });
  },
};

export const PHYSICS_BREAKS = { shatter, topple, collapse };
