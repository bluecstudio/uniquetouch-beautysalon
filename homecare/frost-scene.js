/* Particle sculpture adapted from the client-supplied FrostBlock reference.
 * Existing layout, fonts and booking controls remain owned by index.html.
 * Three.js is vendored locally under its MIT license in vendor/THREE-LICENSE.txt.
 */
import {BufferAttribute,BufferGeometry,Group,HalfFloatType,LinearFilter,Matrix3,Mesh,Matrix4,NoBlending,OrthographicCamera,PerspectiveCamera,PlaneGeometry,Points,RGBAFormat,Scene,ShaderMaterial,Vector2,Vector3,Vector4,WebGLRenderTarget,WebGLRenderer} from './vendor/three.module.min.js';
function hexToRgb(hex        )                           {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  const n = parseInt(full, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mixRgb(a                          , b                          , t        ) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]



   ;
}

const smoothstep = (a        , b        , x        ) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const toCss = (c                          ) =>
  `rgb(${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(",")})`;

function palette(accent        ) {
  const mid = hexToRgb(accent);
  return {
    mid,
    deep: mixRgb(mid, [0.18, 0.14, 0.08], 0.38),
    light: mixRgb(mid, [1, 1, 1], 0.58),
  };
}

/* ---------- shape ---------- */

// Half the edge and the bevel radius, in the shape's own units (edge = 1).
// A wide bevel keeps it soft, closer to a pebble worn by water than a cube.
const HALF = 0.5;
const BEVEL = 0.34;
const INNER = HALF - BEVEL;

/* The shape is not a clean solid: a slow, smooth swelling runs through it,
   so no two sides are alike and the edges wander a little, like ice that has
   started to melt. It only scales points along their own ray, so a point
   pulled toward the centre stays inside the shape. */
const SQUASH = new Vector3(1.08, 0.9, 1.0);
function swell(x        , y        , z        ) {
  return (
    1 +
    0.15 * Math.sin(2.3 * x + 1.7 * y + 0.4) * Math.cos(1.9 * z - 0.6) +
    0.09 * Math.sin(3.1 * y - 2.2 * z + 1.1) +
    0.055 * Math.cos(2.7 * x - 3.3 * z + 2.0)
  );
}
function organic(v         ) {
  return v
    .clone()
    .multiplyScalar(swell(v.x, v.y, v.z))
    .multiply(SQUASH);
}
const jac = new Matrix3();
const ex = new Vector3();
const ey = new Vector3();
const ez = new Vector3();
/* The normal after the swelling: the inverse transpose of the warp's local
   slope, measured with small steps. */
function organicNormal(v         , n         ) {
  const e = 1e-3;
  const d = (ax         , dx        , dy        , dz        ) =>
    ax
      .copy(organic(new Vector3(v.x + dx, v.y + dy, v.z + dz)))
      .sub(organic(new Vector3(v.x - dx, v.y - dy, v.z - dz)))
      .multiplyScalar(1 / (2 * e));
  d(ex, e, 0, 0);
  d(ey, 0, e, 0);
  d(ez, 0, 0, e);
  jac.set(ex.x, ey.x, ez.x, ex.y, ey.y, ez.y, ex.z, ey.z, ez.z);
  jac.invert().transpose();
  return n.clone().applyMatrix3(jac).normalize();
}

/* A random point on the rounded box before the swelling, with its normal:
   pick a face, then push the point onto the bevel radius around the inner
   box. */
function skinPoint(on         , n0         ) {
  const axis = Math.floor(Math.random() * 3);
  const sign = Math.random() < 0.5 ? -1 : 1;
  const a = Math.random() - 0.5;
  const b = Math.random() - 0.5;
  if (axis === 0) on.set(sign * HALF, a, b);
  else if (axis === 1) on.set(a, sign * HALF, b);
  else on.set(a, b, sign * HALF);
  const cx = Math.max(-INNER, Math.min(INNER, on.x));
  const cy = Math.max(-INNER, Math.min(INNER, on.y));
  const cz = Math.max(-INNER, Math.min(INNER, on.z));
  n0.set(on.x - cx, on.y - cy, on.z - cz).normalize();
  on.set(cx, cy, cz).addScaledVector(n0, BEVEL);
}

const rand3 = (k        ) =>
  new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(k);

/* The crystals. Each one sits at a depth `s` along its ray from the centre
   (1 = on the skin). Most sit in a thin shell so the silhouette stays crisp,
   fewer fill the inside, and a few float just outside as a loose fringe.
   They are written inside out, so the skin draws over the core without any
   sorting. The first `glints` of the skin also get a second, larger sprite
   that can flare. */
function frostCloud(count        , glints        ) {
  const depths = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    depths[i] =
      i % 20 === 0
        ? 1.004 + 0.05 * Math.pow(Math.random(), 1.6)
        : 1 - 0.94 * Math.pow(Math.random(), 3.4);
  }
  depths.sort();

  const home = new Float32Array(count * 3);
  const from = new Float32Array(count * 3);
  const surf = new Float32Array(count * 3);
  const facet = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  const on = new Vector3();
  const n0 = new Vector3();
  for (let i = 0; i < count; i++) {
    const s = depths[i];
    skinPoint(on, n0);
    const n = organicNormal(on, n0);
    // Inner crystals scatter more freely; the skin stays tight.
    const loose = 0.004 + 0.03 * (1 - Math.min(1, s));
    const p = organic(on)
      .multiplyScalar(s)
      .add(rand3(loose * 2));
    const f = n.clone().add(rand3(2.4)).normalize();
    // An unbounded, soft cloud has no box faces or hard outer silhouette.
    // The points gather into the sampled product independently of the old home mesh.
    const gaussian = () => Math.sqrt(-2*Math.log(Math.max(1e-7,Math.random()))) * Math.cos(Math.random()*Math.PI*2);
    const out = new Vector3(gaussian()*.9,gaussian()*.9,gaussian()*.45);
    home.set([p.x, p.y, p.z], i * 3);
    from.set([out.x, out.y, out.z], i * 3);
    surf.set([n.x, n.y, n.z], i * 3);
    facet.set([f.x, f.y, f.z], i * 3);
    // size, phase, delay (inside lands first), swirl
    seed.set(
      [
        Math.random(),
        Math.random(),
        0.07 * Math.random() + 0.27 * Math.min(1, s),
        0.8 + 0.9 * Math.random(),
      ],
      i * 4,
    );
  }

  const make = (pick                 ) => {
    const geo = new BufferGeometry();
    const take = (src              , size        ) => {
      if (!pick) return src;
      const out = new Float32Array(pick.length * size);
      pick.forEach((j, k) => out.set(src.subarray(j * size, j * size + size), k * size));
      return out;
    };
    geo.setAttribute("position", new BufferAttribute(take(home, 3), 3));
    geo.setAttribute("aFrom", new BufferAttribute(take(from, 3), 3));
    geo.setAttribute("aSurf", new BufferAttribute(take(surf, 3), 3));
    geo.setAttribute("aFacet", new BufferAttribute(take(facet, 3), 3));
    geo.setAttribute("aSeed", new BufferAttribute(take(seed, 4), 4));
    geo.setAttribute("aDepth", new BufferAttribute(take(depths, 1), 1));
    return geo;
  };

  // Glints come from the skin only, spread evenly through it.
  const skin           = [];
  for (let i = 0; i < count; i++) if (depths[i] > 0.965 && depths[i] < 1.01) skin.push(i);
  const step = Math.max(1, skin.length / glints);
  const pick           = [];
  for (let k = 0; k < skin.length && pick.length < glints; k += step)
    pick.push(skin[Math.floor(k)]);

  const cloud = make(null);
  const sparks = make(pick);
  // Where each crystal goes in the current figure (xyz, plus when it sets
  // off) and the figure's normal there. Filled before each figure.
  for (const geo of [cloud, sparks]) {
    const n = geo.getAttribute("position").count;
    geo.setAttribute("aTarget", new BufferAttribute(new Float32Array(n * 4), 4));
    geo.setAttribute("aTargetN", new BufferAttribute(new Float32Array(n * 3), 3));
  }

  return { cloud, sparks, home, depths, seed, pick };
}

