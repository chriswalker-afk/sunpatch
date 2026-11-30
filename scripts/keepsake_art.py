"""Generate assets/keepsakes.svg (PR16 cosmetic art) from the approved objects.svg.

Sprig shells are exact clones of the three approved Sprig poses with only the
body gradient renamed, so the face, screen, pose and bounds never change.
Run: python scripts/keepsake_art.py
"""
from pathlib import Path
import re
ROOT = Path(__file__).resolve().parents[1]
src = (ROOT / 'assets' / 'objects.svg').read_text()
def symbol(name):
    i = src.index(f'<symbol id="{name}"'); j = src.index('</symbol>', i) + len('</symbol>')
    return src[i:j]
def gradient(name):
    return re.search(r'<linearGradient[^>]*id="%s".*?</linearGradient>' % name, src, re.S).group(0)
SHELLS = {
    'moss': ('#eef2cf', '#9fb980', '#587a4f'),
    'brass': ('#fff3b6', '#dcae4e', '#9a6a28'),
}
POSES = ('sprig', 'sprig-point-right', 'sprig-point-up')
out = ['<svg xmlns="http://www.w3.org/2000/svg">', '<defs>', gradient('screen'), gradient('pot')]
for shell, (a, b, c) in SHELLS.items():
    out.append(f'<linearGradient id="{shell}-metal" x2=".6" y2="1"><stop stop-color="{a}"/><stop offset=".45" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient>')
out.append('</defs>')
for shell in SHELLS:
    for pose in POSES:
        body = symbol(pose).replace('url(#metal)', f'url(#{shell}-metal)')
        out.append(body.replace(f'<symbol id="{pose}"', f'<symbol id="{pose.replace("sprig", "sprig-" + shell, 1)}"', 1))
# Window-box plants share the approved pot so the box layout is unchanged.
pot = re.findall(r'<path d="M29 140H121.*?</symbol>', symbol('potplant'), re.S)[0].replace('</symbol>', '')
shadow = '<ellipse cx="75" cy="193" rx="59" ry="6" fill="#493a2c" opacity=".25"/>'
leaf = lambda x, y, r, s, fill: f'<path transform="translate({x} {y}) rotate({r}) scale({s})" d="M0 0Q-20 -27 -40 -9Q-19 12 0 0Z" fill="{fill}" stroke="#395d42" stroke-width="1.4"/>'
def sunflower(cx, cy, r):
    petals = ''.join(f'<ellipse cx="{cx}" cy="{cy - r * 1.55:.1f}" rx="{r * .42:.1f}" ry="{r * .8:.1f}" fill="#f3c43f" stroke="#b9852a" stroke-width="1.2" transform="rotate({a} {cx} {cy})"/>' for a in range(0, 360, 30))
    return petals + f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#7a4f2a" stroke="#4f3420" stroke-width="2"/><circle cx="{cx - r * .3:.1f}" cy="{cy - r * .3:.1f}" r="{r * .22:.1f}" fill="#9a6a3b"/>'
out.append('<symbol id="sunflower-pot" viewBox="0 0 150 200">' + shadow +
    '<path d="M75 140Q72 95 58 44M76 140Q84 100 103 64" stroke="#52764c" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    leaf(68, 112, 20, 1.2, '#759956') + leaf(82, 100, 160, 1.25, '#8caf60') + leaf(66, 80, 40, 1, '#9fba6a') +
    sunflower(58, 42, 13) + sunflower(103, 62, 11) + pot + '</symbol>')
tomato = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}" fill="#c8553a" stroke="#7f3324" stroke-width="2"/><path d="M{x - 5} {y - r + 2}l5 3 5 -3M{x} {y - r + 3}v-4" stroke="#3f6b3c" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="{x - r * .35:.1f}" cy="{y - r * .35:.1f}" r="{r * .22:.1f}" fill="#efa082" opacity=".8"/>'
out.append('<symbol id="tomato-pot" viewBox="0 0 150 200">' + shadow +
    '<path d="M60 140V26M90 140V26M60 70H90M60 105H90" stroke="#8a6a46" stroke-width="4" stroke-linecap="round"/>' +
    '<path d="M75 140Q60 112 78 92Q94 72 72 50Q62 38 76 24" stroke="#52764c" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    leaf(78, 112, 15, 1.1, '#759956') + leaf(74, 84, 170, 1.15, '#8caf60') + leaf(72, 56, 35, 1, '#9fba6a') + leaf(78, 34, 160, .9, '#679358') +
    tomato(56, 98, 10) + tomato(96, 74, 11) + tomato(58, 46, 9) + tomato(94, 118, 9) + pot + '</symbol>')
# Album swatches (no baked text): sign plaques and calculator casings.
def plaque(name, top, bottom, edge, ink):
    return (f'<symbol id="plaque-{name}" viewBox="0 0 160 100"><ellipse cx="80" cy="92" rx="62" ry="5" fill="#402f24" opacity=".22"/>'
            f'<g transform="rotate(-3 80 50)"><rect x="18" y="20" width="124" height="60" rx="14" fill="{bottom}" stroke="{edge}" stroke-width="5"/>'
            f'<rect x="26" y="27" width="108" height="46" rx="9" fill="{top}" opacity=".55"/>'
            f'<path d="M44 48H116M58 62H102" stroke="{ink}" stroke-width="7" stroke-linecap="round"/><circle cx="80" cy="31" r="4" fill="{ink}"/></g></symbol>')
out.append(plaque('default', '#9b6a48', '#6b4731', '#4c3327', '#f7e2ae'))
out.append(plaque('sage-enamel', '#8fb08e', '#4f7357', '#2f4a37', '#fbf3d6'))
out.append(plaque('terracotta', '#d38a62', '#9a4d33', '#5f2e20', '#fff1d8'))
def casing(name, a, b, edge):
    keys = ''.join(f'<rect x="{46 + c * 18}" y="{44 + r * 13}" width="14" height="10" rx="3" fill="#fff1cf" stroke="#887756"/>' for r in range(3) for c in range(4))
    return (f'<symbol id="casing-{name}" viewBox="0 0 160 100"><ellipse cx="80" cy="94" rx="46" ry="4" fill="#402f24" opacity=".22"/>'
            f'<rect x="38" y="6" width="84" height="86" rx="11" fill="{b}" stroke="{edge}" stroke-width="4"/><rect x="42" y="10" width="76" height="78" rx="8" fill="{a}" opacity=".6"/>'
            f'<rect x="46" y="18" width="68" height="18" rx="4" fill="#c9d6b0" stroke="#5d6a4b" stroke-width="2"/>{keys}</symbol>')
out.append(casing('default', '#e4d6ad', '#b6aa83', '#746047'))
out.append(casing('reclaimed-timber', '#d7a46c', '#9c6a40', '#5f3f26'))
out.append(casing('solar-cream', '#fff8e6', '#efe0b8', '#9c8a62'))
out.append('</svg>')
(ROOT / 'assets' / 'keepsakes.svg').write_text('\n'.join(out) + '\n')
print('Wrote assets/keepsakes.svg')
