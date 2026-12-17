/* icons.js: all pictures are drawn here as SVG, so nothing has to be downloaded. */
(function () {
  'use strict';
  const line = (d, vb) => '<svg viewBox="0 0 ' + (vb || '24 24') + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';

  const I = {
    m: line('<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 4v4M4.6 9.6l1.8 1.8M19.4 9.6l-1.8 1.8M9.8 6.2 12 4l2.2 2.2"/>'),
    a: line('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/>'),
    n: line('<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1Z"/><path d="M17 4v3M15.500 5.500h3"/>'),
    speak: line('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>').replace('M15.500 9a4', '"/><path class="wave" d="M15.500 9a4').replace('M18 6.500a8', '"/><path class="wave late" d="M18 6.500a8'),
    mic: line('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>'),
    camera: line('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>'),
    check: line('<path class="draw" pathLength="1" d="m5 12.500 4.500 4.500L19 7.500"/>'),
    back: line('<path d="M9 5l7 7-7 7"/>'),
    gear: line('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.500"/></svg>',
    bell: line('<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>'),
    ask: line('<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .800-1 1.700M12 16.800v.1"/>'),
    edit: line('<path d="m5 19 1-4L16 5l3 3L9 18z"/>'),
    trash: line('<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/>'),
    plus: line('<path d="M12 5v14M5 12h14"/>'),
    minus: line('<path d="M5 12h14"/>')
  };

  // Gradients need an id of their own in every drawing.
  let uid = 0;
  const stops = (list) => list.map((x) => '<stop offset="' + x[0] + '" stop-color="' + x[1] + '"' + (x[2] === undefined ? '' : ' stop-opacity="' + x[2] + '"') + '/>').join('');
  const down = (id, list) => '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + stops(list) + '</linearGradient>';
  const glow = (id, list, at) => '<radialGradient id="' + id + '" ' + (at || '') + '>' + stops(list) + '</radialGradient>';
  // Light from above on a round body: bright on top, darker towards the bottom edge.
  const body = (id, light, mid, dark) => down(id, [[0, mid], [0.22, light], [0.6, mid], [1, dark]]);

  /** A drawing of the medicine. color is only given for the sample prescription;
   *  for a real one the drawing stays grey so nobody mistakes it for the real pill. */
  function medicine(form, color) {
    const u = 'g' + (++uid);
    const tone = { '#e58fa5': ['#ffb9cb', '#e5688a', '#a83459'], '#f3d46b': ['#fff0b0', '#f2c53d', '#b98510'], '#ffffff': ['#ffffff', '#eceff6', '#b9bfd0'] }[color] || ['#ffffff', '#e3e6ee', '#aab0c0'];
    const defs = '<defs>' + body(u + 'a', tone[0], tone[1], tone[2]) + body(u + 'w', '#ffffff', '#eef0f6', '#b6bccd') +
      glow(u + 's', [[0, '#12152b', 0.28], [1, '#12152b', 0]]) + '</defs>';
    const shade = '<ellipse cx="60" cy="98" rx="38" ry="7" fill="url(#' + u + 's)"/>';
    const A = 'fill="url(#' + u + 'a)"';
    const W = 'fill="url(#' + u + 'w)"';
    const art = {
      tablet: shade + '<path d="M22 58v8c0 14 17 24 38 24s38-10 38-24v-8z" fill="' + tone[2] + '"/><ellipse cx="60" cy="57" rx="38" ry="24" ' + A + '/><ellipse cx="60" cy="56" rx="31" ry="18.500" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.500"/><path d="M36 66 84 46" stroke="' + tone[2] + '" stroke-width="3" stroke-linecap="round"/>',
      capsule: shade + '<g transform="rotate(-32 60 58)"><path d="M60 40H36a18 18 0 0 0 0 36h24z" ' + W + '/><path d="M58 39h26a19 19 0 0 1 0 38H58z" ' + A + '/><rect x="30" y="45" width="56" height="5" rx="2.500" fill="#fff" fill-opacity=".75"/></g>',
      syrup: shade + '<path d="M50 30h20v10c0 5 14 8 14 20v28a8 8 0 0 1-8 8H44a8 8 0 0 1-8-8V60c0-12 14-15 14-20z" ' + A + '/><rect x="46" y="16" width="28" height="16" rx="3" ' + W + '/><rect x="36" y="62" width="48" height="22" fill="#fff"/><path d="M43 69h26M43 76h18" stroke="#9aa1b5" stroke-width="2.500" stroke-linecap="round"/>',
      drops: shade + '<path d="M60 16c16 20 27 34 27 49a27 27 0 0 1-54 0c0-15 11-29 27-49z" ' + A + '/><path d="M44 66a16 16 0 0 0 11 15" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="4" stroke-linecap="round"/>'
    };
    const unknown = '<rect x="28" y="28" width="64" height="64" rx="12" fill="#fff" stroke="#9aa1b5" stroke-width="3" stroke-dasharray="7 6"/>';
    return '<svg viewBox="0 0 120 120" aria-hidden="true">' + defs + (art[form] || unknown) + '</svg>';
  }

  /* The light at each time of day. People who cannot read still know morning from night. */
  function sky(s) {
    const u = 'g' + (++uid);
    const back = { m: [[0, '#ff9a62'], [0.55, '#ffbf85'], [1, '#ffe2b8']], a: [[0, '#1f8df2'], [1, '#9bdcff']], n: [[0, '#0d1136'], [1, '#39408f']] }[s];
    const ball = {
      m: '<g class="orb"><circle cx="60" cy="66" r="46" fill="url(#' + u + 'h)"/><circle cx="60" cy="66" r="22" fill="#fff6dc"/></g><rect y="66" width="120" height="14" fill="#f07f4f"/><path d="M0 66h120" stroke="#fff" stroke-opacity=".7" stroke-width="1.200"/>',
      a: '<g class="orb"><circle cx="60" cy="38" r="40" fill="url(#' + u + 'h)"/><circle cx="60" cy="38" r="17" fill="#ffd83d"/></g>',
      n: '<g fill="#fff"><circle class="star" cx="24" cy="20" r="1.300"/><circle class="star late" cx="36" cy="52" r="1"/><circle class="star" cx="96" cy="18" r="1.200"/><circle class="star late" cx="102" cy="50" r="1.300"/></g><g class="orb"><circle cx="60" cy="40" r="38" fill="url(#' + u + 'h)"/><path d="M65 20a21 21 0 1 0 15 33 18 18 0 0 1-15-33z" fill="#f4f1ff"/></g>'
    }[s];
    const halo = { m: ['#fff3cf', 0.95], a: ['#fff7c9', 0.9], n: ['#aab2ff', 0.45] }[s];
    return '<svg class="sky" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' + down(u + 'b', back) + glow(u + 'h', [[0, halo[0], halo[1]], [1, halo[0], 0]]) +
      '</defs><rect width="120" height="80" fill="url(#' + u + 'b)"/>' + ball + '</svg>';
  }

  /** First screen: a capsule whose two halves come together. */
  function hero() {
    const u = 'g' + (++uid);
    const beads = [[206, 92, 0], [222, 110, 1], [238, 88, 2], [252, 108, 0], [266, 90, 1], [214, 126, 2], [232, 130, 0], [248, 126, 1], [264, 118, 2], [280, 104, 0], [222, 76, 1], [250, 74, 0], [194, 108, 2], [278, 124, 1], [198, 78, 0]];
    return '<svg class="hero-art" viewBox="0 0 360 220" aria-hidden="true"><defs>' +
      body(u + 'w', '#ffffff', '#e9ecf6', '#a9b1cc') +
      down(u + 'g', [[0, '#ffb15c', 0.95], [0.25, '#ffd9a6', 0.75], [0.6, '#ff8b2b', 0.8], [1, '#c9500a', 0.95]]) +
      glow(u + 's', [[0, '#05071c', 0.45], [1, '#05071c', 0]]) + glow(u + 'l', [[0, '#ffffff', 0.35], [1, '#ffffff', 0]]) +
      ['#ffffff', '#ffe08a', '#ff5d3a'].map((c, i) => glow(u + 'b' + i, [[0, '#ffffff'], [0.45, c], [1, ['#c3c9dd', '#d79a1c', '#a82408'][i]]], 'cx=".35" cy=".3" r=".8"')).join('') + '</defs>' +
      '<circle cx="190" cy="96" r="130" fill="url(#' + u + 'l)"/><ellipse class="floor" cx="180" cy="198" rx="112" ry="13" fill="url(#' + u + 's)"/>' +
      '<g class="float"><g transform="rotate(-18 180 102)">' +
      '<g class="half right"><path d="M180 56h74a46 46 0 0 1 0 92h-74z" fill="#ff9a3d" fill-opacity=".85"/><g class="beads">' +
      beads.map((b) => '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="9.500" fill="url(#' + u + 'b' + b[2] + ')"/>').join('') +
      '</g><path d="M180 56h74a46 46 0 0 1 0 92h-74z" fill="url(#' + u + 'g)" fill-opacity=".38"/><rect x="190" y="66" width="76" height="11" rx="5.500" fill="#fff" fill-opacity=".7"/></g>' +
      '<g class="half left"><path d="M186 53h-80a49 49 0 0 0 0 98h80z" fill="url(#' + u + 'w)"/><rect x="94" y="65" width="80" height="12" rx="6" fill="#fff"/><path d="M180 53v98" stroke="#8d96b5" stroke-opacity=".45" stroke-width="1.500"/></g>' +
      '</g></g></svg>';
  }

  window.Art = { sky: sky, hero: hero };
  window.Icons = I;
  window.medicineArt = medicine;
})();
