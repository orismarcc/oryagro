"""
Gera todos os ícones do app a partir de public/pwa-icon-source.png
(logo OryAgro com fundo transparente: sol laranja + folha + lavoura).

- "any" (192, 512, favicons 32/16): logo sobre fundo transparente.
- apple-touch-icon (180): iOS não aceita transparência -> fundo branco.
- "maskable" (192, 512): fundo branco e a logo dentro da zona segura
  (o Android recorta em círculo/squircle; nada da logo pode ficar fora).

Rode: npm run pwa:icons   (precisa de Python 3 com Pillow)
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'public' / 'pwa-icon-source.png'
OUT = ROOT / 'public' / 'icons'
BRANCO = (255, 255, 255, 255)


def carregar_logo():
    im = Image.open(SRC).convert('RGBA')
    # A arte vem com alfa ~252 no "sólido": deixa 100% opaco para não ficar lavado.
    a = im.getchannel('A').point(lambda v: 255 if v >= 235 else v)
    im.putalpha(a)
    # Corta a margem transparente e centraliza num quadrado.
    im = im.crop(a.point(lambda v: 255 if v > 8 else 0).getbbox())
    lado = max(im.size)
    quad = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
    quad.paste(im, ((lado - im.width) // 2, (lado - im.height) // 2))
    return quad


def montar(logo, tamanho, ocupacao, fundo=(0, 0, 0, 0)):
    """Logo ocupando `ocupacao` (0–1) do lado, centralizada sobre `fundo`."""
    interno = round(tamanho * ocupacao)
    peca = logo.resize((interno, interno), Image.LANCZOS)
    tela = Image.new('RGBA', (tamanho, tamanho), fundo)
    pos = (tamanho - interno) // 2
    tela.alpha_composite(peca, (pos, pos))
    return tela


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    logo = carregar_logo()
    itens = [
        ('icon-512.png', 512, 0.92, (0, 0, 0, 0)),
        ('icon-192.png', 192, 0.92, (0, 0, 0, 0)),
        ('favicon-32.png', 32, 1.0, (0, 0, 0, 0)),
        ('favicon-16.png', 16, 1.0, (0, 0, 0, 0)),
        ('apple-touch-icon.png', 180, 0.80, BRANCO),
        # zona segura do maskable = círculo de 80% do lado; a logo (quase redonda) cabe em 70%
        ('icon-512-maskable.png', 512, 0.70, BRANCO),
        ('icon-192-maskable.png', 192, 0.70, BRANCO),
    ]
    for nome, tam, ocup, fundo in itens:
        img = montar(logo, tam, ocup, fundo)
        if fundo[3] == 255:
            img = img.convert('RGB')
        img.save(OUT / nome, optimize=True)
        print(f'  ok {nome} ({tam}x{tam})')


if __name__ == '__main__':
    main()
