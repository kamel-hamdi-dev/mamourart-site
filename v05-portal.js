'use strict';

(() => {
  const root = document.documentElement;
  const stage = document.querySelector('.portal-stage');
  const water = stage.querySelector('.portal-water');
  const hit = stage.querySelector('.portal-hit');
  const canvas = water.querySelector('.portal-optics');
  const poster = water.querySelector('.portal-poster');
  const film = water.querySelector('.portal-film');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)');
  const duration = 1650;
  const center = [0.5, 0.46];
  const point = [...center];
  const pointer = [...center];
  const pointerEased = [...center];
  const unavailable = new Set();
  let visible = true;
  let entering = false;
  let started = 0;
  let handoff = 0;
  let animation = 0;
  let lastFrame = 0;
  let target = '';
  let optics;
  let opticsFailed = false;
  let playRequest;

  const quality = () => root.dataset.liquidQuality || 'standard';
  const animated = () => root.dataset.liquidMotion !== 'off' && quality() !== 'eco' && !reduced.matches && !forced.matches;
  const active = () => animated() && visible && !document.hidden;
  const filmed = () => active() && !film.paused && film.readyState >= 2 && !film.error;
  const useOptics = () => active() && !opticsFailed &&
    (quality() === 'ultra' || entering || unavailable.has(film.dataset.standard));
  const clamp = (x) => Math.max(0, Math.min(1, x));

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
        vec2 axis=(uv-vec2(.5,.54))*aspect;
        float radius=length(axis);
        float water=1.-smoothstep(.342,.380,radius);
        float depth=sqrt(max(0.,1.-pow(radius/.371,2.)));
        vec2 ray=(uv-point)*aspect;
        float distanceFromContact=length(ray);
        float front=.80*smoothstep(0.,.71,journey);
        float ring=distanceFromContact-front;
        float travel=1.-smoothstep(.36,.79,journey);
        float wave=sin(ring*105.)*exp(-abs(ring)*30.)*travel;
        float press=smoothstep(.00,.065,journey);
        float immersion=smoothstep(.13,.74,journey)*(1.-smoothstep(.82,1.,journey));

        vec2 eddy=axis-vec2(.047,-.128);
        float eddyDistance=length(eddy);
        float angle=atan(eddy.y,eddy.x+.00002);
        vec2 tangent=vec2(-eddy.y,eddy.x)/(eddyDistance+.07);
        float eddyScope=(1.-smoothstep(.105,.32,eddyDistance))*smoothstep(-.016,.14,-axis.y);
        float filaments=sin(eddyDistance*78.+angle*4.-time+15.*journey);
        float clearType=smoothstep(.032,.122,abs(axis.y));
        vec2 swell=vec2(sin(29.*uv.y+time),cos(31.*uv.x-time*2.));
        vec2 offset=(pointer-vec2(.5,.53))*.013*depth;
        offset+=clearType*swell*mix(.0042,.0012,liveFilm);
        offset+=tangent*eddyScope*filaments*(mix(.019,.004,liveFilm)+immersion*.041);
        offset+=ray/(distanceFromContact+.034)*wave*press*.071*(.42+.58*depth);
        offset+=immersion*swell*.013;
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
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const uniform = Object.fromEntries(['pointer', 'point', 'time', 'journey', 'liveFilm'].map(key => [key, gl.getUniformLocation(program, key)]));
    let uploadedTime = -2;
    let uploadedNode;

    return (now, progress) => {
      const source = filmed() ? film : poster;
      if (source === poster && !poster.naturalWidth) return false;
      const cap = quality() === 'ultra' && !compact.matches ? 1280 : 768;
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
  }

  function paint(now) {
    animation = 0;
    if (!active()) return;
    const interval = 1000 / (compact.matches ? 24 : 30);
    if (now - lastFrame >= interval - 1) {
      lastFrame = now;
      const progress = entering ? clamp((now - started) / duration) : 0;
      if (entering) film.playbackRate = 1 + 1.48 * progress * progress;
      pointerEased[0] += (pointer[0] - pointerEased[0]) * .26;
      pointerEased[1] += (pointer[1] - pointerEased[1]) * .26;
      if (useOptics()) {
        try {
          optics ||= makeOptics();
          if (!optics) throw new Error('WebGL unavailable');
          if (optics(now, progress)) {
            stage.classList.add('has-optics');
            root.dataset.portalMode = 'webgl';
          }
        } catch {
          opticsFailed = true;
          refresh();
          return;
        }
      }
    }
    if (useOptics() || entering) animation = requestAnimationFrame(paint);
  }

  function chooseFilm() {
    return (quality() === 'ultra' && !unavailable.has(film.dataset.ultra) && film.dataset.ultra) ||
      (!unavailable.has(film.dataset.standard) && film.dataset.standard);
  }

  function refresh() {
    stage.classList.toggle('is-live', active());
    const source = active() && chooseFilm();
    if (source) {
      if (film.getAttribute('src') !== source) film.src = source;
      if (film.paused && !film.error && !playRequest) {
        playRequest = film.play().catch(() => {}).finally(() => { playRequest = undefined; });
      }
    } else {
      film.pause();
    }
    const movingFilm = filmed();
    stage.classList.toggle('has-film', movingFilm);
    if (!useOptics()) stage.classList.remove('has-optics');
    if (!active() || (!useOptics() && !entering)) {
      cancelAnimationFrame(animation);
      animation = 0;
    } else if (!animation) {
      animation = requestAnimationFrame(paint);
    }
    root.dataset.portalMode = stage.classList.contains('has-optics') ? 'webgl' : movingFilm ? 'film' : 'poster';
    if (entering && !animated()) finish();
  }

  function finish() {
    if (!target) return;
    clearTimeout(handoff);
    if (animated()) {
      try { sessionStorage.setItem('mamourart-water-arrival', String(Date.now())); }
      catch { /* The destination remains available without storage. */ }
    }
    const destination = target;
    target = '';
    location.assign(destination);
  }

  function scenePoint(event) {
    const box = water.getBoundingClientRect();
    return [clamp((event.clientX - box.left) / box.width), clamp((event.clientY - box.top) / box.height)];
  }

  function enter(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!animated()) return;
    event.preventDefault();
    if (entering) return;
    const box = water.getBoundingClientRect();
    const contact = event.currentTarget === hit && event.detail > 0 ? scenePoint(event) : center;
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
    refresh();
    handoff = setTimeout(finish, duration);
  }

  function drift([x, y]) {
    pointer[0] = x;
    pointer[1] = y;
    water.style.setProperty('--drift-x', (x - center[0]) * 15 + 'px');
    water.style.setProperty('--drift-y', (y - center[1]) * 13 + 'px');
  }

  function respondToPointer(event) {
    if (!entering && active()) drift(scenePoint(event));
  }

  ['pointermove', 'pointerdown'].forEach(event => stage.addEventListener(event, respondToPointer, { passive: true }));
  ['pointerleave', 'pointercancel'].forEach(event => stage.addEventListener(event, () => drift(center), { passive: true }));
  document.querySelectorAll('[data-enter]').forEach(link => link.addEventListener('click', enter));
  ['playing', 'loadeddata'].forEach(event => film.addEventListener(event, refresh));
  film.addEventListener('error', () => {
    const source = film.getAttribute('src');
    if (source) unavailable.add(source);
    refresh();
  });
  canvas.addEventListener('webglcontextlost', () => { opticsFailed = true; refresh(); });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('mamourart:motionchange', refresh);
  reduced.addEventListener('change', refresh);
  forced.addEventListener('change', refresh);
  window.addEventListener('pagehide', () => {
    film.pause();
    clearTimeout(handoff);
    cancelAnimationFrame(animation);
    animation = 0;
  });
  window.addEventListener('pageshow', () => {
    if (entering) {
      entering = false;
      target = '';
      film.playbackRate = 1;
      drift(center);
      root.classList.remove('portal-crossing');
      stage.classList.remove('is-entering');
    }
    refresh();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }).observe(water);
  }
  refresh();
})();
