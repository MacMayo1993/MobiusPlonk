/** Final passes over the painted window. The line work is baked once as the
 * level loads, with no extra draw calls or texture updates during play. */
export function skyFor(level: number) {
  if (level > 10) return 'celestial';
  if (level === 10) return 'eclipse';
  if (level === 9) return 'moonlight';
  if (level === 8) return 'twilight';
  if (level >= 5) return 'sunset';
  return 'day';
}

export function lightSky(image: HTMLImageElement, sky: ReturnType<typeof skyFor>) {
  if (sky === 'day') return image;
  const canvas = document.createElement('canvas');
  const w = (canvas.width = image.naturalWidth),
    h = (canvas.height = image.naturalHeight);
  const g = canvas.getContext('2d');
  if (!g || !w || !h) return image;
  g.drawImage(image, 0, 0);
  const sunset = sky === 'sunset',
    twilight = sky === 'twilight',
    endless = sky === 'celestial';
  const grade = g.createLinearGradient(0, 0, 0, h);
  grade.addColorStop(
    0,
    sunset ? '#55214775' : twilight ? '#241449a6' : endless ? '#080f32ed' : '#080d36b8',
  );
  grade.addColorStop(
    0.49,
    sunset ? '#fb69205c' : twilight ? '#c14c7457' : endless ? '#162650ba' : '#22418251',
  );
  grade.addColorStop(0.74, sunset ? '#ffbb4e4f' : twilight ? '#ffbc785d' : '#7388c221');
  grade.addColorStop(1, sunset ? '#38153752' : '#13153889');
  g.fillStyle = grade;
  g.fillRect(0, 0, w, h);
  const x = w * (sunset ? 0.82 : sky === 'moonlight' ? 0.15 : 0.84);
  const y = h * (sunset ? 0.52 : twilight ? 0.34 : 0.235);
  const r = w * (sunset ? 0.073 : 0.048);
  const dot = (cx: number, cy: number, size: number, fill: string) => {
    g.beginPath();
    g.arc(cx, cy, size, 0, 2 * Math.PI);
    g.fillStyle = fill;
    g.fill();
  };
  const light = sunset || sky === 'eclipse' ? '#ffb04e' : twilight ? '#ffcc9a' : '#bddfff';
  const bloom = g.createRadialGradient(x, y, r * 0.75, x, y, r * 5.6);
  bloom.addColorStop(0, light + 'e2');
  bloom.addColorStop(0.21, light + '54');
  bloom.addColorStop(1, light + '00');
  g.fillStyle = bloom;
  g.fillRect(0, 0, w, h);
  if (!sunset) {
    // Stable star positions across dusk, night and the mirrored Endless skies.
    for (let i = 1; i <= (endless ? 215 : twilight ? 42 : 97); i++) {
      const px = w * ((i * 0.618033989) % 1),
        py = h * ((i * i * 0.14159265) % 1) * (endless ? 0.98 : 0.61);
      const radius = w * (0.0006 + (0.0013 * (i % 7)) / 7);
      dot(px, py, radius, '#fff3d9aa');
      if (i % 13 === 1) {
        g.fillStyle = '#fff8e3';
        g.beginPath();
        for (let j = 0; j < 8; j++) {
          const a = (j * Math.PI) / 4,
            d = radius * (j % 2 ? 0.9 : 4);
          g.lineTo(px + Math.cos(a) * d, py + Math.sin(a) * d * 1.55);
        }
        g.fill();
      }
    }
  }
  if (endless || sky === 'eclipse') {
    g.strokeStyle = '#ffe4a485';
    g.lineWidth = Math.max(1, w / 940);
    for (let k = 1; k <= 4; k++) {
      g.beginPath();
      g.ellipse(x, y, r * (3.4 + k * 2), r * (1.1 + k * 0.5), -0.42, 0, Math.PI * 2);
      g.stroke();
      dot(
        x + Math.cos(-0.42) * r * (3.4 + k * 2) * (k % 2 ? 1 : -1),
        y + Math.sin(-0.42) * r * (3.4 + k * 2) * (k % 2 ? 1 : -1),
        r * (0.055 + k * 0.018),
        '#ffdd95',
      );
    }
  }
  dot(x, y, r, sunset ? '#ffedaf' : '#fff6d8');
  if (sky === 'eclipse') dot(x - r * 0.045, y + r * 0.025, r * 0.96, '#15132b');
  else if (twilight || endless)
    dot(x + r * 0.32, y - r * 0.19, r * 0.93, twilight ? '#6f5274' : '#21395b');
  else if (!sunset) {
    for (let i = 1; i <= 17; i++)
      dot(
        x + Math.cos(i * 2.4) * r * (i / 20),
        y + Math.sin(i * 2.4) * r * (i / 20),
        r * (0.04 + (i % 4) * 0.03),
        '#7177ae28',
      );
  }
  return canvas;
}
