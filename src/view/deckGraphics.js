// Deck graphics drawn on a canvas. The menu shows the same drawings the board carries.

const GRAPHICS = {
  blank() {},

  stripes(context, width, height) {
    for (const [x, size] of [
      [0.28, 0.1],
      [0.42, 0.06],
      [0.52, 0.035],
      [0.59, 0.02],
    ]) {
      context.fillRect(width * x, 0, width * size, height);
    }
  },

  checker(context, width, height) {
    const size = height / 4;
    for (let column = 0; column < width / size; column++) {
      for (let row = 0; row < 4; row++) {
        if ((column + row) % 2 === 0) context.fillRect(column * size, row * size, size, size);
      }
    }
  },

  sun(context, width, height) {
    const [x, y, radius] = [width / 2, height / 2, height * 0.26];
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    const RAY_COUNT = 16;
    context.lineWidth = height * 0.05;
    for (let i = 0; i < RAY_COUNT; i++) {
      const angle = (i / RAY_COUNT) * Math.PI * 2;
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      context.beginPath();
      context.moveTo(x + dx * radius * 1.3, y + dy * radius * 1.3);
      context.lineTo(x + dx * width, y + dy * width);
      context.stroke();
    }
  },

  eye(context, width, height) {
    const [x, y] = [width / 2, height / 2];
    context.lineWidth = height * 0.07;
    context.beginPath();
    context.moveTo(x - width * 0.24, y);
    context.quadraticCurveTo(x, y - height * 0.85, x + width * 0.24, y);
    context.quadraticCurveTo(x, y + height * 0.85, x - width * 0.24, y);
    context.stroke();
    context.beginPath();
    context.arc(x, y, height * 0.2, 0, Math.PI * 2);
    context.fill();
  },

  bolt(context, width, height) {
    const points = [
      [0.18, 0.62],
      [0.52, 0.14],
      [0.48, 0.44],
      [0.82, 0.36],
      [0.46, 0.88],
      [0.51, 0.56],
    ];
    context.beginPath();
    for (const [x, y] of points) context.lineTo(width * x, height * y);
    context.closePath();
    context.fill();
  },
};

export function drawDeckGraphic(canvas, graphic, deckColor, graphicColor) {
  const context = canvas.getContext('2d');
  context.fillStyle = deckColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = graphicColor;
  context.strokeStyle = graphicColor;
  GRAPHICS[graphic](context, canvas.width, canvas.height);
}
