"""Extrae el cuerpo de un artículo de guía (Vandal, Eurogamer, 3DJuegos).

uso: python3 -I limpiar.py sitio archivo.html url salida_base
Genera salida_base.md (texto con marcas [IMG n]) y salida_base.json (imágenes).
"""
import sys, re, json, html
from html.parser import HTMLParser

SKIP = {'script', 'style', 'noscript', 'svg', 'nav', 'footer', 'form', 'iframe', 'button', 'template', 'aside'}
BLOCK = {'p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'td', 'th', 'figcaption', 'blockquote', 'dt', 'dd', 'tr', 'div'}


class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.out, self.cur, self.tag, self.imgs = [], [], None, []
        self.cells = None

    def handle_starttag(self, t, a):
        a = dict(a)
        if t in SKIP:
            self.skip += 1
        if self.skip:
            return
        if t == 'tr':
            self.flush(); self.cells = []
            return
        if t in ('td', 'th') and self.cells is not None:
            self.flush(); self.tag = 'cell'
            return
        if t in BLOCK:
            self.flush(); self.tag = t
        if t == 'br':
            self.cur.append(' ')
        if t == 'img':
            src = ''
            if a.get('data-uri'):
                src = 'https://assetsio.gnwcdn.com/' + a['data-uri'] + '?width=1400&quality=85&format=jpg&auto=webp'
            else:
                src = a.get('data-src') or a.get('data-lazy-src') or a.get('data-original') or a.get('src') or ''
                ss = a.get('data-srcset') or a.get('srcset') or ''
                if ss:
                    cand = [c.strip().split(' ') for c in ss.split(',') if c.strip()]
                    def w(c):
                        try:
                            return int(re.sub(r'\D', '', c[1])) if len(c) > 1 else 0
                        except ValueError:
                            return 0
                    best = max(cand, key=w)
                    src = best[0] or src
            self.flush()
            self.imgs.append({'src': html.unescape(src), 'alt': (a.get('alt') or '').strip(),
                              'w': a.get('width'), 'h': a.get('height')})
            self.out.append(f'[IMG {len(self.imgs) - 1}]')

    def handle_endtag(self, t):
        if t in SKIP and self.skip:
            self.skip -= 1
            return
        if self.skip:
            return
        if t in ('td', 'th') and self.cells is not None:
            txt = re.sub(r'\s+', ' ', ''.join(self.cur)).strip(); self.cur = []; self.tag = None
            self.cells.append(txt)
            return
        if t == 'tr' and self.cells is not None:
            if any(self.cells):
                self.out.append('| ' + ' | '.join(self.cells) + ' |')
            self.cells = None
            return
        if t in BLOCK:
            self.flush()

    def handle_data(self, d):
        if not self.skip:
            self.cur.append(d)

    def flush(self):
        txt = re.sub(r'\s+', ' ', ''.join(self.cur)).strip()
        if txt:
            pre = {'h1': '# ', 'h2': '## ', 'h3': '### ', 'h4': '#### ', 'li': '- '}.get(self.tag, '')
            self.out.append(pre + txt)
        self.cur = []
        self.tag = None


RUIDO = [
    r'^PUBLICIDAD$', r'^Índice\s*1\.', r'^Image credit', r'^Por favor, activa las cookies', r'Ver en YouTube$',
    r'^Gracias a Map Genie', r'^En nuestra guía y walkthrough de Grand Theft Auto VI encontrarás',
    r'^También puedes descubrir cuáles son los mejores coches de GTA 6',
    r'^Comparte en ', r'^Más ↓$', r'^\| *\|$', r'^Skip to main content', r'^Ir al índice de la guía', r'^Créditos de la imagen',
    r'^Guía por ', r'^Colaboración adicional', r'^Actualizado el ', r'^Redactor$', r'^¿Te ha gustado', r'votos\)$',
    r'^En 3DJuegos \|', r'\| Eurogamer\.es$', r'^.{0,40} · \d{1,2}:\d{2} \d{1,2}/\d{1,2}/\d{4}$', r'^35 cosas que puedes hacer',
]


def recortar(sitio, lineas):
    ini, fin = 0, len(lineas)
    if sitio == 'vandal':
        for i, l in enumerate(lineas):
            if l.startswith('# '):
                ini = i; break
        for i in range(ini, len(lineas)):
            if lineas[i].startswith('## Artículos relacionados') or lineas[i].startswith('## Guía Grand Theft Auto VI'):
                fin = i; break
        # quitar bloque del autor al final
        while fin > ini and (re.search(r'Redactor|¿Te ha gustado', lineas[fin - 1]) or re.match(r'^\[IMG \d+\]$', lineas[fin - 1])):
            fin -= 1
    elif sitio == 'eurogamer':
        for i, l in enumerate(lineas):
            if l.startswith('## También te puede interesar'):
                fin = i; break
    elif sitio == '3djuegos':
        for i, l in enumerate(lineas):
            if 'publicaciones de' in l:
                ini = i + 1
        for i in range(ini, len(lineas)):
            if lineas[i].startswith('Facebook Twitter Flipboard') or lineas[i].startswith('Los mejores comentarios'):
                fin = i; break
    return ini, fin


def main():
    sitio, archivo, url, base = sys.argv[1:5]
    enc = 'cp1252' if sitio == 'vandal' else 'utf-8'
    raw = open(archivo, encoding=enc, errors='replace').read()
    m = re.search(r'<title>(.*?)</title>', raw, re.S)
    titulo = html.unescape(re.sub(r'\s+', ' ', m.group(1))).strip() if m else ''
    titulo = re.sub(r'\s*[-|]\s*(Vandal|Eurogamer\.es|3DJuegos.*|Grand Theft Auto VI)$', '', titulo)
    p = P(); p.feed(raw); p.flush()
    ini, fin = recortar(sitio, p.out)
    cuerpo = [l for l in p.out[ini:fin] if not any(re.search(r, l) for r in RUIDO)]

    usadas, texto = [], []
    for l in cuerpo:
        m = re.match(r'^\[IMG (\d+)\]$', l)
        if not m:
            texto.append(l); continue
        im = p.imgs[int(m.group(1))]
        s, alt = im['src'], im['alt']
        malo = (not s or s.startswith('data:') or s.endswith('.svg') or 'ytimg.com' in s or 'gravatar' in s
                or re.search(r'logo|avatar|icon|autor|author|alex-ramirez|ad-choices', s + ' ' + alt, re.I)
                or (im['w'] and im['w'].isdigit() and int(im['w']) < 250))
        if malo:
            continue
        if s.startswith('//'):
            s = 'https:' + s
        usadas.append({'n': len(usadas), 'src': s, 'alt': alt})
        texto.append(f'[IMG {len(usadas) - 1}] {alt}')

    with open(base + '.md', 'w') as f:
        f.write(f'TITULO: {titulo}\nFUENTE: {url}\n\n' + '\n'.join(texto) + '\n')
    json.dump({'titulo': titulo, 'url': url, 'imagenes': usadas}, open(base + '.json', 'w'), ensure_ascii=False, indent=1)
    print(f'{sitio}/{base.rsplit("/", 1)[-1]}: {sum(len(x) for x in texto)} car., {len(usadas)} img')


main()
