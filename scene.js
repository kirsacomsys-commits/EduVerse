const canvas = document.getElementById('sceneCanvas');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js')
  .then(THREE => {
    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
      camera.position.set(0, 4.2, 15);
      camera.lookAt(0, 1.15, 0);

      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: window.innerWidth > 700
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setClearColor(0x000000, 0);

      const waterUniforms = { uTime: { value: 0 } };
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(100, 100, 128, 128),
        new THREE.ShaderMaterial({
          uniforms: waterUniforms,
          vertexShader: `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec3 point = position;
              point.z += sin(point.x * 0.42 + uTime * 0.75) * 0.12;
              point.z += cos(point.y * 0.34 - uTime * 0.55) * 0.1;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              float wave = sin(vUv.y * 150.0 + sin(vUv.x * 18.0 + uTime) * 2.2);
              float glint = pow(max(0.0, wave), 16.0) * 0.58;
              float fade = smoothstep(0.0, 0.92, vUv.y);
              vec3 deep = vec3(0.008, 0.014, 0.04);
              vec3 blue = vec3(0.025, 0.07, 0.19);
              vec3 color = mix(deep, blue, fade);
              color += vec3(0.18, 0.3, 0.68) * glint * fade;
              color += vec3(0.54, 0.06, 0.27) * pow(max(0.0, sin(vUv.y * 52.0 - uTime)), 24.0) * fade * 0.22;
              gl_FragColor = vec4(color, 0.96);
            }
          `
        })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.y = -0.15;
      scene.add(water);

      const horizonShape = new THREE.Shape();
      horizonShape.moveTo(-44, -3);
      horizonShape.lineTo(-44, 1.5);
      horizonShape.lineTo(-39, 2.1);
      horizonShape.lineTo(-34, 1.35);
      horizonShape.lineTo(-29, 2.9);
      horizonShape.lineTo(-25, 1.6);
      horizonShape.lineTo(-21, 2.45);
      horizonShape.lineTo(-16, 0.9);
      horizonShape.lineTo(-12, 1.7);
      horizonShape.lineTo(-8, 0.15);
      horizonShape.lineTo(-4, 0.3);
      horizonShape.lineTo(0, -0.7);
      horizonShape.lineTo(0, -3);
      horizonShape.closePath();
      const mountainMaterial = new THREE.MeshBasicMaterial({ color: 0x0b1026 });
      const leftMountain = new THREE.Mesh(new THREE.ShapeGeometry(horizonShape), mountainMaterial);
      leftMountain.position.z = -13;
      scene.add(leftMountain);
      const rightMountain = new THREE.Mesh(new THREE.ShapeGeometry(horizonShape), mountainMaterial);
      rightMountain.scale.x = -1;
      rightMountain.position.z = -13;
      scene.add(rightMountain);

      const cube = new THREE.Group();
      const cubeFace = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 2.8, 2.8),
        new THREE.MeshBasicMaterial({
          color: 0x473b91,
          transparent: true,
          opacity: 0.23
        })
      );
      cube.add(cubeFace);
      const cubeEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(2.82, 2.82, 2.82)),
        new THREE.LineBasicMaterial({ color: 0xe94b98, transparent: true, opacity: 0.96 })
      );
      cube.add(cubeEdges);
      const innerCube = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.7, 1.7, 1.7)),
        new THREE.LineBasicMaterial({ color: 0x4b8be8, transparent: true, opacity: 0.78 })
      );
      cube.add(innerCube);

      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = 128;
      glowCanvas.height = 128;
      const glowContext = glowCanvas.getContext('2d');
      const glow = glowContext.createRadialGradient(64, 64, 2, 64, 64, 64);
      glow.addColorStop(0, 'rgba(233, 75, 152, 0.5)');
      glow.addColorStop(1, 'rgba(75, 139, 232, 0)');
      glowContext.fillStyle = glow;
      glowContext.fillRect(0, 0, 128, 128);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(glowCanvas),
        transparent: true,
        depthWrite: false,
        opacity: 0.8
      }));
      halo.scale.set(8, 8, 1);
      cube.add(halo);
      cube.position.set(-2.7, 2.45, -1.5);
      scene.add(cube);

      const starPositions = new Float32Array(1800 * 3);
      for (let i = 0; i < starPositions.length; i += 3) {
        starPositions[i] = (Math.random() - 0.5) * 58;
        starPositions[i + 1] = Math.random() * 18 - 1;
        starPositions[i + 2] = -22 + Math.random() * 30;
      }
      const starsGeometry = new THREE.BufferGeometry();
      starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
      const stars = new THREE.Points(
        starsGeometry,
        new THREE.PointsMaterial({
          color: 0xf3d9e8,
          size: 0.035,
          transparent: true,
          opacity: 0.72,
          sizeAttenuation: true
        })
      );
      scene.add(stars);

      function resize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        camera.aspect = width / height;
        camera.lookAt(0, 1.15, 0);
        cube.position.x = width < 760 ? 2.1 : -2.7;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      }

      function render(time = 0) {
        waterUniforms.uTime.value = reducedMotion ? 0 : time * 0.001;
        cube.rotation.x = reducedMotion ? 0.12 : Math.sin(time * 0.0003) * 0.12;
        cube.rotation.y = reducedMotion ? 0.35 : time * 0.00022;
        const restingHeight = window.innerWidth < 760 ? 4.1 : 2.45;
        cube.position.y = restingHeight + (reducedMotion ? 0 : Math.sin(time * 0.0007) * 0.12);
        renderer.render(scene, camera);
      }

      resize();
      window.addEventListener('resize', resize, { passive: true });
      if (reducedMotion) render();
      else renderer.setAnimationLoop(render);
    } catch (error) {
      console.error('EduVerse 3D scene could not be initialized.', error);
    }
  })
  .catch(error => {
    console.error('EduVerse 3D engine could not be loaded.', error);
  });