/* ---------- figures ---------- */

/* Now and then the cloud gathers into a figure and lets go again: a
   snowflake, a drop, a ring, a crystal. Each figure is a distance function.
   Its skin is sampled evenly, and every crystal keeps the depth it has in
   the lump, measured toward the figure's own middle (the spine of an arm,
   the core of the ring), so the figure has the same dense skin and thin
   inside as the lump. */










const ra = new Matrix4();
const rb = new Matrix4();

function segDist(px        , py        , ax        , ay        , bx        , by        ) {
  const abx = bx - ax;
  const aby = by - ay;
  const h = Math.min(1, Math.max(0, ((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby)));
  return Math.hypot(px - ax - abx * h, py - ay - aby * h);
}

/* The flake's arms are not flat strips: each has a crest along its middle
   and thins toward its edges, like a real plate crystal, so the two sides
   of an arm take the light differently. */
const ROOF = 0.55;
const ROOF_N = 1 / Math.sqrt(1 + ROOF * ROOF);
const SIXTH = Math.PI / 3;
// One arm, pointing along x: spine, then two side branches at 60 degrees.
// [from x, from y, to x, to y, half width, half thickness on the crest]
const ARM                                                     = [
  [0, 0, 0.74, 0, 0.042, 0.05],
  [0.34, 0, 0.34 + 0.2 * 0.5, 0.2 * 0.866, 0.031, 0.04],
  [0.54, 0, 0.54 + 0.13 * 0.5, 0.13 * 0.866, 0.027, 0.036],
];
function snowflake(x        , y        , z        ) {
  // Fold the plane into one twelfth, so a single arm draws all six.
  const r = Math.hypot(x, y);
  let a = Math.atan2(y, x);
  a -= SIXTH * Math.floor(a / SIXTH);
  a = Math.min(a, SIXTH - a);
  const px = r * Math.cos(a);
  const py = r * Math.sin(a);
  const az = Math.abs(z);
  // A small hexagonal heart, a touch thicker in the middle.
  let d = Math.max(px - 0.13, (az + 0.3 * r - 0.062) * 0.958);
  for (const [ax, ay, bx, by, w, hz] of ARM) {
    const s = segDist(px, py, ax, ay, bx, by);
    d = Math.min(d, Math.max(s - w, (az + ROOF * s - hz) * ROOF_N));
  }
  return d;
}

// A round cone: a full bottom and straight sides that meet in a fine tip.
function drop(x        , y        , z        ) {
  const r1 = 0.4;
  const r2 = 0.025;
  const h = 0.72;
  const qx = Math.hypot(x, z);
  const qy = y + 0.15;
  const b = (r1 - r2) / h;
  const a = Math.sqrt(1 - b * b);
  const k = -b * qx + a * qy;
  if (k < 0) return Math.hypot(qx, qy) - r1;
  if (k > a * h) return Math.hypot(qx, qy - h) - r2;
  return a * qx + b * qy - r1;
}

function ring(x        , y        , z        ) {
  return Math.hypot(Math.hypot(x, z) - 0.55, y) - 0.145;
}

// An octahedron drawn out along its upright axis, like a grown ice crystal.
const CRYSTAL_N = 1 / Math.sqrt(2 + 0.64 * 0.64);
function crystal(x        , y        , z        ) {
  return (Math.abs(x) + Math.abs(z) + 0.64 * Math.abs(y) - 0.5) * CRYSTAL_N;
}

/* Each figure faces the camera however far the lump has turned, and moves
   only a little while it is held: the flake turns in its own plane, the
   drop and the crystal turn about their upright axis so their faces catch
   the light in turn, the ring rocks. */

// Product forms use the reference's distance-field sampler and particle matching.
function productJar(x       ,y       ,z       ){
  const r=Math.hypot(x,z);
  const body=Math.max(r-.405,Math.abs(y+.07)-.285);
  const lid=Math.max(r-.435,Math.abs(y-.29)-.055);
  return Math.min(body,lid);
}
function roundedBox(x       ,y       ,z       ,bx       ,by       ,bz       ,r       ){
  const qx=Math.abs(x)-bx,qy=Math.abs(y)-by,qz=Math.abs(z)-bz;
  return Math.hypot(Math.max(qx,0),Math.max(qy,0),Math.max(qz,0))+Math.min(Math.max(qx,qy,qz),0)-r;
}
function productBottle(x       ,y       ,z       ){
  const body=roundedBox(x,y+.16,z,.085,.30,.085,.09);
  const neck=Math.max(Math.hypot(x,z)-.070,Math.abs(y-.29)-.080);
  const stem=Math.max(Math.hypot(x,z)-.037,Math.abs(y-.42)-.066);
  const head=roundedBox(x-.045,y-.49,z,.10,.012,.045,.021);
  const nozzle=roundedBox(x-.17,y-.485,z,.065,.010,.030,.012);
  return Math.min(body,neck,stem,head,nozzle);
}
function touchMark(x       ,y       ,z       ){
  const upright=Math.hypot(x/.16,y/.62)-1;
  const across=Math.hypot(x/.62,y/.16)-1;
  return Math.max(Math.min(upright,across)*.16,Math.abs(z)-.055);
}
const labelPose=(t       ,m        )=>m.makeRotationX(-.06).multiply(ra.makeRotationY(.06*Math.sin(t*.2)));
const FIGURES = [
  {key:'jar',caption:'KLAPP · Hyaluronic care',sdf:productJar,box:[.45,.37,.45],pose:(t       ,m        )=>m.makeRotationX(-.16).multiply(ra.makeRotationY(.3+t*.08))},
  {key:'klapp',caption:'Skincare, with a little care.',label:'KLAPP',sdf:productJar,box:[1,.25,.06],pose:labelPose},
  {key:'drop',caption:'A little more hydration.',sdf:drop,box:[.42,.62,.42],pose:(t       ,m        )=>m.makeRotationX(-.14).multiply(ra.makeRotationY(t*.1))},
  {key:'bottle',caption:'Starpil · Starsoft aftercare',sdf:productBottle,box:[.27,.55,.20],pose:(t       ,m        )=>m.makeRotationX(-.12).multiply(ra.makeRotationY(-.18+t*.07))},
  {key:'starpil',caption:'Care, beyond your appointment.',label:'STARPIL',sdf:productJar,box:[1,.25,.06],pose:labelPose},
  {key:'touch',caption:'A Unique Touch.',sdf:touchMark,box:[.64,.64,.06],pose:(t       ,m        )=>m.makeRotationZ(-.12+t*.02)}
];

// Sample the letter faces themselves: the same cloud becomes a legible dot word.
function* sampleLabel(label       ,depths             ,out        ){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}) ;
  let size=190;ctx.font='600 '+size+'px Montserrat, sans-serif';
  size=Math.min(size,size*860/ctx.measureText(label).width);
  ctx.font='600 '+size+'px Montserrat, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText(label,512,128);
  const pixels=ctx.getImageData(0,0,1024,256).data,mask         =[];
  for(let y=0;y<256;y+=2)for(let x=0;x<1024;x+=2)if(pixels[(y*1024+x)*4+3]>120)mask.push(x,y);
  if(!mask.length)throw new Error('Could not sample product lettering');
  let reach=0;
  for(let i=0;i<depths.length;i++){
    const j=Math.floor(Math.random()*mask.length/2)*2;
    const x=(mask[j]+Math.random()*2-512)/1024*1.50;
    const y=(128-mask[j+1]-Math.random()*2)/1024*1.50;
    const z=(Math.random()-.5)*.055*(.2+.8*depths[i]);
    out.pos.set([x,y,z],i*3);out.nrm.set([0,0,1],i*3);reach=Math.max(reach,Math.hypot(x,y,z));
    if(i%256===255)yield;
  }
  out.reach=reach;
}



/* Samples one figure, a few hundred crystals per step, so the work spreads
   over many frames and never stalls the turning cloud. Points are drawn in
   a thin band around the skin (which keeps them even over its area) and
   pulled onto it; a crystal with depth s below 1 then moves inward along
   the normal by (1 - s) of the way to the figure's middle. */
