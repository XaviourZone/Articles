// Small animated SVG illustrations for each kind of quantum computer.
const wrap = body => `<svg viewBox="0 0 240 96" role="img" aria-hidden="true">${body}</svg>`;
const pulse = (attr, vals, dur, begin = '0s') => `<animate attributeName="${attr}" values="${vals}" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>`;

export function typeSVG(key) {
  switch (key) {
    case 'sc': { // chip with crosses
      let s = `<rect x="70" y="10" width="100" height="76" rx="6" fill="#b8c0d2" opacity=".18" stroke="#f2c063" stroke-opacity=".6"/>`;
      [[95, 35], [120, 35], [145, 35], [107, 62], [133, 62]].forEach(([x, y], i) => {
        s += `<g><path d="M${x - 9} ${y}h18M${x} ${y - 9}v18" stroke="#38d6ff" stroke-width="4" stroke-linecap="round">${pulse('stroke', '#38d6ff;#a98bff;#ff4f9a;#38d6ff', '3s', i * 0.4 + 's')}</path></g>`;
      });
      s += `<path d="M95 35H145M95 35 107 62M120 35 107 62M120 35 133 62M145 35 133 62M107 62H133" stroke="#f2c063" stroke-opacity=".5" stroke-dasharray="2 3"/>`;
      return wrap(s);
    }
    case 'ion': {
      let s = `<rect x="30" y="22" width="180" height="6" rx="3" fill="#8f9bb8"/><rect x="30" y="68" width="180" height="6" rx="3" fill="#8f9bb8"/>`;
      for (let i = 0; i < 6; i++) s += `<circle cx="${60 + i * 24}" cy="48" r="5" fill="#38d6ff">${pulse('cy', '47;49;47', 1.4 + i * 0.1 + 's')}</circle>`;
      s += `<line x1="10" y1="48" x2="230" y2="48" stroke="#ff4f9a" stroke-width="2" opacity=".0">${pulse('opacity', '0;.8;0', '2s')}</line>`;
      return wrap(s);
    }
    case 'atom': {
      let s = '';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
        const x = 40 + c * 20, y = 18 + r * 20, on = (r * 9 + c) % 4 !== 1;
        s += `<circle cx="${x}" cy="${y}" r="8" fill="#a98bff" opacity=".12"/>`;
        if (on) s += `<circle cx="${x}" cy="${y}" r="3.2" fill="#e9eefc">${pulse('opacity', '1;.4;1', 1.5 + ((r + c) % 3) * 0.5 + 's')}</circle>`;
      }
      s += `<circle cx="120" cy="38" r="14" fill="none" stroke="#ff4f9a" stroke-width="1.5">${pulse('r', '6;18;6', '2.4s')}${pulse('opacity', '1;0;1', '2.4s')}</circle>`;
      return wrap(s);
    }
    case 'photon': {
      const p1 = 'M10 30 C 60 30, 70 66, 120 66 S 180 30, 230 30', p2 = 'M10 66 C 60 66, 70 30, 120 30 S 180 66, 230 66';
      let s = `<path d="${p1}" stroke="#5f7dff" stroke-width="3" fill="none" opacity=".6"/><path d="${p2}" stroke="#5f7dff" stroke-width="3" fill="none" opacity=".6"/>`;
      [0, 0.8, 1.6].forEach((b, i) => {
        s += `<circle r="4.5" fill="${i % 2 ? '#ff4f9a' : '#38d6ff'}"><animateMotion dur="2.4s" begin="${b}s" repeatCount="indefinite" path="${i % 2 ? p2 : p1}"/></circle>`;
      });
      return wrap(s);
    }
    case 'spin': {
      let s = '<rect x="20" y="62" width="200" height="16" rx="3" fill="#3b3560"/>';
      for (let i = 0; i < 7; i++) s += `<rect x="${32 + i * 27}" y="22" width="12" height="40" rx="3" fill="#f2c063" opacity=".75"/>`;
      [[66, 1], [120, -1], [174, 1]].forEach(([x, d], i) => {
        s += `<g transform="translate(${x} 70)"><circle r="7" fill="#38d6ff" opacity=".35"/><line x1="0" y1="${6 * d}" x2="0" y2="${-6 * d}" stroke="#fff" stroke-width="2.4"><animateTransform attributeName="transform" type="rotate" values="0;180;180;0" dur="${3 + i}s" repeatCount="indefinite"/></line></g>`;
      });
      return wrap(s);
    }
    case 'topo': {
      let s = '<rect x="30" y="44" width="180" height="8" rx="4" fill="#8f9bb8" opacity=".6"/><rect x="30" y="52" width="180" height="10" rx="3" fill="#f2c063" opacity=".35"/>';
      [36, 204].forEach((x, i) => { s += `<circle cx="${x}" cy="48" r="9" fill="#a98bff">${pulse('r', '7;11;7', '1.8s', i * 0.9 + 's')}</circle>`; });
      s += `<path d="M36 48 Q120 0 204 48" stroke="#a98bff" stroke-dasharray="4 4" fill="none" opacity=".7">${pulse('stroke-dashoffset', '0;-16', '1s')}</path>`;
      return wrap(s);
    }
    case 'anneal': {
      const land = 'M10 30 C 40 30, 45 70, 70 62 S 100 22, 125 50 S 150 88, 175 80 S 210 30, 230 26';
      return wrap(`<path d="${land}" stroke="#5f7dff" stroke-width="3" fill="none"/><circle r="7" fill="#f2c063"><animateMotion dur="4s" repeatCount="indefinite" keyPoints="0;0.62;0.62" keyTimes="0;0.7;1" calcMode="linear" path="${land}"/></circle><text x="175" y="94" fill="#9aa7c7" font-size="10" text-anchor="middle" font-family="Inter, sans-serif">lowest energy = answer</text>`);
    }
  }
  return wrap('');
}
