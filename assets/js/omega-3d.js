(() => {
  'use strict';

  /* Interactive 3D Architectural Model for OMEGA — The Precision of Time
     Zero external dependencies. Lazy-starts on scroll into view for top Lighthouse performance.
     Built directly from photo-verified CAD geometry of the real sculpture:
       - 3 identical right-triangle ruby cast PMMA wings (W:H = 0.364) at exact 120° intervals
       - All 46 photo-traced laser-cut cutouts across all 6 motif families per wing
       - Clear acrylic 3-channel bolted central hub housing the warm-white LED spine
       - Exact 8-Omega (Ω) radial interlocking rosette finial on its vertical slot-in stem */

  const shell = document.querySelector('.js-omega-3d');
  if (!shell) return;

  const canvas = shell.querySelector('.js-omega-3d-canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let mode = 'sculpture'; // 'sculpture' | 'blueprint' | 'wireframe'
  let autoRotate = !prefersReducedMotion;
  let exploded = false;
  let explodeT = 0;

  let yaw = 0.52;
  let pitch = 0.18;
  let velYaw = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let visible = false;
  let rafId = 0;
  let time = 0;

  // True measured sculpture proportions: wing H = 1.96, wing base width W = H * 0.364 = 0.713
  const TREE_H = 1.96;
  const HUB_R = 0.036;
  const WING_W = TREE_H * 0.364;
  const BASE_Y = -TREE_H * 0.5;
  const TOP_Y = TREE_H * 0.5;
  const FINIAL_R = 0.165;
  const FINIAL_Y = TOP_Y + FINIAL_R * 1.18;

  // 3 radial wings at exact 120° intervals
  const WING_ANGLES = [
    Math.PI * 0.5,
    Math.PI * 0.5 + (Math.PI * 2) / 3,
    Math.PI * 0.5 + (Math.PI * 4) / 3,
  ];

  // Exact 46 photo-verified cutouts from rectified IMG_0135: [u (0..1), v (0..1), r (frac of WING_W), type]
  // Type codes: 0=omega, 1=scallop, 2=gear_4bridge, 3=wheel_8spoke, 4=wheel_4cross, 5=gear_6spoke
  const EXACT_MOTIFS = [
    [0.034, 0.915, 0.028, 0], [0.042, 0.876, 0.032, 0], [0.064, 0.836, 0.052, 1],
    [0.118, 0.793, 0.044, 0], [0.074, 0.748, 0.056, 0], [0.095, 0.692, 0.078, 3],
    [0.232, 0.642, 0.086, 4], [0.068, 0.620, 0.050, 1], [0.165, 0.566, 0.104, 3],
    [0.346, 0.556, 0.048, 0], [0.074, 0.512, 0.050, 0], [0.308, 0.490, 0.118, 2],
    [0.095, 0.460, 0.078, 3], [0.440, 0.432, 0.090, 5], [0.238, 0.415, 0.084, 4],
    [0.090, 0.390, 0.048, 1], [0.530, 0.380, 0.052, 1], [0.328, 0.372, 0.040, 0],
    [0.175, 0.336, 0.104, 3], [0.442, 0.338, 0.076, 5], [0.600, 0.324, 0.042, 0],
    [0.082, 0.286, 0.046, 0], [0.538, 0.278, 0.078, 3], [0.308, 0.268, 0.118, 2],
    [0.095, 0.240, 0.076, 3], [0.658, 0.238, 0.054, 0], [0.478, 0.214, 0.086, 5],
    [0.232, 0.194, 0.078, 4], [0.654, 0.180, 0.076, 1], [0.096, 0.176, 0.046, 1],
    [0.398, 0.174, 0.040, 0], [0.536, 0.152, 0.036, 0], [0.312, 0.146, 0.036, 0],
    [0.172, 0.120, 0.104, 3], [0.446, 0.120, 0.082, 5], [0.592, 0.112, 0.042, 0],
    [0.742, 0.118, 0.102, 3], [0.062, 0.086, 0.038, 0], [0.535, 0.066, 0.078, 3],
    [0.296, 0.052, 0.114, 2], [0.095, 0.044, 0.076, 3], [0.732, 0.044, 0.076, 3],
    [0.875, 0.044, 0.042, 3], [0.462, 0.022, 0.046, 3], [0.608, 0.024, 0.038, 0],
    [0.855, 0.014, 0.030, 0],
  ];

  // Precompute normalized unit polygons for fast 60fps 3D projection
  function makeGearUnit(teeth, innerRatio, phase) {
    const pts = [];
    const steps = teeth * 4;
    for (let i = 0; i < steps; i++) {
      const a = phase + (i / steps) * Math.PI * 2;
      const rad = (i % 4 === 1 || i % 4 === 2) ? 1 : innerRatio;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    return pts;
  }

  function makeCircleUnit(n, rad) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    return pts;
  }

  const GEAR_12 = makeGearUnit(12, 0.78, 0);
  const GEAR_16 = makeGearUnit(16, 0.85, 0);
  const GEAR_6  = makeGearUnit(6, 0.74, Math.PI / 6);
  const SCALLOP_12 = makeGearUnit(12, 0.84, 0);
  const CIRCLE_14 = makeCircleUnit(14, 0.56);
  const HUB_CIRCLE = makeCircleUnit(10, 0.26);

  // Precompute upright serifed Omega (Ω) unit polyline (feet at bottom y=-0.76, dome at top y=+0.92)
  const OMEGA_UNIT = (() => {
    const pts = [[-0.90, -0.76], [-0.42, -0.76]];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      // Sweep clockwise from bottom-left (236°) over top dome (90°) to bottom-right (-56°)
      const a = (236 - (i / steps) * 292) * (Math.PI / 180);
      pts.push([Math.cos(a) * 0.84, Math.sin(a) * 0.84 + 0.08]);
    }
    pts.push([0.42, -0.76], [0.90, -0.76]);
    return pts;
  })();

  // Precompute exact 8-Omega radial rosette finial polylines (local 2D coords normalized to FINIAL_R)
  const FINIAL_GLYPHS = (() => {
    const glyphs = [];
    const rc = FINIAL_R * 0.465;
    const ro = FINIAL_R * 0.465;
    const gap = (24 * Math.PI) / 180;
    const fy = rc + ro * Math.cos(gap);
    const fxIn = ro * Math.sin(gap);
    const fxOut = ro * 0.87;

    for (let k = 0; k < 8; k++) {
      const ang = (k * 45 - 90) * (Math.PI / 180);
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const toLocal = (lx, ly) => [ly * ca - lx * sa, ly * sa + lx * ca];

      const pts = [toLocal(-fxOut, fy), toLocal(-fxIn, fy)];
      const n = 22;
      for (let i = n; i >= 0; i--) {
        const a = gap + (i / n) * (Math.PI * 2 - 2 * gap);
        pts.push(toLocal(Math.sin(a) * ro, rc + Math.cos(a) * ro));
      }
      pts.push(toLocal(fxIn, fy), toLocal(fxOut, fy));
      glyphs.push(pts);
    }
    return glyphs;
  })();

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function project(x, y, z, w, h) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);

    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;

    const camDist = 3.85;
    const fov = Math.min(w, h) * 1.15;
    const scale = fov / (camDist - z2);
    return {
      x: w * 0.5 + x1 * scale,
      y: h * 0.56 - y2 * scale,
      z: z2,
      scale,
    };
  }

  function drawBlueprintGrid(w, h) {
    ctx.save();
    ctx.strokeStyle = mode === 'blueprint'
      ? 'rgba(124, 196, 255, 0.08)'
      : 'rgba(34, 34, 34, 0.06)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let x = step; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlinth(w, h) {
    const segs = 54;
    const rad = (HUB_R + WING_W) * 1.12;
    const y = BASE_Y - 0.015 - explodeT * 0.14;

    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const p = project(Math.cos(a) * rad, y, Math.sin(a) * rad, w, h);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();

    if (mode === 'sculpture') {
      const center = project(0, y, 0, w, h);
      const grad = ctx.createRadialGradient(center.x, center.y, 6, center.x, center.y, rad * center.scale);
      grad.addColorStop(0, 'rgba(255, 226, 214, 0.30)');
      grad.addColorStop(0.55, 'rgba(181, 18, 27, 0.22)');
      grad.addColorStop(1, 'rgba(181, 18, 27, 0.03)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 235, 230, 0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (mode === 'blueprint') {
      ctx.fillStyle = 'rgba(124, 196, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(124, 196, 255, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = 'rgba(34, 34, 34, 0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 34, 34, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 3-Way 120° Y-plan footprint lines & equilateral triangle tips
    const p0 = project(0, y, 0, w, h);
    const tips = [];
    for (let k = 0; k < 3; k++) {
      const a = WING_ANGLES[k];
      const p1 = project(Math.cos(a) * (HUB_R + WING_W), y, Math.sin(a) * (HUB_R + WING_W), w, h);
      tips.push(p1);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = mode === 'sculpture'
        ? 'rgba(255, 200, 190, 0.26)'
        : mode === 'blueprint'
          ? 'rgba(124, 196, 255, 0.45)'
          : 'rgba(181, 18, 27, 0.30)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    if (mode !== 'sculpture') {
      ctx.beginPath();
      ctx.moveTo(tips[0].x, tips[0].y);
      ctx.lineTo(tips[1].x, tips[1].y);
      ctx.lineTo(tips[2].x, tips[2].y);
      ctx.closePath();
      ctx.strokeStyle = mode === 'blueprint' ? 'rgba(124, 196, 255, 0.22)' : 'rgba(34, 34, 34, 0.16)';
      ctx.setLineDash([3, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawCentralHubAndLed(w, h) {
    // Clear transparent acrylic 3-channel prism hub (proud ~20mm at apex) + vertical warm-white LED tube
    const topProud = TOP_Y + 0.025;
    const pBot = project(0, BASE_Y, 0, w, h);
    const pTop = project(0, topProud, 0, w, h);

    ctx.save();
    // 3 transparent acrylic prism corner ribs
    for (let k = 0; k < 3; k++) {
      const a = WING_ANGLES[k] + Math.PI / 3;
      const r = HUB_R;
      const pb = project(Math.cos(a) * r, BASE_Y, Math.sin(a) * r, w, h);
      const pt = project(Math.cos(a) * r, topProud, Math.sin(a) * r, w, h);
      ctx.beginPath();
      ctx.moveTo(pb.x, pb.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = mode === 'sculpture'
        ? 'rgba(255, 245, 245, 0.38)'
        : mode === 'blueprint'
          ? 'rgba(180, 226, 255, 0.65)'
          : 'rgba(34, 34, 34, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Top triangular cap of clear acrylic hub
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = WING_ANGLES[k] + Math.PI / 3;
      const pt = project(Math.cos(a) * HUB_R, topProud, Math.sin(a) * HUB_R, w, h);
      if (k === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.strokeStyle = mode === 'sculpture'
      ? 'rgba(255, 245, 245, 0.55)'
      : mode === 'blueprint'
        ? '#ffffff'
        : '#222222';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (mode === 'sculpture') {
      const pulse = 0.92 + Math.sin(time * 2.1) * 0.08;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255, 224, 200, ${0.22 * pulse})`;
      ctx.lineWidth = 22;
      ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();

      ctx.strokeStyle = `rgba(255, 246, 236, ${0.48 * pulse})`;
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();

      ctx.strokeStyle = '#fffbf6';
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
    } else if (mode === 'blueprint') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
    } else {
      ctx.strokeStyle = '#b5121b';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
    }
    ctx.restore();
  }

  function tracePolyOnWing(ptsUnit, rCenter, yCenter, rad, cosA, sinA, w, h, closePath) {
    ctx.beginPath();
    for (let j = 0; j < ptsUnit.length; j++) {
      const rr = rCenter + ptsUnit[j][0] * rad;
      const yy = yCenter + ptsUnit[j][1] * rad;
      const pp = project(cosA * rr, yy, sinA * rr, w, h);
      if (j === 0) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y);
    }
    if (closePath) ctx.closePath();
  }

  function drawWing(wingAngle, w, h) {
    const exp = explodeT * 0.38;
    const cosA = Math.cos(wingAngle);
    const sinA = Math.sin(wingAngle);
    const rIn = HUB_R + exp;
    const rOut = HUB_R + WING_W + exp;

    // Right-triangle ruby PMMA panel (exact vertical inner edge, sharp apex at top-inner corner)
    const pInBot = project(cosA * rIn, BASE_Y, sinA * rIn, w, h);
    const pOutBot = project(cosA * rOut, BASE_Y, sinA * rOut, w, h);
    const pApex = project(cosA * rIn, TOP_Y, sinA * rIn, w, h);

    // Viewing angle for realistic Fresnel ruby-PMMA translucency
    const normalX = -sinA;
    const normalZ = cosA;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const grazing = Math.abs(normalX * sy + normalZ * cy);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pInBot.x, pInBot.y);
    ctx.lineTo(pOutBot.x, pOutBot.y);
    ctx.lineTo(pApex.x, pApex.y);
    ctx.closePath();

    if (mode === 'sculpture') {
      const grad = ctx.createLinearGradient(pInBot.x, pInBot.y, pOutBot.x, pOutBot.y);
      const alpha = 0.58 + (1 - grazing) * 0.24;
      grad.addColorStop(0, `rgba(228, 34, 44, ${Math.min(0.88, alpha + 0.14)})`);
      grad.addColorStop(0.55, `rgba(182, 16, 28, ${alpha})`);
      grad.addColorStop(1, `rgba(122, 8, 18, ${alpha * 0.92})`);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 175, 175, ${0.46 + (1 - grazing) * 0.42})`;
      ctx.lineWidth = 1.35;
      ctx.stroke();
    } else if (mode === 'blueprint') {
      ctx.fillStyle = 'rgba(124, 196, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(124, 196, 255, 0.88)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(181, 18, 27, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 34, 34, 0.74)';
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }

    // Clip motifs cleanly inside the projected wing triangle
    ctx.clip();

    const strokeCol = mode === 'sculpture'
      ? 'rgba(255, 224, 212, 0.78)'
      : mode === 'blueprint'
        ? 'rgba(155, 215, 255, 0.82)'
        : 'rgba(181, 18, 27, 0.62)';
    const fillHole = mode === 'sculpture'
      ? 'rgba(255, 232, 220, 0.22)'
      : mode === 'blueprint'
        ? 'rgba(124, 196, 255, 0.10)'
        : 'transparent';
    const fillDisc = mode === 'sculpture'
      ? 'rgba(176, 16, 28, 0.80)'
      : mode === 'blueprint'
        ? 'rgba(12, 25, 44, 0.78)'
        : 'rgba(255, 255, 255, 0.75)';

    for (let i = 0; i < EXACT_MOTIFS.length; i++) {
      const m = EXACT_MOTIFS[i];
      const rCenter = rIn + m[0] * WING_W;
      const yCenter = BASE_Y + m[1] * TREE_H;
      const rad = m[2] * WING_W;
      const type = m[3];

      if (type === 0) {
        // Serifed OMEGA (Ω) emblem
        tracePolyOnWing(OMEGA_UNIT, rCenter, yCenter, rad, cosA, sinA, w, h, false);
        ctx.strokeStyle = mode === 'sculpture'
          ? 'rgba(255, 244, 238, 0.90)'
          : mode === 'blueprint'
            ? '#ffffff'
            : '#b5121b';
        ctx.lineWidth = 1.15;
        ctx.stroke();
      } else if (type === 1) {
        // Scalloped 12-lobe negative-space cutout
        tracePolyOnWing(SCALLOP_12, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        if (fillHole !== 'transparent') { ctx.fillStyle = fillHole; ctx.fill(); }
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else if (type === 2) {
        // Large 12-tooth 4-bridge solid-center escapement gear
        tracePolyOnWing(GEAR_12, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        if (fillHole !== 'transparent') { ctx.fillStyle = fillHole; ctx.fill(); }
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 0.85;
        ctx.stroke();
        tracePolyOnWing(CIRCLE_14, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        ctx.fillStyle = fillDisc;
        ctx.fill();
        ctx.stroke();
      } else if (type === 3) {
        // Intricate 8-spoke fine-toothed watch balance wheel
        tracePolyOnWing(GEAR_16, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        if (fillHole !== 'transparent') { ctx.fillStyle = fillHole; ctx.fill(); }
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 0.72;
        ctx.stroke();
        for (let s = 0; s < 4; s++) {
          const a = (s / 4) * Math.PI;
          const dx = Math.cos(a) * rad * 0.76, dy = Math.sin(a) * rad * 0.76;
          const pA = project(cosA * (rCenter - dx), yCenter - dy, sinA * (rCenter - dx), w, h);
          const pB = project(cosA * (rCenter + dx), yCenter + dy, sinA * (rCenter + dx), w, h);
          ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
        }
      } else if (type === 4) {
        // 12-tooth 4-cross flared-spoke watch wheel
        tracePolyOnWing(GEAR_12, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        if (fillHole !== 'transparent') { ctx.fillStyle = fillHole; ctx.fill(); }
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 0.8;
        ctx.stroke();
        for (let s = 0; s < 2; s++) {
          const a = Math.PI / 4 + s * (Math.PI / 2);
          const dx = Math.cos(a) * rad * 0.76, dy = Math.sin(a) * rad * 0.76;
          const pA = project(cosA * (rCenter - dx), yCenter - dy, sinA * (rCenter - dx), w, h);
          const pB = project(cosA * (rCenter + dx), yCenter + dy, sinA * (rCenter + dx), w, h);
          ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.lineWidth = 1.25; ctx.stroke();
        }
        tracePolyOnWing(HUB_CIRCLE, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        ctx.fillStyle = fillDisc;
        ctx.fill();
        ctx.lineWidth = 0.75;
        ctx.stroke();
      } else {
        // Bold 6-slot open-ring gear with large solid center
        tracePolyOnWing(GEAR_6, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        if (fillHole !== 'transparent') { ctx.fillStyle = fillHole; ctx.fill(); }
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 0.85;
        ctx.stroke();
        tracePolyOnWing(CIRCLE_14, rCenter, yCenter, rad, cosA, sinA, w, h, true);
        ctx.fillStyle = fillDisc;
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawFinial(w, h) {
    // Exact planar 8-Omega radial interlocking rosette on its vertical slot-in stem
    const y0 = FINIAL_Y + explodeT * 0.16;
    const ang = WING_ANGLES[0] + Math.PI * 0.5;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    ctx.save();
    // Vertical slot-in mounting stem extending straight into the clear acrylic apex hub
    const stemBot = project(0, y0 - FINIAL_R * 1.38, 0, w, h);
    const stemTop = project(0, y0 - FINIAL_R * 0.72, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(stemBot.x, stemBot.y);
    ctx.lineTo(stemTop.x, stemTop.y);
    ctx.strokeStyle = mode === 'sculpture'
      ? 'rgba(218, 22, 34, 0.95)'
      : mode === 'blueprint'
        ? '#9bd7ff'
        : '#b5121b';
    ctx.lineWidth = 4.6;
    ctx.stroke();

    // Pass 1: thick crimson body of the 8 interlocking Ω glyphs
    if (mode === 'sculpture') {
      ctx.strokeStyle = 'rgba(215, 22, 32, 0.88)';
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'miter';
      for (let g = 0; g < FINIAL_GLYPHS.length; g++) {
        const pts = FINIAL_GLYPHS[g];
        ctx.beginPath();
        for (let j = 0; j < pts.length; j++) {
          const pp = project(cosA * pts[j][0], y0 + pts[j][1], sinA * pts[j][0], w, h);
          if (j === 0) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y);
        }
        ctx.stroke();
      }
    }

    // Pass 2: crisp translucent edge / CAD contour of the 8 interlocking Ω glyphs
    ctx.strokeStyle = mode === 'sculpture'
      ? 'rgba(255, 198, 192, 0.72)'
      : mode === 'blueprint'
        ? '#d4eeff'
        : '#b5121b';
    ctx.lineWidth = mode === 'sculpture' ? 1.0 : 1.35;
    ctx.lineJoin = 'miter';
    for (let g = 0; g < FINIAL_GLYPHS.length; g++) {
      const pts = FINIAL_GLYPHS[g];
      ctx.beginPath();
      for (let j = 0; j < pts.length; j++) {
        const pp = project(cosA * pts[j][0], y0 + pts[j][1], sinA * pts[j][0], w, h);
        if (j === 0) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDimensionOverlay(w, h) {
    if (mode !== 'blueprint') return;
    const dimR = HUB_R + WING_W + 0.34 + explodeT * 0.30;
    const pTop = project(dimR, FINIAL_Y + FINIAL_R, 0, w, h);
    const pBot = project(dimR, BASE_Y, 0, w, h);
    ctx.save();
    ctx.strokeStyle = 'rgba(155, 215, 255, 0.65)';
    ctx.fillStyle = 'rgba(220, 240, 255, 0.92)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pBot.x, pBot.y);
    ctx.lineTo(pTop.x, pTop.y);
    ctx.stroke();
    ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('3-WING 120° · H ~2120 mm', pTop.x + 8, (pTop.y + pBot.y) * 0.5);
    ctx.restore();
  }

  function render() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    if (mode !== 'sculpture') drawBlueprintGrid(w, h);

    drawPlinth(w, h);

    const sorted = WING_ANGLES
      .map((a) => {
        const midR = HUB_R + WING_W * 0.45 + explodeT * 0.38;
        const proj = project(Math.cos(a) * midR, BASE_Y + TREE_H * 0.3, Math.sin(a) * midR, w, h);
        return { a, z: proj.z };
      })
      .sort((a, b) => a.z - b.z);

    const centerZ = project(0, 0, 0, w, h).z;
    let hubDrawn = false;
    for (let i = 0; i < sorted.length; i++) {
      if (!hubDrawn && sorted[i].z > centerZ) {
        drawCentralHubAndLed(w, h);
        hubDrawn = true;
      }
      drawWing(sorted[i].a, w, h);
    }
    if (!hubDrawn) drawCentralHubAndLed(w, h);

    drawFinial(w, h);
    drawDimensionOverlay(w, h);
  }

  function tick() {
    if (!visible) return;
    time += 0.016;
    if (!dragging) {
      if (autoRotate) yaw += 0.0055;
      else if (Math.abs(velYaw) > 0.0001) {
        yaw += velYaw;
        velYaw *= 0.94;
      }
    }
    const targetExp = exploded ? 1 : 0;
    explodeT += (targetExp - explodeT) * 0.1;

    render();
    rafId = requestAnimationFrame(tick);
  }

  const stage = shell.querySelector('.js-omega-3d-stage');
  stage.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    velYaw = 0;
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yaw += dx * 0.01;
    velYaw = dx * 0.006;
    pitch = Math.max(-0.45, Math.min(0.85, pitch + dy * 0.007));
  });

  const endDrag = () => { dragging = false; };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  shell.querySelectorAll('[data-3d-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset['3dMode'];
      shell.classList.remove('mode-sculpture', 'mode-blueprint', 'mode-wireframe');
      shell.classList.add('mode-' + mode);
      shell.querySelectorAll('[data-3d-mode]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      if (!rafId) render();
    });
  });

  const explodeBtn = shell.querySelector('[data-3d-action="explode"]');
  if (explodeBtn) {
    explodeBtn.addEventListener('click', () => {
      exploded = !exploded;
      explodeBtn.classList.toggle('is-active', exploded);
      explodeBtn.setAttribute('aria-pressed', String(exploded));
    });
  }

  const spinBtn = shell.querySelector('[data-3d-action="spin"]');
  if (spinBtn) {
    spinBtn.classList.toggle('is-active', autoRotate);
    spinBtn.setAttribute('aria-pressed', String(autoRotate));
    spinBtn.addEventListener('click', () => {
      autoRotate = !autoRotate;
      spinBtn.classList.toggle('is-active', autoRotate);
      spinBtn.setAttribute('aria-pressed', String(autoRotate));
    });
  }

  window.addEventListener('resize', () => {
    resize();
    render();
  });

  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      visible = entry.isIntersecting;
      if (visible) {
        resize();
        if (!rafId) rafId = requestAnimationFrame(tick);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });
  }, { rootMargin: '120px' });

  resize();
  io.observe(shell);
})();
