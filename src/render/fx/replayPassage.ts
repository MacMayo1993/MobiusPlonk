import * as THREE from 'three';

/** A seekable half twist (or, where the rails join straight, a plain loop) between the last departing and first arriving samples.
 * The rim and the chip ride the very same centreline, in either direction. */
export function createPassage() {
  const steps = 80;
  const geometry = new THREE.PlaneGeometry(1, 1, steps, 1);
  const points = geometry.getAttribute('position');
  const phase = { value: 0 };
  const red = { value: 0 };
  /** 1 where the ribbon turns over on the way, 0 where the rails join straight. */
  const turn = { value: 1 };
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: { phase, red, turn },
    vertexShader: /* glsl */ `
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float phase;
      uniform float red;
      uniform float turn;
      varying vec2 st;
      void main(){
        float y=abs(st.y*2.-1.);
        float x=st.x;
        float hand=turn*smoothstep(.34,.66,x);
        float warmth=mix(red,1.-red,hand);
        vec3 silk=mix(vec3(.014,.09,.29),vec3(.39,.028,.01),warmth);
        float nearChip=1.-smoothstep(.02,.29,abs(x-phase));
        float chevron=1.-smoothstep(.035,.095,abs(fract(x*22.+.24*y)-.5));
        float edge=smoothstep(.87,.91,y)+.48*(1.-smoothstep(.01,.04,abs(y-.74)));
        vec3 brass=mix(vec3(.91,.44,.08),vec3(1.9,1.62,.88),nearChip);
        vec3 colour=silk*(1.+nearChip+.5*y)+brass*(edge+.37*chevron*(1.-y));
        gl_FragColor=vec4(colour,.91*smoothstep(0.,.075,min(phase,1.-phase)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 45;
  mesh.visible = false;
  const p = new THREE.Vector3();
  const from = new THREE.Vector3(),
    to = new THREE.Vector3();
  function path(t: number, out: THREE.Vector3) {
    const lift = Math.sin(Math.PI * t);
    out.lerpVectors(from, to, t - 0.205 * Math.sin(Math.PI * 2 * t));
    out.y += 0.52 * lift * (from.y > 0 ? -1 : 1);
    out.z += 0.69 * lift;
  }
  return {
    mesh,
    /** `before` and `face` are the face the chip left with and the one it comes back on. */
    ride(
      a: THREE.Vector3,
      b: THREE.Vector3,
      t: number,
      before: number,
      face: number,
      chip: THREE.Object3D,
    ) {
      const turning = before === face ? 0 : 1;
      if (!from.equals(a) || !to.equals(b) || turn.value !== turning) {
        turn.value = turning;
        from.copy(a);
        to.copy(b);
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          path(u, p);
          const angle = turning * Math.PI * THREE.MathUtils.smoothstep(u, 0.22, 0.78);
          const dy = 0.3 * Math.cos(angle),
            dz = 0.3 * Math.sin(angle);
          points.setXYZ(i, p.x, p.y + dy, p.z + dz);
          points.setXYZ(i + steps + 1, p.x, p.y - dy, p.z - dz);
        }
        points.needsUpdate = true;
      }
      mesh.visible = true;
      phase.value = t;
      red.value = before;
      path(t, chip.position);
      chip.position.z += 0.35 * Math.sin(Math.PI * t);
      chip.rotation.y =
        Math.PI * THREE.MathUtils.lerp(before, face, THREE.MathUtils.smoothstep(t, 0.22, 0.78));
    },
  };
}

/** One draw for a whole fan of pulses. Each spark arrives when its recorded
 * row becomes visible. After the last row, send the light back to the PLONK. */
export function createPulseFan(capacity: number) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const phase = { value: 0 };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { phase },
    vertexShader: /* glsl */ `
      varying vec2 st;
      varying float arrive;
      void main(){
        st=uv;
        arrive=instanceMatrix[2][2];
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 st;
      varying float arrive;
      uniform float phase;
      void main(){
        float returning=step(.69,phase);
        float head=mix(smoothstep(arrive-.245,arrive,phase),smoothstep(.69,.966,phase),returning);
        float x=st.x;
        float y=abs(st.y-.5-.16*sin(3.14159*x));
        float flare=1.-smoothstep(.018,.175,length(vec2(x-head,y)));
        float body=(1.-smoothstep(.015,.15,y))*(1.-smoothstep(head,head+.024,x));
        float light=max(flare, body*(.42+.58*smoothstep(head-.4,head,x)));
        float fade=smoothstep(0.,.075,head)*(1.-smoothstep(.96,1.,phase));
        vec3 ink=mix(vec3(1.42,.43,.035),vec3(.14,1.21,.99),returning);
        gl_FragColor=vec4(mix(ink,vec3(2.,1.85,1.3),flare),light*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 40;
  const matrix = new THREE.Matrix4();
  return {
    mesh,
    show(
      source: THREE.Vector3,
      chip: THREE.Vector3,
      targets: readonly { peg: number; arrival: number }[],
      position: (id: number) => THREE.Vector3,
      t: number,
    ) {
      phase.value = t;
      mesh.count = 0;
      for (const { peg, arrival } of targets) {
        if (mesh.count === capacity) break;
        const socket = position(peg);
        const a = t < 0.69 ? source : socket,
          b = t < 0.69 ? socket : chip;
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const width = 0.18 / Math.max(0.01, Math.hypot(dx, dy));

        // Plane vertices have z = 0, leaving the z scale free for timing.
        matrix.set(
          dx,
          -dy * width,
          0,
          (a.x + b.x) / 2,
          dy,
          dx * width,
          0,
          (a.y + b.y) / 2,
          0,
          0,
          arrival,
          0.2,
          0,
          0,
          0,
          1,
        );
        mesh.setMatrixAt(mesh.count++, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = mesh.count > 0;
    },
  };
}
