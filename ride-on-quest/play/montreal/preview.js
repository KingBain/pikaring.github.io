(async () => {
  const $ = selector => document.querySelector(selector);
  const canvas = $('canvas');
  const markers = document.querySelectorAll('.marker');
  const presets = document.querySelectorAll('nav button');
  const views = [
    [3000, 3000, -.42, .82, 1],
    [4500, 3830, -.22, .91, 2.65],
    [1800, 3050, .62, .55, 2.9]
  ];
  const state = {};
  let view, scale, pending = false;
  function render() {
    pending = false;
    const frame = view.draw(state);
    scale = frame.scale;
    $('output').textContent = frame.near === 36 ? '25 m' : '25 / 100 m';
    const bearing = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw) * Math.sin(state.pitch));
    $('#north svg').style.transform = 'rotate(' + bearing + 'rad)';
    markers.forEach((label, i) => {
      const [x, y] = frame.project(...[[1800, 3050], [4800, 3450]][i]);
      label.hidden = x < 65 || x > innerWidth - 75 || y < 75 || y > innerHeight - 65;
      label.style.left = x + 'px';
      label.style.top = y + 'px';
    });
  }
  function update() {
    if (!pending) requestAnimationFrame(render);
    pending = true;
  }
  function preset(index) {
    [state.x, state.z, state.yaw, state.pitch, state.zoom] = views[index];
    presets.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
    update();
  }
  const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
  function move(dx, dy, factor, pan) {
    if (pan) {
      const u = dx * scale, v = dy * scale / Math.sin(state.pitch);
      const s = Math.sin(state.yaw), c = Math.cos(state.yaw);
      state.x = clamp(state.x - u*c - v*s, 0, 6000);
      state.z = clamp(state.z + u*s - v*c, 0, 6000);
    } else {
      state.yaw -= dx * .007;
      state.pitch = clamp(state.pitch + dy * .006, .22, 1.56);
    }
    state.zoom = clamp(state.zoom * factor, .8, 12);
    presets.forEach(button => button.setAttribute('aria-pressed', false));
    update();
  }
  try {
    view = await RQ.view3d.createMontreal(canvas);
    [state.x, state.z, state.yaw, state.pitch, state.zoom] = views[0];
    state.visible = view.courses.map(() => true);
    view.courses.forEach(({id, metres}, i) => {
      const button = document.createElement('button');
      button.id = id;
      button.textContent = (id === 'old-port' ? 'Loop ' : 'Climb ') + (metres / 1000).toFixed(2) + ' km';
      button.setAttribute('aria-pressed', true);
      button.onclick = () => {
        state.visible[i] = !state.visible[i];
        button.setAttribute('aria-pressed', state.visible[i]);
        update();
      };
      $('header section').append(button);
    });
    render();
    $('#message').hidden = true;
  } catch (error) {
    console.error(error);
    $('#message').textContent = 'Montréal could not load. Check WebGL and the terrain files, then reload.';
    return;
  }
  window.addEventListener('resize', update);
  presets.forEach((button, i) => button.onclick = () => preset(i));
  $('#north').onclick = () => { state.yaw = 0; move(0, 0, 1); };
  $('#in').onclick = () => move(0, 0, 1.4);
  $('#out').onclick = () => move(0, 0, 1/1.4);
  $('#info').onclick = () => $('dialog').showModal();
  let pan = false;
  $('#pan').onclick = () => $('#pan').setAttribute('aria-pressed', pan = !pan);
  canvas.onwheel = e => { e.preventDefault(); move(0, 0, Math.exp(-e.deltaY * .0015)); };
  canvas.onkeydown = e => {
    const keys = {ArrowLeft:[30,0], ArrowRight:[-30,0], ArrowUp:[0,30], ArrowDown:[0,-30]};
    if (keys[e.key]) { e.preventDefault(); move(...keys[e.key], 1, pan || e.shiftKey); }
  };
  const points = new Map();
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
  };
  canvas.onlostpointercapture = e => points.delete(e.pointerId);
  canvas.onpointermove = e => {
    const last = points.get(e.pointerId);
    if (!last) return;
    points.set(e.pointerId, e);
    if (points.size === 1) {
      move(e.clientX - last.clientX, e.clientY - last.clientY, 1, pan || e.shiftKey);
    } else if (points.size === 2) {
      const other = [...points.values()].find(p => p !== e);
      const distance = p => Math.max(1, Math.hypot(p.clientX-other.clientX, p.clientY-other.clientY));
      move(0, 0, distance(e) / distance(last));
    }
  };
})();
