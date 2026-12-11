'use strict';

(() => {
  const engine = window.MamourartBroadcast;
  if (!engine) return;
  const root = document.documentElement;
  const stage = document.querySelector('.portal-stage');
  const water = stage.querySelector('.portal-water');
  const hit = stage.querySelector('.portal-hit');
  const canvas = water.querySelector('.portal-optics');
  const poster = water.querySelector('.portal-poster');
  const film = water.querySelector('.portal-film');
  const passage = document.querySelector('.portal-native');
  const center = [0.5, 0.57];
  const point = [...center];
  const pointer = [...center];
  const pointerEased = [...center];
  let state = { ...engine.settings(), active: false };
  let entering = false;
  let started = 0;
  let duration = 1870;
  let cancelHandoff;
  let primeTimer = 0;
  let passageTimer = 0;
  let releaseTimer = 0;
  let target = '';
  let optics;
  let opticsFailed = false;
  let noFilm = false;
  let nativeFailed = false;

  function renderPoster() {
    return Promise.resolve().then(() => poster.decode?.()).catch(() => {})
      .then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }

  const player = engine.media(film, ({ playing, unavailable }) => {
    noFilm = unavailable;
    stage.classList.toggle('has-film', playing);
    paintMode();
    engine.requestFrame();
    if (playing) schedulePassage();
  }, renderPoster);
  const useOptics = () => state.active && !opticsFailed && !stage.classList.contains('has-passage') &&
    (state.quality === 'ultra' || entering || noFilm);
  const clamp = (x) => Math.max(0, Math.min(1, x));

  function paintMode() {
    root.dataset.portalMode = stage.classList.contains('has-passage') ? 'passage'
      : stage.classList.contains('has-optics') ? 'webgl' : player.playing() ? 'film' : 'poster';
  }

  function makeOptics() {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const vertex = 'attribute vec2 p;varying vec2 uv;void main(){uv=(p+1.0)*.5;gl_Position=vec4(p,0.,1.);}';
    const fragment = `
      precision mediump float;
      varying vec2 uv;
      uniform sampler2D image;
      uniform vec2 point;
      uniform vec2 pointer;
      uniform float time;
      uniform float journey;
      uniform float liveFilm;
      void main(){
        vec2 aspect=vec2(16./9.,1.);
        vec2 axis=(uv-vec2(.5,.43))*aspect;
        float lower=clamp((uv.y-.216)/.185,0.,1.);
        float upper=clamp((.901-uv.y)/.500,0.,1.);
        float halfWidth=.116*(uv.y < .401 ? sqrt(lower*(2.-lower)) : pow(upper,1.86));
        float radius=abs(uv.x-.5)/max(.001,halfWidth);
        float water=(1.-smoothstep(.92,1.06,radius))*smoothstep(.212,.229,uv.y);
        float depth=sqrt(max(0.,1.-radius*radius))*water;
        vec2 ray=(uv-point)*aspect;
        float distanceFromContact=length(ray);
        float front=.88*smoothstep(0.,.66,journey);
        float ring=distanceFromContact-front;
        float travel=1.-smoothstep(.36,.79,journey);
        float wave=sin(ring*105.)*exp(-abs(ring)*30.)*travel;
        float press=smoothstep(.00,.065,journey);
        float immersion=smoothstep(.20,.78,journey)*(1.-smoothstep(.87,1.,journey));

        vec2 eddy=axis-vec2(.047,-.128);
        float eddyDistance=length(eddy);
        float angle=atan(eddy.y,eddy.x+.00002);
        vec2 tangent=vec2(-eddy.y,eddy.x)/(eddyDistance+.07);
        float eddyScope=(1.-smoothstep(.105,.32,eddyDistance))*smoothstep(-.016,.14,-axis.y);
        float filaments=sin(eddyDistance*78.+angle*4.-time+15.*journey);
        float clearType=smoothstep(.032,.122,abs(axis.y));
        vec2 swell=vec2(sin(29.*uv.y+time),cos(31.*uv.x-time*2.));
        vec2 offset=(pointer-vec2(.5,.43))*.013*depth;
        offset+=clearType*swell*mix(.0042,.0012,liveFilm);
        offset+=tangent*eddyScope*filaments*(mix(.019,.004,liveFilm)+immersion*.041);
        offset+=ray/(distanceFromContact+.034)*wave*press*.071*(.42+.58*depth);
        offset+=immersion*swell*.019;
        offset+=axis*water*pow(immersion,2.)*.034*(1.-depth);
        vec2 bend=clamp(uv+water*offset/aspect,0.,1.);
        float spectrum=water*(.006*immersion+.006*press*abs(wave))*(.5+.5*depth);
        vec3 color=vec3(texture2D(image,bend+vec2(spectrum,0.)).r,
          texture2D(image,bend).g,texture2D(image,bend-vec2(spectrum,0.)).b);
        color+=vec3(.46,.79,1.)*water*press*pow(max(0.,wave),3.)*.25;
        color+=vec3(.16,.27,.39)*water*immersion*pow(max(0.,filaments),5.)*.26*eddyScope;
        gl_FragColor=vec4(color,1.);
      }`;
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Optical shader unavailable');
      return shader;
    }
    const program = gl.createProgram();
    const vertexShader = compile(gl.VERTEX_SHADER, vertex);
    const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const positions = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positions);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const attribute = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const uniform = Object.fromEntries(['pointer', 'point', 'time', 'journey', 'liveFilm'].map(key => [key, gl.getUniformLocation(program, key)]));
    let uploadedTime = -2;
    let uploadedNode;

    const draw = (now, progress) => {
      const source = player.playing() ? film : poster;
      if (source === poster && !poster.naturalWidth) return false;
      const cap = state.quality === 'ultra' && !state.constrained ? 1104 : 704;
      const width = Math.max(160, Math.min(cap, Math.ceil(water.clientWidth)));
      const height = Math.round(width * 9 / 16);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      const time = source === film ? Math.floor(film.currentTime * 30) : -1;
      if (source !== uploadedNode || time !== uploadedTime) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
        uploadedNode = source;
        uploadedTime = time;
      }
      gl.uniform2f(uniform.pointer, pointerEased[0], 1 - pointerEased[1]);
      gl.uniform2f(uniform.point, point[0], 1 - point[1]);
      gl.uniform1f(uniform.time, (now % 62831.853) / 1000);
      gl.uniform1f(uniform.journey, progress);
      gl.uniform1f(uniform.liveFilm, source === film ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    };
    const release = () => {
      gl.deleteTexture(texture);
      gl.deleteBuffer(positions);
      gl.deleteProgram(program);
      canvas.width = canvas.height = 1;
    };
    return { draw, release };
  }

  function paint(now) {
    const progress = entering ? clamp((now - started) / duration) : 0;
    if (entering && !film.paused) film.playbackRate = 1 + 1.55 * progress * progress;
    pointerEased[0] += (pointer[0] - pointerEased[0]) * .26;
    pointerEased[1] += (pointer[1] - pointerEased[1]) * .26;
    if (useOptics()) {
      try {
        optics ||= makeOptics();
        if (!optics) throw new Error('WebGL unavailable');
        if (optics.draw(now, progress)) stage.classList.add('has-optics');
      } catch {
        opticsFailed = true;
        releaseOptics();
      }
    }
    paintMode();
  }

  function releaseOptics() {
    optics?.release();
    optics = null;
    stage.classList.remove('has-optics');
  }

  function canPrimePassage() {
    const connection = navigator.connection?.effectiveType;
    const memory = navigator.deviceMemory;
    return passage?.dataset.passage && !nativeFailed && state.active && !state.saveData &&
      !['slow-2g', '2g', '3g'].includes(connection) && !(memory > 0 && memory <= 2);
  }

  function schedulePassage() {
    if (!canPrimePassage() || passage.hasAttribute('src') || primeTimer) return;
    primeTimer = setTimeout(() => {
      primeTimer = 0;
      if (!canPrimePassage() || entering) return;
      passage.preload = 'auto';
      passage.src = passage.dataset.passage;
    }, 850);
  }

  function updateState(next) {
    state = next;
    clearTimeout(releaseTimer);
    stage.classList.toggle('is-live', state.active);
    player.sync(state);
    if (!state.enabled) {
      releaseOptics();
      if (passage?.hasAttribute('src')) {
        passage.pause();
        passage.removeAttribute('src');
        passage.load();
      }
      if (entering && target) leaveImmediately();
    } else if (!state.active) {
      passage?.pause();
      releaseTimer = setTimeout(() => {
        releaseOptics();
        if (!entering && passage?.hasAttribute('src')) {
          passage.removeAttribute('src');
          passage.load();
        }
      }, 15000);
    }
    if (!useOptics()) {
      if (state.active && !entering) releaseOptics();
      else stage.classList.remove('has-optics');
    }
    paintMode();
  }

  function leaveImmediately() {
    cancelHandoff?.();
    const destination = target;
    target = '';
    location.assign(destination);
  }

  function startPassage() {
    passage.currentTime = 0;
    passage.play().catch(() => {});
  }

  function enter(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!engine.settings().enabled || !state.active) return;
    event.preventDefault();
    if (entering) return;
    const box = water.getBoundingClientRect();
    const contact = event.currentTarget === hit && event.detail > 0 ? engine.point(event, water) : center;
    const native = canPrimePassage() && passage.readyState >= 3;
    duration = native ? 2280 : 1870;
    [point[0], point[1]] = contact;
    water.style.setProperty('--water-x', point[0] * 100 + '%');
    water.style.setProperty('--water-y', point[1] * 100 + '%');
    root.style.setProperty('--light-x', ((box.left + point[0] * box.width) / innerWidth * 100) + '%');
    root.style.setProperty('--light-y', ((box.top + point[1] * box.height) / innerHeight * 100) + '%');
    root.style.setProperty('--passage-time', duration + 'ms');
    started = performance.now();
    entering = true;
    target = event.currentTarget.href;
    stage.classList.add('is-entering');
    root.classList.add('portal-crossing');
    if (native) passageTimer = setTimeout(startPassage, 355);
    cancelHandoff = engine.navigate(target, duration, () => { target = ''; });
    engine.requestFrame();
  }

  function drift([x, y]) {
    pointer[0] = x;
    pointer[1] = y;
    water.style.setProperty('--drift-x', (x - center[0]) * 15 + 'px');
    water.style.setProperty('--drift-y', (y - center[1]) * 13 + 'px');
  }

  engine.bindPointer(stage, point => { if (!entering && state.active) drift(point); }, center, water);
  document.querySelectorAll('[data-enter]').forEach(link => link.addEventListener('click', enter));
  passage?.addEventListener('playing', () => {
    if (!entering) return;
    stage.classList.add('has-passage');
    paintMode();
  });
  passage?.addEventListener('error', () => {
    nativeFailed = passage.hasAttribute('src');
    stage.classList.remove('has-passage');
    paintMode();
    engine.requestFrame();
  });
  canvas.addEventListener('webglcontextlost', () => {
    opticsFailed = true;
    releaseOptics();
    paintMode();
  });
  window.addEventListener('pagehide', () => {
    clearTimeout(primeTimer);
    clearTimeout(passageTimer);
    primeTimer = 0;
    cancelHandoff?.();
  });
  window.addEventListener('pageshow', () => {
    if (entering) {
      entering = false;
      target = '';
      film.playbackRate = 1;
      drift(center);
      root.classList.remove('portal-crossing');
      stage.classList.remove('is-entering', 'has-passage');
      paintMode();
    }
    engine.requestFrame();
  });
  engine.observe(stage, {
    change: updateState,
    draw: paint,
    wantsFrame: () => useOptics() || entering && !stage.classList.contains('has-passage')
  });
})();
