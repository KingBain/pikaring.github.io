// A casual prompt only. Anyone can see this PIN or open game.html directly.
const PIN = '4567';
const pin = document.querySelector('#pin');
const error = document.querySelector('#error');

pin.addEventListener('input', () => { error.textContent = ''; });
pin.form.addEventListener('submit', event => {
  event.preventDefault();
  if (pin.value !== PIN) {
    error.textContent = 'Incorrect PIN. Try again.';
    pin.value = '';
    pin.focus();
    return;
  }
  location.replace('game.html' + location.search + location.hash);
});