function* sampleFigure(fig        , depths              , out         ) {
  const { sdf, box } = fig;
  const g = [0, 0, 0];
  const e = 1e-3;
  // Gradient from four samples on a tetrahedron.
  const grad = (x        , y        , z        ) => {
    const a = sdf(x + e, y - e, z - e);
    const b = sdf(x - e, y - e, z + e);
    const c = sdf(x - e, y + e, z - e);
    const d = sdf(x + e, y + e, z + e);
    g[0] = (a - b - c + d) / (4 * e);
    g[1] = (-a - b + c + d) / (4 * e);
    g[2] = (-a + b - c + d) / (4 * e);
    return Math.max(Math.hypot(g[0], g[1], g[2]), 1e-6);
  };
  const BAND = 0.008;
  const STEP = 0.012;
  let reach = 0;
  for (let i = 0; i < depths.length; i++) {
    let x = 0;
    let y = 0;
    let z = 0;
    let f = 1;
    while (Math.abs(f) > BAND) {
      x = (Math.random() * 2 - 1) * box[0];
      y = (Math.random() * 2 - 1) * box[1];
      z = (Math.random() * 2 - 1) * box[2];
      f = sdf(x, y, z);
    }
    for (let k = 0; k < 2; k++) {
      const l = grad(x, y, z);
      const t = f / (l * l);
      x -= g[0] * t;
      y -= g[1] * t;
      z -= g[2] * t;
      f = sdf(x, y, z);
    }
    const l = grad(x, y, z);
    const nx = g[0] / l;
    const ny = g[1] / l;
    const nz = g[2] / l;
    const s = depths[i];
    let middle = 0;
    if (s < 1) {
      // Walk inward until the distance stops falling: that is the middle.
      let best = f;
      for (let d = STEP; d < 0.62; d += STEP) {
        const v = sdf(x - nx * d, y - ny * d, z - nz * d);
        if (v < best) {
          best = v;
          middle = d;
        } else if (v > best + 1e-4) break;
      }
      const inward = (1 - s) * middle;
      x -= nx * inward;
      y -= ny * inward;
      z -= nz * inward;
    } else {
      const outward = (s - 1) * 0.6;
      x += nx * outward;
      y += ny * outward;
      z += nz * outward;
    }
    // The same loose scatter as in the lump, kept inside thin parts.
    const loose = (0.004 + 0.03 * (1 - Math.min(1, s))) * Math.min(1, middle / 0.25 + 0.15);
    x += (Math.random() - 0.5) * loose * 2;
    y += (Math.random() - 0.5) * loose * 2;
    z += (Math.random() - 0.5) * loose * 2;
    out.pos.set([x, y, z], i * 3);
    out.nrm.set([nx, ny, nz], i * 3);
    reach = Math.max(reach, Math.hypot(x, y, z));
    if (i % 256 === 255) yield;
  }
  out.reach = reach;
}

// Puts the k-th smallest (along one axis) at idx[k], smaller ones before it
// and larger ones after it. Range lo..hi is inclusive.
function select(
  idx            ,
  pts              ,
  axis        ,
  lo        ,
  hi        ,
  k        ,
) {
  while (hi > lo) {
    const pivot = pts[idx[(lo + hi) >> 1] * 3 + axis];
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (pts[idx[i] * 3 + axis] < pivot) i++;
      while (pts[idx[j] * 3 + axis] > pivot) j--;
      if (i <= j) {
        const t = idx[i];
        idx[i] = idx[j];
        idx[j] = t;
        i++;
        j--;
      }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;
  }
}

/* Which crystal goes to which point of the figure. Both sets are seen from
   the camera, and both are split in half along the figure's widest axis,
   then each half again, until single pairs remain. Neighbours in the lump
   end up neighbours in the figure, so the cloud flows into the figure as
   one body instead of scrambling. Each depth band is matched on its own,
   so skin goes to skin and the inside to the inside. */
function* matchFigure(src              , dst              , bands          , out            ) {
  const n = out.length;
  const ia = new Int32Array(n);
  const ib = new Int32Array(n);
  for (let i = 0; i < n; i++) ia[i] = ib[i] = i;
  const stack           = [];
  for (let b = 0; b + 1 < bands.length; b++) stack.push(bands[b], bands[b + 1]);
  let work = 0;
  while (stack.length) {
    const hi = stack.pop()          ;
    const lo = stack.pop()          ;
    if (hi - lo <= 1) {
      if (hi > lo) out[ia[lo]] = ib[lo];
      continue;
    }
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let k = lo; k < hi; k++) {
      const j = ib[k] * 3;
      x0 = Math.min(x0, dst[j]);
      x1 = Math.max(x1, dst[j]);
      y0 = Math.min(y0, dst[j + 1]);
      y1 = Math.max(y1, dst[j + 1]);
      z0 = Math.min(z0, dst[j + 2]);
      z1 = Math.max(z1, dst[j + 2]);
    }
    const wx = x1 - x0;
    const wy = y1 - y0;
    const axis = wx >= wy && wx >= z1 - z0 ? 0 : wy >= z1 - z0 ? 1 : 2;
    const mid = (lo + hi) >> 1;
    select(ia, src, axis, lo, hi - 1, mid);
    select(ib, dst, axis, lo, hi - 1, mid);
    stack.push(lo, mid, mid, hi);
    work += hi - lo;
    if (work > 8000) {
      work = 0;
      yield;
    }
  }
}

// Rotates every point of a packed xyz list by the rotation part of m.
function rotateAll(src              , m         , out              ) {
  const e = m.elements;
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i];
    const y = src[i + 1];
    const z = src[i + 2];
    out[i] = e[0] * x + e[4] * y + e[8] * z;
    out[i + 1] = e[1] * x + e[5] * y + e[9] * z;
    out[i + 2] = e[2] * x + e[6] * y + e[10] * z;
  }
}

/* ---------- shaders ---------- */

/* The cut. A swipe is not looked up segment by segment for every crystal:
   it is painted into a small screen space field that lives on the GPU and
   is stepped once per frame. Each texel keeps three numbers:

     b  how deep the cut wants to be here. The stroke paints a ridge along
        its path (highest on the line, falling off linearly to the sides),
        which then sinks at a constant rate and blurs a little, so the cut
        narrows evenly from its edges, like powder running back in.
     r  how deep it actually is. It follows b on a critically damped
        spring, so the powder takes a moment to give way and settles back
        without a snap or an overshoot.
     g  the speed of r, used for the small puff while the cut opens.

   A crystal reads the field where it would sit undisturbed and moves
   downhill, away from the ridge, so every crystal near the line lands on
   the same edge: one clean, straight channel instead of a row of holes. */
const FIELD_SIZE = 256;
// Width of the disturbed band and of the open channel, as a share of the
// canvas height. The band must stay wider than 1.6 times the channel, or
// crystals further out would overtake the ones nearer the line.
const CUT_REACH = 0.075;
const CUT_OPEN = 0.021;
// Peak depth of a full swipe; above 1.25 the channel is fully open, so the
// rest is a short hold before it starts to close.
const CUT_PEAK = 1.32;
// How fast the painted ridge sinks, per second. A full swipe is closed after
// about 2.2 s.
const CUT_SINK = 0.6;
const CUT_SPRING = 20;

const FIELD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FIELD_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uPrev;
  uniform vec2 uTexel;
  uniform float uAspect;
  uniform float uDt;
  uniform float uBlur;
  uniform vec4 uSeg;
  uniform vec2 uSegS;
  uniform float uPaint;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uPrev, vUv);
    float want = c.b;
    // A light blur rounds the ends and the ridge as the cut heals.
    float around =
      texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)).b +
      texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)).b +
      texture2D(uPrev, vUv + vec2(0.0, uTexel.y)).b +
      texture2D(uPrev, vUv - vec2(0.0, uTexel.y)).b;
    want += (around * 0.25 - want) * uBlur;
    // Sinking at a constant rate keeps the slope of the ridge, so the
    // channel narrows evenly instead of fading in place.
    want = max(want - ${CUT_SINK.toFixed(3)} * uDt, 0.0);
    if (uPaint > 0.5) {
      vec2 k = vec2(uAspect, 1.0);
      vec2 p = vUv * k;
      vec2 a = uSeg.xy * k;
      vec2 ab = uSeg.zw * k - a;
      float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0);
      float d = length(p - a - ab * h);
      float s = mix(uSegS.x, uSegS.y, h);
      want = max(want, s * max(0.0, 1.0 - d / ${CUT_REACH.toFixed(4)}));
    }
    // Critically damped spring towards the wanted depth, solved exactly for
    // this step, so it stays stable at any frame rate.
    float w = ${CUT_SPRING.toFixed(1)};
    float x0 = c.r - want;
    float k0 = c.g + w * x0;
    float e = exp(-w * uDt);
    float x = (x0 + k0 * uDt) * e;
    float v = (c.g - w * k0 * uDt) * e;
    gl_FragColor = vec4(want + x, v, want, 1.0);
  }
