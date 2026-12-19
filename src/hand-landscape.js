const schemes = {
  morning: ["#68bfc5", "#fff3bd", "#82b6a9", "#4c9184", "#206359", "#0f423d"],
  sunset: ["#e79274", "#ffdf9c", "#d38c6d", "#966565", "#485662", "#183f42"],
  night: ["#172044", "#7472a4", "#4f5480", "#343e68", "#212d53", "#121e34"],
};
const cache = new Map();

export function landscape(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const canvas = document.createElement("canvas");
  canvas.width = 1800;
  canvas.height = 600;
  const context = canvas.getContext("2d");
  context.scale(2, 2);
  const palette = schemes[theme];
  const night = theme === "night";
  let seed = night ? 193 : theme === "morning" ? 37 : 8;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function gradient(top, bottom, start, end) {
    const paint = context.createLinearGradient(0, top, 0, bottom);
    paint.addColorStop(0, start);
    paint.addColorStop(1, end);
    return paint;
  }
  function tree(left, top, height) {
    context.beginPath();
    context.moveTo(left, top - height);
    for (const side of [1, -1]) {
      for (let layer = 1; layer <= 5; layer++) {
        const level = top - height + (height * layer) / 5;
        const spread = side * height * (layer / 30 + 0.045);
        context.lineTo(left + spread, level);
        context.lineTo(left + spread * 0.48, level - height * 0.024);
      }
      context.lineTo(left, top + 1);
      context.fill();
      context.beginPath();
      context.moveTo(left, top - height);
    }
  }

  context.fillStyle = gradient(0, 185, palette[0], palette[1]);
  context.fillRect(0, 0, 900, 300);
  context.fillStyle = "#fff6ca";
  if (night) {
    for (let index = 0; index < 230; index++) {
      context.fillRect(random() * 900, random() * 170, random() + 0.5, 1.2);
    }
  }
  const sun = night ? 745 : 651;
  context.shadowColor = "#ffeda8";
  context.shadowBlur = 36;
  context.beginPath();
  context.arc(sun, night ? 66 : 101, night ? 24 : 46, 0, 2 * Math.PI);
  context.fill();
  context.shadowBlur = 0;
  for (let layer = 0; layer < 3; layer++) {
    context.fillStyle = palette[layer + 2];
    context.beginPath();
    context.moveTo(0, 195);
    for (let pixel = 0; pixel <= 900; pixel += 3) {
      const ridge =
        100 +
        33 * layer +
        0.08 * (120 - Math.abs(pixel - sun)) +
        14 * Math.sin(pixel / 65 + layer * 3) +
        8 * Math.cos(pixel / 24 + layer) +
        3 * random();
      context.lineTo(pixel, ridge);
    }
    context.lineTo(900, 195);
    context.fill();
  }
  context.fillStyle = gradient(186, 300, palette[1], palette[3]);
  context.fillRect(0, 186, 900, 114);
  for (let index = 0; index < 340; index++) {
    const depth = random() * 112;
    const center = sun + (random() - 0.5) * (65 + depth * 1.7);
    context.fillStyle = index % 3 ? "#fff3bd90" : "#fffded66";
    context.fillRect(
      center,
      depth + 186,
      2 + random() * 22,
      0.4 + random() * 1.5,
    );
  }
  for (const side of [1, -1]) {
    context.fillStyle = palette[5];
    const length = side === 1 ? 590 : 149;
    for (let offset = 0; offset < length; offset++) {
      const left = side === 1 ? offset : 899 - offset;
      const height = (1 - offset / length) ** 1.1;
      const top = 310 - height * 138 + Math.sin(offset / 22) * 7;
      context.fillRect(left, top, 1, 300 - top);
      if (offset % 3 === 0) tree(left, top, 4 + random() * 105 * height);
    }
  }
  context.fillStyle = palette[5];
  for (const [left, height] of [
    [14, 240],
    [67, 180],
    [887, 225],
    [839, 137],
    [816, 93],
  ]) {
    tree(left, 300, height);
  }
  context.strokeStyle = palette[5];
  context.lineWidth = 1.8;
  for (const [left, top] of [
    [520, 68],
    [544, 54],
    [569, 65],
  ]) {
    context.beginPath();
    context.moveTo(left - 9, top - 4);
    context.quadraticCurveTo(left - 2, top - 4, left, top);
    context.quadraticCurveTo(left + 2, top - 4, left + 9, top - 4);
    context.stroke();
  }
  cache.set(theme, canvas);
  return canvas;
}
