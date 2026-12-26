import * as THREE from 'three';

/** Light, not a painted strip: a hot core at the chip that softens to nothing at both edges
 * and cools into the chip's colour along its length. */
export function createTrailMaterial(): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 color;
      attribute float across;
      varying vec4 ink;
      varying float side;
      void main(){
        ink=color;
        side=across;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 ink;
      varying float side;
      void main(){
        float edge=1.-abs(side);
        float body=smoothstep(0.,.42,edge);
        float core=smoothstep(.62,1.,edge)*smoothstep(.3,.95,ink.a);
        float alpha=min(1.,ink.a*1.5)*max(body*.9,core);
        if(alpha<.01)discard;
        // Squaring the ink deepens it, so blue stays blue against teal glass.
        gl_FragColor=vec4(mix(ink.rgb*ink.rgb*2.6,vec3(1.9,1.8,1.55),core*.62),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass = true;
  return material;
}