`;

/* Where a crystal is this frame: on its way in, then home with its own small
   drift and a breath that runs outward through the cloud, or on its way to
   or held in a figure. The cut moves the crystals in view space, so it
   works the same from every angle and in every figure. */
const PLACE = /* glsl */ `
  attribute vec3 aFrom;
  attribute vec3 aSurf;
  attribute vec3 aFacet;
  attribute vec4 aSeed;
  attribute float aDepth;
  attribute vec4 aTarget;
  attribute vec3 aTargetN;
  uniform float uTime;
  uniform float uMorph;
  uniform mat3 uFace;
  uniform float uReveal;
  uniform float uDrift;
  uniform vec2 uTan;
  uniform sampler2D uField;
  uniform vec2 uFieldTexel;
  uniform float uAspect;
  // Set by viewPos: crystals that sit right on the line of a cut are hidden,
  // since they may still swap sides there, and cutDepth says how deep a cut
  // runs through this spot (0 when there is none).
  float cutFade;
  float cutDepth;
  // How far this crystal is on its way into the current figure, set by
  // placeCrystal.
  float morphK;

  vec3 placeCrystal(out float arrived) {
    float local = clamp((uReveal - aSeed.z) / 0.62, 0.0, 1.0);
    arrived = local;
    float e = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
    // Crystals near the figure's middle set off first, so a figure grows
    // out to its tips and melts back from them. Each one eases in and out
    // on its own, without any overshoot.
    float m = clamp((uMorph - 0.34 * aTarget.w) / 0.66, 0.0, 1.0);
    m = m * m * m * (m * (m * 6.0 - 15.0) + 10.0);
    morphK = m;
    vec3 p = mix(aFrom, mix(position, uFace * aTarget.xyz, m), e);
    // A slow curl around the upright axis on the way in.
    float a = (1.0 - e) * aSeed.w;
    float c = cos(a);
    float s = sin(a);
    p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
    float ph = aSeed.y * 6.2831;
    float breath = 0.016 * sin(uTime * 0.75 - aDepth * 4.0);
    vec3 drift = vec3(
      sin(uTime * 0.53 + ph),
      sin(uTime * 0.41 + ph * 1.7),
      sin(uTime * 0.61 + ph * 2.3)
    ) * (0.005 + 0.012 * aSeed.x + 0.02 * (1.0 - min(aDepth, 1.0)));
    // In flight the crystals loosen a little, like powder carried by air.
    drift *= 0.30 + 2.0 * m * (1.0 - m);
    return p * (1.0 + breath * uDrift * e * 0.25) + drift * uDrift * e;
  }

  // Fade the gathering cloud before it can meet the canvas edges.
  float atmosphereFade(vec4 mv) {
    vec4 clip = projectionMatrix * mv;
    float radius = length(clip.xy / max(clip.w, 0.0001));
    float softEdge = 1.0 - smoothstep(0.66, 0.96, radius);
    return mix(softEdge, 1.0, smoothstep(0.7, 1.0, uReveal));
  }

  vec3 surfaceNormal() {
    vec3 n = mix(normalize(aSurf), uFace * aTargetN, morphK);
    return n / max(length(n), 1e-4);
  }

  vec4 viewPos(vec3 p) {
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    cutFade = 1.0;
    cutDepth = 0.0;
    vec4 clip = projectionMatrix * mv;
    vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
    vec4 f = texture2D(uField, uv);
    float s = f.r * mix(1.0, 0.88, uMorph);
    cutDepth = s;
    if (s < 0.004) return mv;

    // Downhill on the ridge, measured with the aspect taken out so the
    // direction is square to the stroke on any canvas.
    vec2 e = uFieldTexel;
    vec2 g = vec2(
      texture2D(uField, uv + vec2(e.x, 0.0)).r - texture2D(uField, uv - vec2(e.x, 0.0)).r,
      texture2D(uField, uv + vec2(0.0, e.y)).r - texture2D(uField, uv - vec2(0.0, e.y)).r
    ) / (2.0 * e);
    g.x /= uAspect;
    float slope = length(g);
    vec2 away = -g / max(slope, 1e-5);

    // A step back towards the ridge: if the field does not rise there, the
    // crystal sits on the line itself and fades out until it has settled
    // on one side.
    float back = e.y * 1.6;
    float up = texture2D(uField, uv - vec2(away.x / uAspect, away.y) * back).r - s;
    float onLine = clamp(up / max(slope * back, 1e-5), -1.0, 1.0);
    cutFade = mix(1.0, smoothstep(-0.1, 0.75, onLine), smoothstep(0.03, 0.2, s));

    // How far it steps aside: eased in and out of the depth, so the edge
    // of the disturbed band blends into still powder and a closing cut
    // starts and ends softly. Every crystal goes at least the full width,
    // which keeps the channel clean; a few fine ones are thrown further and
    // drift up a touch, and all of them overshoot a little while the cut
    // is still opening.
    float h = fract(aSeed.y * 13.71 + aSeed.w * 5.13);
    float h2 = fract(aSeed.y * 7.37 + aSeed.x * 3.91);
    // About one crystal in six lets go early as the cut heals and runs back
    // into the channel ahead of the walls, like powder trickling in.
    float late = step(0.83, h2) * (0.35 + 0.65 * fract(h2 * 17.3));
    float x = clamp((s - 0.45 * late) / (1.25 - 0.45 * late), 0.0, 1.0);
    float open = mix(x, x * x * (3.0 - 2.0 * x), 0.6);
    float fine = step(0.86, h) * (1.0 - aSeed.x);
    float puff = clamp(f.g / ${CUT_SPRING.toFixed(1)}, 0.0, 1.0);
    // The walls are not ruled lines: the width wanders slowly along the cut.
    float wander = sin(uv.x * 71.0 + uv.y * 29.0) * sin(uv.y * 53.0 - uv.x * 37.0 + 1.3);
    float reach = ${CUT_OPEN.toFixed(4)} * (1.0 + 0.14 * wander) * (open * (1.0 + 0.16 * aSeed.y + 0.85 * fine) + puff * (0.35 + 1.6 * fine));
    vec2 shift = vec2(away.x / uAspect, away.y) * reach * 2.0;
    shift.y += ${CUT_OPEN.toFixed(4)} * fine * (0.5 * open + 1.2 * puff);
    vec2 toView = uTan * -mv.z;
    mv.xy += shift * toView;
    // A little depth, so the walls of the cut read as loose crystals.
    mv.z += length(shift * toView) * (h - 0.5) * 0.9;
    return mv;
  }
