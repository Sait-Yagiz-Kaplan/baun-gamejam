import sharp from "sharp";
import fs from "node:fs";
fs.mkdirSync("public", { recursive: true });
for (let k = 0; k < 3; k++) {
  let seed = 77 + k * 88;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [sky, mid, low, horizon, sun, far, near, dark, front, light] = [
    [
      "#151337",
      "#53369a",
      "#db72a4",
      "#ffad68",
      "#fff0a1",
      "#8d4c89",
      "#503871",
      "#25234d",
      "#100f28",
      "#afef68",
    ],
    [
      "#081d41",
      "#165391",
      "#47bacc",
      "#ffe7a1",
      "#fffae0",
      "#437898",
      "#254b68",
      "#162d50",
      "#08162c",
      "#5bedd0",
    ],
    [
      "#2b143b",
      "#922d62",
      "#ef604b",
      "#ffbf56",
      "#fffaba",
      "#ba4750",
      "#7d3550",
      "#452041",
      "#190f29",
      "#ffab57",
    ],
  ][k];
  let s =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 180" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="' +
    sky +
    '"/><stop offset=".4" stop-color="' +
    mid +
    '"/><stop offset=".61" stop-color="' +
    low +
    '"/><stop offset=".76" stop-color="' +
    horizon +
    '"/><stop offset="1" stop-color="' +
    far +
    '"/></linearGradient></defs>';
  function box(x, y, w, h, c, o = 1) {
    s +=
      '<rect x="' +
      Math.floor(x) +
      '" y="' +
      Math.floor(y) +
      '" width="' +
      Math.ceil(w) +
      '" height="' +
      Math.ceil(h) +
      '" fill="' +
      c +
      '" opacity="' +
      o +
      '"/>';
  }
  function circle(x, y, r, c, alpha = 1) {
    for (let i = -r; i <= r; i++) {
      let n = Math.round(Math.sqrt(r * r - i * i));
      box(x - n, y + i, 2 * n + 1, 1, c, alpha);
    }
  }
  box(0, 0, 480, 180, "url(#a)");
  for (let i = 0; i < 210; i++) {
    let x = rand() * 480,
      y = rand() * 87;
    box(x, y, 1, 1, "white", 0.2 + rand() * 0.7);
    if (i % 14 === 0) {
      box(x - 1, y, 3, 1, "white", 0.6);
      box(x, y - 1, 1, 3, "white", 0.6);
    }
  }
  for (let [x, y] of [
    [282, 45],
    [395, 22],
    [225, 67],
  ])
    for (let i = 0; i < 23; i++)
      box(x + i * 2, y - i, 2, 1, "#fffeca", 1 - i / 23);
  const x = 337 + k * 13;
  for (let i = 4; i > 0; i--) circle(x, 90, 26 + 6 * i, sun, 0.055);
  circle(x, 90, 26, sun);
  for (let i = 0; i < 50; i++) {
    let x = rand() * 480,
      y = 64 + rand() * 43;
    for (let j = 0; j < 4; j++)
      box(x + j * 5, y - j, rand() * 36, 1, rand() > 0.5 ? horizon : low, 0.56);
  }
  function pine(x, y, h, c) {
    box(x - 1, y - h, 2, h, c);
    for (let i = 3; i < h * 0.87; i++) {
      let w = Math.floor(
        (0.09 + (i / h) * 0.18) * i * (0.65 + ((i % (h / 6)) / (h / 6)) * 0.5),
      );
      box(x - w, y - h + i, 2 * w + 1, 1, c);
    }
  }
  for (let i = 0; i < 3; i++) {
    let noise = 0;
    for (let j = 0; j < 480; j++) {
      noise = noise * 0.94 + rand() * 3 - 1.5;
      let y =
        109 +
        9 * i +
        noise +
        Math.sin(j * 0.07 + i * 2) * 6 +
        Math.sin(j * 0.17 + i * 3) * 2 -
        Math.abs(j - x) * 0.19;
      let c = [far, near, dark][i];
      box(j, y, 1, 180 - y, c);
      if (i > 0 && rand() > 0.56) pine(j, y + 2, 3 + rand() * 10, c);
    }
  }
  for (let j = 0; j < 480; j++) {
    let y = 142 + Math.sin(j * 0.04) * 6 - Math.abs(j - x) * 0.12;
    if (j > 350) y = 132 + Math.sin(j * 0.09) * 2;
    box(j, y, 1, 180 - y, front);
    box(j, y, 1, 1, mid);
    if (rand() > 0.53) box(j, y - rand() * 3, 1, 4, front);
    if ((j < 289 || j > 421) && rand() > 0.73)
      pine(
        j,
        y + 6,
        12 + rand() * Math.min(85, Math.abs(j - 355) * 0.66),
        front,
      );
  }
  for (let j = 0; j < 36; j++) {
    box(397, 96 + j, 1, 1, front);
    if (j < 10) {
      box(398, 96 + j, 15 - j * 0.9, 1, light);
      box(398, 96 + j, 2, 1, "white");
    }
  }
  const sprite = [
    "  wwww  ",
    " wwwwww ",
    " wwddddw",
    " wwdbbdw",
    " wwddddw",
    "  wwww  ",
    "gwwggww ",
    "ggwggww ",
    "ggwwwww ",
    "  dwwd  ",
    "  ww ww ",
  ];
  sprite.forEach((row, i) =>
    [...row].forEach((v, j) => {
      if (v != " ")
        box(
          370 + j * 2,
          111 + i * 2,
          2,
          2,
          { w: "#fbf4da", d: "#292545", g: light, b: "#6abac8" }[v],
        );
    }),
  );
  for (let j = 0; j < 55; j++)
    box(309 + rand() * 150, 135 + rand() * 40, 1 + rand() * 2, 1, mid, 0.45);
  for (let j = 0; j < 19; j++)
    box(345 + rand() * 15, 114 + rand() * 20, 1, 1, sun, 0.7);
  await sharp(Buffer.from(s + "</svg>"))
    .resize(1440)
    .png({ palette: true })
    .toFile("public/scene" + k + ".png");
}
