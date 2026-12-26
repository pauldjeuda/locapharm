#!/usr/bin/env python3
"""Icônes de notification Android, tirées du logo officiel (brand/svg/app-icon.svg). Relancer si le logo change.

- ic_stat_locapharm : petite icône. Android n'en garde que la forme, en une seule couleur.
- ic_notification_logo : logo complet en couleurs, affiché à droite du texte.

Dépendances : pip install cairosvg pillow
"""
import io
import os
import re

import cairosvg
from PIL import Image

RES = 'android/app/src/main/res'
svg = open('brand/svg/app-icon.svg', encoding='utf-8').read()
els = re.findall(r'<(?:path|circle|ellipse)[^>]*/>', svg)
cross = next(e for e in reversed(els) if 'stroke-linejoin="round"' in e)
pin, hole = els[-2], els[-1]


def paint(el, color, stroke=0):
    el = re.sub(r' (fill|stroke|stroke-width|stroke-linejoin)="[^"]*"', '', el)
    extra = f' stroke="{color}" stroke-width="{stroke}" stroke-linejoin="round"' if stroke else ''
    return el.replace('/>', f' fill="{color}"{extra}/>')


# Blanc = visible, noir = transparent : un liseré vide détache le repère de la croix, même à 24 px.
shape = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 6 100 100"><rect y="6" width="100" height="100" fill="#000"/>'
    + paint(cross, '#fff', 8)
    + paint(pin, '#000', 14)
    + paint(pin, '#fff')
    + paint(hole, '#000')
    + '</svg>'
)
for dpi, px in {'mdpi': 24, 'hdpi': 36, 'xhdpi': 48, 'xxhdpi': 72, 'xxxhdpi': 96}.items():
    big = Image.open(io.BytesIO(cairosvg.svg2png(bytestring=shape.encode(), output_width=px * 8, output_height=px * 8)))
    alpha = big.convert('L').resize((px, px), Image.LANCZOS)
    icon = Image.new('RGBA', (px, px), (255, 255, 255, 0))
    icon.putalpha(alpha)
    os.makedirs(f'{RES}/drawable-{dpi}', exist_ok=True)
    icon.save(f'{RES}/drawable-{dpi}/ic_stat_locapharm.png')

cairosvg.svg2png(bytestring=svg.encode(), write_to=f'{RES}/drawable-nodpi/ic_notification_logo.png', output_width=256, output_height=256)