`;

const CRYSTAL_VERT = /* glsl */ `
  uniform vec3 uCam;
  uniform vec3 uLight;
  uniform vec3 uMid;
  uniform vec3 uDeep;
  uniform vec3 uLightTone;
  uniform float uGlow;
  uniform float uSpark;
  uniform float uPx;
  varying vec3 vBody;
  varying vec3 vFace;
  varying float vAlpha;
  varying float vSpec;
  ${PLACE}
  void main() {
    float arrived;
    vec3 p = placeCrystal(arrived);
    vec3 N = surfaceNormal();
    vec3 V = normalize(uCam - p);
    vec3 L = normalize(uLight);
    vec3 H = normalize(L + V);
    float skin = smoothstep(0.72, 0.97, aDepth);
    float facing = dot(N, V);

    // Each crystal has a darker body and a lit face. On a pale ground a
    // crystal that is only white disappears, so even the brightest keeps a
    // cool blue grey edge, and the faces away from the key light go deep
    // slate. That split carries the form of the lump.
    float wrapL = pow(clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0), 1.4);
    wrapL = mix(0.45, wrapL, skin);
    vec3 shade = vec3(0.42, 0.37, 0.27);
    vec3 lit = vec3(0.89, 0.84, 0.70);
    vec3 face = mix(shade, lit, wrapL);
    vec3 body = mix(shade * 0.9, vec3(0.70, 0.65, 0.53), wrapL);
    // Along the outline the shell is seen edge on: a touch darker, so the
    // silhouette stays crisp against the background.
    float edge = (1.0 - smoothstep(0.0, 0.45, abs(facing))) * skin;
    face = mix(face, body, edge * 0.5);

    // Core light: crystals near the middle take the accent, the very centre
    // lifts to its pale tone. The light is carried by crystals, not a blur.
    float r2 = dot(p, p);
    float g = exp(-r2 * 6.5) * uGlow;
    float hot = exp(-r2 * 20.0) * uGlow;
    // In a figure the light steps back a little, so its faces and arms keep
    // their own light and shade.
    float figureLight = 0.65;
    float tint = clamp(g * 1.5, 0.0, 0.92) * figureLight;
    vec3 glowCol = mix(uMid, uLightTone, smoothstep(0.2, 0.85, hot));
    face = mix(face, mix(glowCol, vec3(1.0), smoothstep(0.45, 1.0, hot) * 0.7), tint);
    body = mix(body, mix(uDeep, uMid, 0.6), tint * 0.85);

    // The skin in front of the core is lit from behind, like milky ice held
    // against a lamp: paler and tinted, so the middle glows instead of
    // turning into the densest, darkest spot.
    vec3 axis = normalize(uCam);
    vec3 perp = p - dot(p, axis) * axis;
    float through = exp(-dot(perp, perp) * 7.0) * uGlow * skin * step(0.0, dot(p, axis)) * figureLight;
    face = mix(face, mix(uLightTone, vec3(1.0), 0.25), through * 0.8);
    body = mix(body, uMid, through * 0.7);

    // Crystals on the far side are seen through the glow: fainter and
    // tinted, so the light sits in front of them.
    float behind = (1.0 - smoothstep(-0.4, 0.05, dot(p, normalize(uCam)))) * skin;
    // A figure can be thin (the flake is a plate), so there the side that
    // faces away is what lies behind.
    behind = (1.0 - smoothstep(-0.3, 0.1, facing)) * skin;
    face = mix(face, uMid, behind * 0.3 * uGlow);
    body = mix(body, uMid, behind * 0.3 * uGlow);

    float tw = 0.5 + 0.5 * sin(uTime * (1.6 + 4.0 * aSeed.x) + aSeed.y * 40.0);
    vSpec = pow(max(dot(normalize(aFacet), H), 0.0), 6.0) * smoothstep(0.0, 0.3, facing) * skin * tw * uSpark;

    vFace = face;
    vBody = body;
    vAlpha = mix(0.72, 0.97, max(skin, tint)) * (1.0 - behind * 0.72) * smoothstep(0.02, 0.50, arrived);

    vec4 mv = viewPos(p);
    vAlpha *= cutFade * atmosphereFade(mv);
    gl_Position = projectionMatrix * mv;
    float size = 1.1 + 1.5 * aSeed.x * aSeed.x * aSeed.x + 0.4 * tint;
    gl_PointSize = uPx * size * (5.7 / -mv.z) * (1.0 + 0.7 * vSpec);
  }
`;

const CRYSTAL_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vBody;
  varying vec3 vFace;
  varying float vAlpha;
  varying float vSpec;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    // A hard round crystal: the lit face in the middle, its darker body as a
    // thin ring, and only a hair of soft edge. Crisp at any size, no bloom.
    float disc = 1.0 - smoothstep(0.7, 0.92, d);
    float face = 1.0 - smoothstep(0.5, 0.78, d);
    vec3 c = mix(vBody, vFace, face);
    c = mix(c, vec3(1.0), clamp(vSpec * 2.2, 0.0, 1.0) * face);
    float a = disc * vAlpha;
    gl_FragColor = vec4(c * a, a);
  }
`;

const SPARK_VERT = /* glsl */ `
  uniform vec3 uCam;
  uniform vec3 uLight;
  uniform float uSpark;
  uniform float uPx;
  varying float vFlash;
  ${PLACE}
  void main() {
    float arrived;
    vec3 p = placeCrystal(arrived);
    vec3 V = normalize(uCam - p);
    vec3 H = normalize(normalize(uLight) + V);
    float facing = smoothstep(0.05, 0.35, dot(surfaceNormal(), V));
    float tw = 0.35 + 0.65 * sin(uTime * (2.2 + 4.5 * aSeed.x) + aSeed.y * 31.0);
    vFlash = pow(max(dot(normalize(aFacet), H), 0.0), 3.2) * facing * max(tw, 0.0) * uSpark;
    vec4 mv = viewPos(p);
    // Glints on the freshly cut walls would throw their rays across the
    // channel, so they rest until it has closed.
    vFlash *= cutFade * atmosphereFade(mv) * smoothstep(0.3,0.8,arrived) * (1.0 - 0.9 * smoothstep(0.0, 0.25, cutDepth));
    gl_Position = projectionMatrix * mv;
    gl_PointSize = vFlash > 0.035 ? uPx * min(6.0 + 40.0 * pow(vFlash, 1.2), 34.0) : 0.0;
  }
`;

const SPARK_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uLightTone;
  uniform vec3 uMid;
  varying float vFlash;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    // A hard pin of light with two hair thin rays. Thin rays keep it crisp
    // instead of a soft bloom.
    float r = length(uv);
    // A small hard pin with two long hair thin rays: a star of light, not a
    // bubble. The rays carry the sparkle on the pale ground; the pin keeps a
    // touch of the accent so it does not dissolve into white.
    float pin = 1.0 - smoothstep(0.035, 0.07, r);
    float rays = exp(-abs(uv.x) * 90.0) * (1.0 - smoothstep(0.0, 0.46, abs(uv.y)))
               + exp(-abs(uv.y) * 90.0) * (1.0 - smoothstep(0.0, 0.46, abs(uv.x)));
    float k = clamp(vFlash * 2.4, 0.0, 1.0);
    // White heart, rays in the accent: on a pale ground white rays vanish,
    // tinted ones still draw the star.
    vec3 c = mix(uMid * 0.92, vec3(1.0), pin);
    float a = clamp(pin + rays, 0.0, 1.0) * k;
    gl_FragColor = vec4(c * a, a);
  }
`;

/* The light in the middle, drawn first as a flat disc that always faces the
   camera. The crystals around it carry the shape; this only fills the gaps
   between them with colour. */
const CORE_VERT = /* glsl */ `
  uniform float uSize;
  varying vec2 vUv;
  void main() {
    vUv = position.xy;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += position.xy * uSize;
    gl_Position = projectionMatrix * mv;
  }
`;

const CORE_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uMid;
  uniform vec3 uLightTone;
  uniform float uGlow;
  varying vec2 vUv;
  void main() {
    float r2 = dot(vUv, vUv) * 4.0;
    float broad = exp(-r2 * 4.2);
    float heart = exp(-r2 * 16.0);
    vec3 c = mix(uMid, uLightTone, heart * 0.85);
    float rim = 1.0 - smoothstep(0.30,0.50,length(vUv));
    float a = (broad * 0.26 + heart * 0.34) * uGlow * rim;
    gl_FragColor = vec4(c * a, a);
  }
`;

/* ---------- scene ---------- */

