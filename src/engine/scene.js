import * as THREE from 'three';

function createDaytimeIblEnvironment(renderer, sunDir) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        sunDir: { value: sunDir.clone().normalize() },
        zenithColor: { value: new THREE.Color(0x2c63b5) },
        skyColor: { value: new THREE.Color(0x7cb4ea) },
        horizonColor: { value: new THREE.Color(0xdceaf5) },
        groundColor: { value: new THREE.Color(0x5d6d43) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 sunDir;
        uniform vec3 zenithColor;
        uniform vec3 skyColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col;
          if (h >= 0.0) {
            col = mix(horizonColor, skyColor, smoothstep(0.0, 0.34, h));
            col = mix(col, zenithColor, smoothstep(0.28, 0.88, h));
          } else {
            col = mix(horizonColor * 0.86, groundColor, smoothstep(0.0, -0.32, h));
          }
          float sunAmt = max(0.0, dot(d, sunDir));
          col += vec3(1.0, 0.96, 0.86) * pow(sunAmt, 24.0) * 0.9;
          col += vec3(1.0, 0.99, 0.94) * pow(sunAmt, 320.0) * 3.8;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  envScene.add(envDome);

  const rt = pmrem.fromScene(envScene, 0.035);
  envDome.geometry.dispose();
  envDome.material.dispose();
  pmrem.dispose();
  return rt;
}

export function createSceneContext(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const isMobile =
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    window.innerWidth <= 920;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  // Crisp sunlit pale-blue horizon haze for massive aerial perspective
  scene.background = new THREE.Color(0xcbdbe9);
  scene.fog = new THREE.FogExp2(0xcbdbe9, 0.00122);

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.25,
    2200
  );

  // Sun direction: high-right-forward daylight (mirrors reference image sun & dramatic valley relief)
  const sunDir = new THREE.Vector3(0.52, 0.56, 0.64).normalize();

  // Bake daytime sky+valley PMREM IBL map and attach selectively to metallic/water/glossy PBR materials
  // (avoids expensive CubeUV lookup on matte terrain, trees, and 66k-tri SkinnedMesh Titans!)
  const envRT = createDaytimeIblEnvironment(renderer, sunDir);
  scene.environment = null;
  scene.userData.dayEnvMap = envRT.texture;

  // Bright Daytime Blue Sky Dome with solar disc & Mie horizon scattering
  const skyGeo = new THREE.SphereGeometry(1850, 28, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      sunDir: { value: sunDir.clone() },
      topColor: { value: new THREE.Color(0x2c64b5) },
      midColor: { value: new THREE.Color(0x73aee6) },
      bottomColor: { value: new THREE.Color(0xdbe9f4) },
      groundMistColor: { value: new THREE.Color(0xc8d9e7) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 sunDir;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 groundMistColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.24, 0.82, h));
        col = mix(groundMistColor, col, smoothstep(-0.08, 0.03, h));

        // Atmospheric Mie scatter glow & crisp solar disc
        float sunDot = max(0.0, dot(dir, sunDir));
        col += vec3(1.0, 0.96, 0.88) * pow(sunDot, 12.0) * 0.24;
        col += vec3(1.0, 0.98, 0.92) * pow(sunDot, 140.0) * 0.65;
        float disc = smoothstep(0.9987, 0.99945, sunDot);
        col = mix(col, vec3(1.0, 0.995, 0.96), disc);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Crisp Sky / Sunlit Meadow Hemisphere irradiance (fast analytical IBL for matte surfaces)
  const hemiLight = new THREE.HemisphereLight(0xb2d8fa, 0x627444, 1.05);
  scene.add(hemiLight);

  // Primary bright daylight sun casting crisp shadows across the megawall & soldiers
  const sunLight = new THREE.DirectionalLight(0xfff6e5, 2.45);
  sunLight.position.copy(sunDir).multiplyScalar(240);
  sunLight.castShadow = true;
  const shadowSize = 1024;
  sunLight.shadow.mapSize.width = shadowSize;
  sunLight.shadow.mapSize.height = shadowSize;
  sunLight.shadow.camera.near = 25;
  sunLight.shadow.camera.far = 420;
  const d = 145;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);

  // Subtle cool atmospheric skylight fill from opposite side so shadow cavities stay rich
  const fillLight = new THREE.DirectionalLight(0x8bb9e8, 0.48);
  fillLight.position.set(-120, 75, -130);
  scene.add(fillLight);

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  return {
    scene,
    camera,
    renderer,
    dispose() {
      window.removeEventListener('resize', onResize);
      envRT.dispose();
      renderer.dispose();
    },
  };
}
