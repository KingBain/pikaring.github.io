// Choices are ordered from the rider's left to right, including straight ahead.
(function (root) {
  function turnArrows(host) {
    const box = document.createElement('div');
    box.className = 'turn';
    box.hidden = true;
    host.appendChild(box);
    let previous, buttons, distance;

    function populate(ch) {
      const legacy = !ch.urban && ch.options.length === 2;
      box.replaceChildren();
      box.classList.toggle('urban', !legacy);
      distance = null;
      if (!legacy) {
        distance = document.createElement('span');
        distance.className = 'turn-distance';
        box.appendChild(distance);
      }
      buttons = ch.options.map((option, i) => {
        const button = document.createElement(legacy ? 'div' : 'button');
        button.className = 'win turn-side ' + (option.key === 'left' ? 'l' : option.key === 'right' ? 'r' : '');
        button.dataset.turn = option.key;
        const arrow = document.createElement('b'), label = document.createElement('small');
        if (legacy) {
          const lang = root.RQ.i18n;
          arrow.textContent = i === 0 ? '◀' : '▶';
          label.textContent = ch.left.to === ch.right.to ? lang.n(option.name) : lang.node(option.to);
        } else {
          button.type = 'button';
          const degrees = Math.round(option.ang * 180 / Math.PI);
          arrow.textContent = ch.uturn ? '↶' : '↑';
          if (!ch.uturn) arrow.style.transform = 'rotate(' + (-degrees) + 'deg)';
          const prefix = ch.uturn ? 'U-turn · ' : (i + 1) + ' · ';
          label.textContent = prefix + option.name;
          button.title = label.textContent;
        }
        button.append(arrow, label);
        box.appendChild(button);
        return button;
      });
    }

    return {
      update(ch) {
        if (!ch || ch.continue) { box.hidden = true; return; }
        if (previous !== ch.options) {
          populate(ch);
          previous = ch.options;
        }
        box.hidden = false;
        if (distance) {
          const text = Math.ceil(ch.remain) + ' m';
          if (distance.textContent !== text) distance.textContent = text;
        }
        for (const el of buttons) {
          const active = el.dataset.turn === ch.turn;
          el.classList.toggle('lit', active);
          el.classList.toggle('blink', !distance && !active);
          if (distance) el.setAttribute('aria-pressed', String(active));
        }
      },
      dispose() { box.remove(); },
    };
  }
  root.RQ.ui.turnArrows = turnArrows;
})(window);