// Rest pose: tipped forward and rolled a little, so the top catches the key
// light and the shape reads as a lump, not a disc.
const TILT_X = 0.5;
const TILT_Z = -0.2;
const REST_SPIN = 0.62;
// One turn in about 40 s.
const SPIN_SPEED = 0.075;
const LEAN = 0.12;
const REVEAL_SECONDS = 1.35;
// Short rests, fluid morphs and readable holds keep the symbols coming.
const FIRST_REST_SECONDS = 1.1;
const REST_SECONDS = 1.3;
const FLOW_SECONDS = 1.85;
const HOLD_SECONDS = 3.8;
// Matched with the lump as it stands shortly before the flow, so the
// pairing still fits the turned cloud when it sets off.
const MATCH_LEAD = 0.65;
// Depth bands that are matched separately, skin to skin, inside to inside.
const BAND_EDGES = [0.5, 0.75, 0.9, 0.96, 0.985, 1];
const FOV = 24;
const KEY_LIGHT = new Vector3(-0.55, 0.75, 0.55).normalize();




// Fewer crystals on narrow screens: the shape is smaller there, so the same
// density needs fewer of them, and phones get the lighter load.
function crystalCount() {
  const w = window.innerWidth;
  if (w < 640) return 12000;
  if (w < 1100) return 18000;
  return 24000;
}

