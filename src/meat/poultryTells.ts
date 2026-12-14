import { canvasArt, line, oval, shape } from './ink';

export function chickenKickMarker() {
  return canvasArt(112, 64, c => {
    shape(c, 'M3 8 Q9 3 24 4 L99 4 L110 15 L110 49 L99 60 L18 60 Q8 60 3 55Z', '#ef9c5960', '#8d493d', 2.5);
    line(c, 'M6 17 V9 L24 7 M6 46 V55 L24 57 M90 7 H98 L106 16 M90 57 H98 L106 48', '#fff2b9', 3);
    // Three toes pointing along the direction the boot will travel.
    shape(c, 'M32 37 L54 30 L69 17 L73 18 L64 28 L84 23 L86 26 L68 33 L83 34 L85 37 L62 40 L45 46Z', '#9d533e', '#ffe4a2', 2);
  });
}

export function colonelSlamMarker() {
  return canvasArt(192, 144, c => {
    oval(c, 96, 72, 94, 70, '#964f4385');
    oval(c, 96, 72, 89, 65, '#fbd091');
    // Hollow center lets tile joints, seat rings and moving feet read through.
    c.globalCompositeOperation = 'destination-out';
    oval(c, 96, 72, 85, 62, '#ffffff');
    c.globalCompositeOperation = 'source-over';
    oval(c, 96, 72, 85, 62, '#e97c5963');
    for (let i = 0; i < 4; i++) {
      c.save(); c.translate(96, 72); c.scale(1, 72 / 96); c.rotate(i * Math.PI / 2);
      shape(c, 'M-9 -90 L8 -90 L0 -72Z', '#fff0bc', '#99513e', 2);
      c.restore();
    }
    line(c, 'M82 66 l14 8 14 -8 M82 75 l14 8 14 -8', '#fff1b6', 4);
  });
}