function buildScene(
  host                ,
  opts





   ,
)             {
  const renderer = new WebGLRenderer({
    alpha: true,
    antialias: false,
    powerPreference: "high-performance",
  });
  const dpr = Math.min(window.devicePixelRatio || 1, 1.65);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  host.append(canvas);
  let disposing=false;
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();if(!disposing)opts.onFailure();});

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
  camera.position.set(0, 0, 4.7);

  const colors = palette(opts.accent);
  const v3 = (c                          ) => new Vector3(c[0], c[1], c[2]);

  const count = crystalCount();
  // Glints grow more slowly than the crystals, so the sparkle stays as
  // sparse as before while the body gets denser.
  const { cloud, sparks, home, depths, seed, pick } = frostCloud(count, Math.round(count * 0.28));

  /* The cut field: two half float targets that take turns, one read while
     the other is written. Without float targets the cut simply stays off. */
  const fieldOk =
    renderer.extensions.has("EXT_color_buffer_float") ||
    renderer.extensions.has("EXT_color_buffer_half_float");
  const makeField = () =>
    new WebGLRenderTarget(FIELD_SIZE, FIELD_SIZE, {
      type: HalfFloatType,
      format: RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
  let fieldRead = makeField();
  let fieldWrite = makeField();

  // One set of uniforms for every layer, so all read the same light, eye,
  // clock and pointer.
  const shared = {
    uTime: { value: 2.4 },
    uReveal: { value: opts.reduce ? 1 : 0 },
    uDrift: { value: opts.reduce ? 0 : 1 },
    uTan: { value: new Vector2(1, 1) },
    uField: { value: fieldRead.texture },
    uFieldTexel: { value: new Vector2(1 / FIELD_SIZE, 1 / FIELD_SIZE) },
    uAspect: { value: 1 },
    uCam: { value: new Vector3() },
    uLight: { value: new Vector3() },
    uGlow: { value: opts.reduce ? (opts.dark ? 0.30 : 1) : 0 },
    uSpark: { value: opts.reduce ? (opts.dark ? 0.45 : 1) : 0 },
    uPx: { value: dpr },
    uMid: { value: v3(colors.mid) },
    uDeep: { value: v3(colors.deep) },
    uLightTone: { value: v3(colors.light) },
    uMorph: { value: 0 },
    uFace: { value: new Matrix3() },
  };

  const coreGeo = new PlaneGeometry(1, 1);
  const coreMat = new ShaderMaterial({
    vertexShader: CORE_VERT,
    fragmentShader: CORE_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    premultipliedAlpha: true,
    uniforms: { ...shared, uSize: { value: 1.15 } },
  });
  const core = new Mesh(coreGeo, coreMat);
  core.renderOrder = 0;

  const crystalMat = new ShaderMaterial({
    vertexShader: CRYSTAL_VERT,
    fragmentShader: CRYSTAL_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    premultipliedAlpha: true,
    uniforms: shared,
  });
  const crystals = new Points(cloud, crystalMat);
  crystals.renderOrder = 1;
  crystals.frustumCulled = false;

  const sparkMat = new ShaderMaterial({
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    premultipliedAlpha: true,
    uniforms: shared,
  });
  const glints = new Points(sparks, sparkMat);
  glints.renderOrder = 2;
  glints.frustumCulled = false;

  // lean (pointer) > tilt (fixed axis) > spin (turns) > frost
  const lean = new Group();
  const tilt = new Group();
  const spin = new Group();
  tilt.rotation.set(TILT_X, 0, TILT_Z);
  spin.rotation.y = REST_SPIN;
  spin.add(core, crystals, glints);
  tilt.add(spin);
  lean.add(tilt);
  scene.add(lean);

  const fieldMat = new ShaderMaterial({
    vertexShader: FIELD_VERT,
    fragmentShader: FIELD_FRAG,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    uniforms: {
      uPrev: { value: fieldRead.texture },
      uTexel: { value: new Vector2(1 / FIELD_SIZE, 1 / FIELD_SIZE) },
      uAspect: shared.uAspect,
      uDt: { value: 0 },
      uBlur: { value: 0 },
      uSeg: { value: new Vector4() },
      uSegS: { value: new Vector2() },
      uPaint: { value: 0 },
    },
  });
  const fieldGeo = new PlaneGeometry(2, 2);
  const fieldQuad = new Mesh(fieldGeo, fieldMat);
  fieldQuad.frustumCulled = false;
  const fieldScene = new Scene();
  fieldScene.add(fieldQuad);
  const fieldCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Start both from a healed, all zero field.
  if (fieldOk) {
    for (const target of [fieldRead, fieldWrite]) {
      renderer.setRenderTarget(target);
      renderer.clear();
    }
    renderer.setRenderTarget(null);
  }

  const inverse = new Matrix4();
  const syncUniforms = () => {
    lean.updateMatrixWorld(true);
    inverse.copy(crystals.matrixWorld).invert();
    shared.uCam.value.copy(camera.position).applyMatrix4(inverse);
    shared.uLight.value.copy(KEY_LIGHT).transformDirection(inverse);
  };

  let running = false;
  let onScreen = false;
  let last = 0;
  let time = 2.4;
  let revealStart = -1;
  let reveal = opts.reduce ? 1 : 0;
  let leanX = 0;
  let leanY = 0;
  let turned = 0;
  // The stroke as the field sees it: the last pointer sample in clip space,
  // whether it was over the canvas, and the depth painted there.
  let prevX = 0;
  let prevY = 0;
  let prevOk = false;
  let prevDepth = 0;
  let speed = 0;
  let sinceMove = 0;
  // A rough copy of the deepest cut still open, kept on this side so the
  // cloud can hold still while it is cut and the field can rest once healed.
  let cutLevel = 0;
  let hold = 0;
  let quiet = 99;
  let lastCx = 0;
  let lastCy = 0;

  /* The figure cycle. Each figure is sampled once, the first time it comes
     up, and kept; the pairing with the crystals is made fresh just before
     each flow. Both run as small steps inside the frame loop, so they only
     work while the section is on screen, like everything else here. */
  let stage = "prepare";
  let stageTime = 0;
  let restFor = FIRST_REST_SECONDS;
  let figure = 0;
  let ready = -1;
  let morph = 0;
  let figurePoseTime = 0;
  let job                                   = null;
  const sampled                     = FIGURES.map(() => null);
  const match = new Int32Array(count);
  const seen3 = new Float32Array(count * 3);
  const posed = new Float32Array(count * 3);
  const bands = [0];
  for (let i = 0, b = 0; i < count; i++) {
    while (b < BAND_EDGES.length && depths[i] >= BAND_EDGES[b]) {
      bands.push(i);
      b++;
    }
  }
  bands.push(count);
  const turnM = new Matrix4();
  const spinM = new Matrix4();
  const poseM = new Matrix4();
  const faceM = new Matrix4();
  // Rotation of the lump inside the frame the pointer leans: tilt, then spin.
  const turnNow = () =>
    turnM.makeRotationFromEuler(tilt.rotation).multiply(spinM.makeRotationFromEuler(spin.rotation));

  function* prepare(f        )                            {
    let shape = sampled[f];
    if (!shape) {
      shape = { pos: new Float32Array(count * 3), nrm: new Float32Array(count * 3), reach: 1 };
      if(FIGURES[f].label) yield* sampleLabel(FIGURES[f].label ,depths,shape);
      else yield* sampleFigure(FIGURES[f], depths, shape);
      sampled[f] = shape;
    }
    rotateAll(home, turnNow(), seen3);
    figurePoseTime = 0;
    rotateAll(shape.pos, FIGURES[f].pose(figurePoseTime, poseM), posed);
    yield;
    yield* matchFigure(seen3, posed, bands, match);
    const target = cloud.getAttribute("aTarget")                   ;
    const targetN = cloud.getAttribute("aTargetN")                   ;
    const t4 = target.array                ;
    const n3 = targetN.array                ;
    for (let i = 0; i < count; i++) {
      const j = match[i] * 3;
      const x = shape.pos[j];
      const y = shape.pos[j + 1];
      const z = shape.pos[j + 2];
      // Sets off by its distance from the figure's middle, with a little
      // scatter so no hard front shows.
      const wait = 0.82 * Math.min(1, Math.hypot(x, y, z) / shape.reach) + 0.18 * seed[i * 4 + 1];
      t4.set([x, y, z, wait], i * 4);
      n3.set(shape.nrm.subarray(j, j + 3), i * 3);
    }
    const sparkTarget = sparks.getAttribute("aTarget")                   ;
    const sparkTargetN = sparks.getAttribute("aTargetN")                   ;
    const s4 = sparkTarget.array                ;
    const s3 = sparkTargetN.array                ;
    pick.forEach((i, k) => {
      s4.set(t4.subarray(i * 4, i * 4 + 4), k * 4);
      s3.set(n3.subarray(i * 3, i * 3 + 3), k * 3);
    });
    for (const attr of [target, targetN, sparkTarget, sparkTargetN]) attr.needsUpdate = true;
    ready = f;
  }

  // Runs the current job for a few milliseconds. The step cap keeps it
  // finite where the clock does not move during a frame.
  const work = () => {
    const until = performance.now() + 3;
    for (let n = 0; job && n < 48; n++) {
      const r = job.next();
      if (r.done) job = null;
      else if (r.value === true || performance.now() > until) break;
    }
  };

  // Keep the last complete figure as the source of the next morph.
  // The rounded-square home cloud is never shown between product forms.
  function commitFigure(){
    faceM.copy(turnNow()).transpose().multiply(FIGURES[figure].pose(figurePoseTime,poseM));
    const m=faceM.elements;
    const target=cloud.getAttribute('aTarget').array;
    const normals=cloud.getAttribute('aTargetN').array;
    const surface=cloud.getAttribute('aSurf').array;
    for(let i=0;i<count;i++){
      const a=i*4,b=i*3,x=target[a],y=target[a+1],z=target[a+2];
      home[b]=m[0]*x+m[4]*y+m[8]*z;
      home[b+1]=m[1]*x+m[5]*y+m[9]*z;
      home[b+2]=m[2]*x+m[6]*y+m[10]*z;
      const nx=normals[b],ny=normals[b+1],nz=normals[b+2];
      surface[b]=m[0]*nx+m[4]*ny+m[8]*nz;
      surface[b+1]=m[1]*nx+m[5]*ny+m[9]*nz;
      surface[b+2]=m[2]*nx+m[6]*ny+m[10]*nz;
    }
    const sparkPositions=sparks.getAttribute('position').array;
    const sparkSurface=sparks.getAttribute('aSurf').array;
    pick.forEach((i,k)=>{sparkPositions.set(home.subarray(i*3,i*3+3),k*3);sparkSurface.set(surface.subarray(i*3,i*3+3),k*3);});
    for(const geometry of [cloud,sparks]){geometry.getAttribute('position').needsUpdate=true;geometry.getAttribute('aSurf').needsUpdate=true;}
    morph=0;shared.uMorph.value=0;
  }
  const cycle = dt => {
    stageTime+=dt;
    if(stage==='prepare'){
      if(!job&&ready!==figure)job=prepare(figure);
      work();
      if(ready===figure){stage='in';stageTime=0;}
    }else if(stage==='in'){
      morph=Math.min(1,stageTime/FLOW_SECONDS);
      if(morph>=1){stage='hold';stageTime=0;}
    }else if(stage==='hold'&&stageTime>=HOLD_SECONDS){
      commitFigure();
      figure=(figure+1)%FIGURES.length;ready=-1;
      stage='prepare';stageTime=0;job=prepare(figure);
    }
  };

  const stepField = (dt        , paint         ) => {
    const u = fieldMat.uniforms;
    u.uPrev.value = fieldRead.texture;
    u.uDt.value = dt;
    u.uBlur.value = 1 - Math.exp(-dt * 8);
    u.uPaint.value = paint ? 1 : 0;
    renderer.setRenderTarget(fieldWrite);
    renderer.render(fieldScene, fieldCam);
    renderer.setRenderTarget(null);
    const done = fieldRead;
    fieldRead = fieldWrite;
    fieldWrite = done;
    shared.uField.value = fieldRead.texture;
  };

  const frame = (now        ) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    if(stage==='hold')figurePoseTime+=dt;
    if (revealStart >= 0 && reveal < 1) {
      reveal = Math.min(1, Math.max(0, (now - revealStart) / 1000 / REVEAL_SECONDS));
    }
    // The cloud gathers from a touch smaller and further turned. While a
    // cut is open it nearly stops turning and leaning, so the crystals do
    // not drift through the channel and swap sides.
    const settle = 1 - Math.pow(1 - reveal, 3);
    hold += (smoothstep(0.05, 0.6, cutLevel) - hold) * (1 - Math.exp(-dt * 4));
    turned += dt * SPIN_SPEED * (1 - 0.75 * hold);
    spin.rotation.y = REST_SPIN + turned - (1 - settle) * 0.9;
    spin.scale.setScalar(0.92 + 0.08 * settle);
    spin.position.y = Math.sin(time * 0.7) * 0.03;

    const p = opts.pointer.current ?? { x: 0, y: 0, cx: 0, cy: 0, active: false };
    const k = 1 - Math.exp(-dt * 3 * (1 - 0.7 * hold));
    leanX += ((p.active ? p.y * LEAN : 0) - leanX) * k;
    leanY += ((p.active ? p.x * LEAN : 0) - leanY) * k;
    lean.rotation.set(leanX, leanY, 0);

    // The pointer in the canvas's own clip space, used as it is: the cut
    // follows the hand exactly. Each frame paints one segment from the last
    // sample to this one, and only when both lie over the canvas, so a
    // pointer that leaves and comes back elsewhere never draws a line
    // across the cloud. Speed is measured between real moves, so frames
    // without a pointer event do not dent the cut.
    let paint = false;
    cutLevel = Math.max(0, cutLevel - CUT_SINK * dt);
    sinceMove += dt;
    if (p.active) {
      const r = canvas.getBoundingClientRect();
      if (r.width && r.height) {
        const nx = ((p.cx - r.left) / r.width) * 2 - 1;
        const ny = -(((p.cy - r.top) / r.height) * 2 - 1);
        const inside = Math.abs(nx) < 1 && Math.abs(ny) < 1;
        if (inside && prevOk) {
          // Only a real pointer move cuts. When the page scrolls under a
          // resting pointer, the canvas moves, not the hand.
          const moved = p.cx !== lastCx || p.cy !== lastCy;
          const step = moved ? Math.hypot(nx - prevX, ny - prevY) : 0;
          if (step > 1e-4) {
            const raw = step / Math.max(sinceMove, 1 / 240);
            speed += (raw - speed) * (1 - Math.exp(-sinceMove * 30));
            sinceMove = 0;
          } else if (sinceMove > 0.06) {
            speed *= Math.exp(-dt * 12);
          }
          // A faster stroke cuts deeper and stays open longer; a slow one
          // only combs the surface. A fresh stroke starts from nothing, so
          // the cut tapers in where the blade enters.
          const depth = fieldOk ? CUT_PEAK * (1 - Math.exp(-speed / 1.6)) * settle * (1 - 0.10 * morph) : 0;
          if (step > 1e-4 && step < 1.2 && Math.max(depth, prevDepth) > 0.01) {
            fieldMat.uniforms.uSeg.value.set(
              prevX * 0.5 + 0.5,
              prevY * 0.5 + 0.5,
              nx * 0.5 + 0.5,
              ny * 0.5 + 0.5,
            );
            fieldMat.uniforms.uSegS.value.set(prevDepth, depth);
            paint = true;
            cutLevel = Math.max(cutLevel, depth);
          }
          prevDepth = depth;
        } else {
          speed = 0;
          prevDepth = 0;
          sinceMove = 0;
        }
        prevOk = inside;
        prevX = nx;
        prevY = ny;
        lastCx = p.cx;
        lastCy = p.cy;
      }
    } else {
      prevOk = false;
    }
    // Step the field while a cut is open and a moment after, for the spring
    // to come to rest; a healed field is all zeros and needs no work.
    quiet = paint || cutLevel > 0 ? 0 : quiet + dt;
    if (fieldOk && quiet < 1.2) stepField(dt, paint);
    else if (fieldOk && quiet - dt < 1.2) {
      for (const target of [fieldRead, fieldWrite]) { renderer.setRenderTarget(target); renderer.clear(); }
      renderer.setRenderTarget(null);
    }

    // The figures start once the cloud has landed. An open cut pauses the
    // cycle, so crystals do not flow through a channel while it is open.
    if (reveal >= 1) {
      const healing = cutLevel > 0.03 || quiet < 0.18;
      cycle(dt * (stage === "hold" && healing ? 0 : 1));
    }
    host.dataset.cutLevel = cutLevel.toFixed(3);
    shared.uMorph.value = morph;
    host.dataset.morphStage = stage;
    host.dataset.figure = String(figure);
    host.dataset.figureKey=FIGURES[figure].key;

    if (morph > 0) {
      // The figure is held in the frame the pointer leans, independent of
      // how far the lump has turned: undo tilt and spin, then pose it.
      FIGURES[figure].pose(figurePoseTime, poseM);
      faceM.copy(turnNow()).transpose().multiply(poseM);
      shared.uFace.value.setFromMatrix4(faceM);
    }

    shared.uTime.value = time;
    shared.uReveal.value = reveal;
    // The core light comes up as the crystals land, then breathes slowly.
    const ignite = Math.min(1, Math.max(0, (reveal - 0.3) / 0.7));
    shared.uGlow.value = ignite * ignite * (0.9 + 0.1 * Math.sin(time * 0.85)) * (opts.dark ? 0.30 : 1);
    shared.uSpark.value = Math.min(1, Math.max(0, (reveal - 0.6) / 0.4)) * (opts.dark ? 0.48 : 1);

    syncUniforms();
    renderer.render(scene, camera);
  };

  const renderStill = () => {
    spin.rotation.y = REST_SPIN;
    spin.position.y = 0;
    syncUniforms();
    renderer.render(scene, camera);
  };

  function run() {
    if (opts.reduce || running || !onScreen || document.hidden || !opts.active()) return;
    running = true;
    last = performance.now();
    renderer.setAnimationLoop(frame);
  }
  function stop() {
    if (!running) return;
    running = false;
    renderer.setAnimationLoop(null);
  }

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    shared.uAspect.value = w / h;
    const t = Math.tan(((FOV / 2) * Math.PI) / 180);
    shared.uTan.value.set(t * camera.aspect, t);
    // Crystal size follows the canvas, and grows where there are fewer
    // crystals, so a phone shows the same closed surface as a desktop.
    // Size falls a little more slowly than the count rises, so more
    // crystals read as a denser body, not only as a finer one.
    shared.uPx.value =
      dpr * Math.min(1.25, Math.max(0.7, h / 560)) * Math.sqrt(31500 / count) * 1.17;
    if (opts.reduce) renderStill();
    else if (!running) frame(performance.now());
  };
  {
    // Assemble directly into the first product, including on a reduced-motion visit.
    stageTime=0;
    const stillJob=prepare(0);let complete=false;
    for(let step=0;step<20000&&!complete;step++)complete=!!stillJob.next().done;
    morph=1;shared.uMorph.value=1;stage='hold';
    faceM.copy(turnNow()).transpose().multiply(FIGURES[0].pose(0,poseM));shared.uFace.value.setFromMatrix4(faceM);
    host.dataset.figureKey='jar';host.dataset.morphStage='hold';
  }
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(host);
  resize();

  const seen = new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    if (onScreen) run();
    else stop();
  });
  seen.observe(host);
  const onVisibility = () => (document.hidden ? stop() : run());
  document.addEventListener("visibilitychange", onVisibility);

  opts.onReady();

  return {
    pause: stop,
    resume: run,
    play: () => {
      if (revealStart < 0) revealStart = performance.now() + 120;
    },
    dispose: () => {
      disposing=true;
      stop();
      sizeObserver.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      coreGeo.dispose();
      coreMat.dispose();
      fieldGeo.dispose();
      fieldMat.dispose();
      fieldRead.dispose();
      fieldWrite.dispose();
      cloud.dispose();
      crystalMat.dispose();
      sparks.dispose();
      sparkMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

function hasWebGL() {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}


// Thin native-page bridge: no framework or layout changes are needed for the supplied renderer.
const host=document.getElementById('frostHost');
const sculpture=document.getElementById('frostArt');
const motionSetting=matchMedia('(prefers-reduced-motion: reduce)');
const pointer={current:{x:0,y:0,cx:0,cy:0,active:false}};
let sculptureScene=null,initializing=false,failed=false;
const active=()=>document.body.dataset.view==='arrival'&&!document.hidden&&!document.querySelector('dialog[open]')&&!window.__menuOpen?.()&&window.__homecareEntranceReady!==false;
function fallback(){
  if(failed)return;failed=true;
  sculpture.dataset.renderer='fallback';host.dataset.playing='false';
  if(sculptureScene){const old=sculptureScene;sculptureScene=null;old.dispose();}
}

async function initialize(){
  if(sculptureScene||initializing||failed||!active())return;
  initializing=true;
  try {
    await document.fonts.ready;
    if(!active())return;
    if(!hasWebGL()){fallback();return;}
    sculptureScene=buildScene(host,{
      accent:'#C9A84C',dark:true,reduce:motionSetting.matches,pointer,active,
      onReady:()=>{sculpture.dataset.renderer='webgl';},
      onFailure:fallback
    });
    if(window.__homecareEntranceReady!==false)sculptureScene.play();
    sync();
  }catch(error){console.warn('Homecare sculpture uses the still product fallback.',error);fallback();}
  finally {initializing=false;}
}
function sync(){
  pointer.current.active=false;
  host.dataset.playing=String(active()&&!motionSetting.matches&&!failed);
  if(sculptureScene){if(active()){if(window.__homecareEntranceReady!==false)sculptureScene.play();sculptureScene.resume();}else sculptureScene.pause();}
  else if(active())initialize();
}
function move(event){
  if(motionSetting.matches||failed)return;
  if(event.pointerType!=='mouse'&&!event.buttons)return;
  const r=sculpture.getBoundingClientRect(),p=pointer.current;
  p.x=((event.clientX-r.left)/r.width)*2-1;p.y=((event.clientY-r.top)/r.height)*2-1;
  p.cx=event.clientX;p.cy=event.clientY;p.active=true;
}
sculpture.addEventListener('pointermove',move);
sculpture.addEventListener('pointerdown',event=>{if(event.pointerType!=='mouse'){sculpture.setPointerCapture(event.pointerId);move(event);}});
for(const type of ['pointerleave','pointerup','pointercancel'])sculpture.addEventListener(type,()=>{pointer.current.active=false;});
addEventListener('homecare:viewchange',sync);
addEventListener('homecare:menuchange',sync);
addEventListener('homecare:intro-end',sync);
document.addEventListener('visibilitychange',sync);
document.querySelectorAll('dialog').forEach(dialog=>{dialog.addEventListener('toggle',sync);dialog.addEventListener('close',sync);});
motionSetting.addEventListener('change',()=>{
  if(sculptureScene){const old=sculptureScene;sculptureScene=null;old.dispose();}
  failed=false;sculpture.dataset.renderer='pending';sync();
});
addEventListener('pagehide',()=>{if(sculptureScene)sculptureScene.pause();});
addEventListener('pageshow',sync);
sync();
