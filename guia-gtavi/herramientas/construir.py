"""Construye la guía: contenido/*.md -> salida/guia-gtavi.html -> salida/guia-gtavi.pdf

uso: python3 herramientas/construir.py [--solo-html] [--capitulos 01,02]

Formato de los capítulos (contenido/NN-nombre.md):

    ---
    numero: 1
    titulo: Bienvenido a Leónida
    entradilla: Texto corto de presentación.
    portadilla: vandal/novedades-00.jpg
    ---
    ## Sección (aparece en el índice)
    ### Subsección
    Texto en Markdown, tablas incluidas.

    ![Pie de foto](vandal/archivo-03.jpg)          imagen a todo el ancho
    ![Pie de foto](vandal/archivo-03.jpg){.der}    imagen a la derecha, texto alrededor
    ![Pie de foto](vandal/archivo-03.jpg){.izq}    imagen a la izquierda

    :::consejo Título opcional
    Texto del recuadro.
    :::
    (también :::atencion, :::nota, :::ficha Título, :::galeria con imágenes, :::columnas)
"""
import os, re, sys, html, json, glob
import markdown

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONT = os.path.join(RAIZ, 'contenido')
IMG = os.path.join(RAIZ, 'imagenes')
SAL = os.path.join(RAIZ, 'salida')

usadas, faltan = [], []


def slug(t):
    import unicodedata
    t = unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def figura(alt, ruta, clase=''):
    p = os.path.join(IMG, ruta)
    if not os.path.isfile(p):
        faltan.append(ruta)
        return ''
    usadas.append(ruta)
    cap = f'<figcaption>{html.escape(alt)}</figcaption>' if alt else ''
    return f'<figure class="fig {clase}"><img src="{html.escape(p)}" alt="{html.escape(alt)}">{cap}</figure>'


RE_IMG = re.compile(r'^!\[(.*?)\]\((.*?)\)(?:\{\.([\w-]+)\})?\s*$')
TIPOS = {'consejo': 'Consejo', 'atencion': 'Atención', 'nota': 'Dato', 'ficha': '', 'galeria': '', 'columnas': ''}


def bloques(texto):
    """Convierte :::tipo ... ::: e imágenes sueltas en HTML (con markdown dentro)."""
    salida, pila = [], []
    for linea in texto.split('\n'):
        m = re.match(r'^:::(\w+)\s*(.*)$', linea)
        if m and m.group(1) in TIPOS:
            tipo, titulo = m.group(1), m.group(2).strip()
            pila.append(tipo)
            etiqueta = titulo or TIPOS[tipo]
            cab = f'<div class="caja-titulo">{html.escape(etiqueta)}</div>' if etiqueta else ''
            salida.append(f'\n<div class="caja {tipo}" markdown="1">\n{cab}\n')
            continue
        if linea.strip() == ':::' and pila:
            pila.pop()
            salida.append('\n</div>\n')
            continue
        m = RE_IMG.match(linea)
        if m:
            salida.append('\n' + figura(m.group(1), m.group(2), m.group(3) or 'ancha') + '\n')
            continue
        salida.append(linea)
    return '\n'.join(salida)


def leer_capitulo(ruta):
    raw = open(ruta, encoding='utf-8').read()
    meta = {}
    m = re.match(r'^---\n(.*?)\n---\n', raw, re.S)
    if m:
        for l in m.group(1).split('\n'):
            if ':' in l:
                k, v = l.split(':', 1)
                meta[k.strip()] = v.strip()
        raw = raw[m.end():]
    return meta, raw


def html_capitulo(meta, cuerpo, toc):
    n = meta.get('numero', '')
    titulo = meta.get('titulo', '')
    cid = f'cap-{n}'
    toc.append(('cap', cid, n, titulo))
    md = markdown.Markdown(extensions=['tables', 'md_in_html', 'attr_list', 'sane_lists'])
    contenido = md.convert(bloques(cuerpo))

    def h2(m):
        t = re.sub(r'<.*?>', '', m.group(2))
        hid = f'{cid}-{slug(t)}'
        toc.append(('sec', hid, '', html.unescape(t)))
        return f'<h2{m.group(1)} id="{hid}">{m.group(2)}</h2>'
    contenido = re.sub(r'<h2([^>]*)>(.*?)</h2>', h2, contenido)

    # Las tablas largas pueden partirse entre páginas (repiten cabecera);
    # las cortas se mantienen enteras.
    def tabla(m):
        corta = m.group(0).count('<tr') <= 10
        return m.group(0).replace('<table>', '<table class="corta">', 1) if corta else m.group(0)
    contenido = re.sub(r'<table>.*?</table>', tabla, contenido, flags=re.S)

    fondo = ''
    if meta.get('portadilla'):
        p = os.path.join(IMG, meta['portadilla'])
        if os.path.isfile(p):
            usadas.append(meta['portadilla'])
            fondo = f'<img class="apertura-img" src="{html.escape(p)}" alt="">'
        else:
            faltan.append(meta['portadilla'])
    entr = f'<p class="entradilla">{html.escape(meta.get("entradilla", ""))}</p>' if meta.get('entradilla') else ''
    if meta.get('continuacion'):
        toc.pop(next(i for i in range(len(toc) - 1, -1, -1) if toc[i][1] == cid and toc[i][0] == 'cap'))
        return f'<section class="capitulo"><div class="titulo-corrido">{html.escape(titulo)}</div>{contenido}</section>'
    return f'''
<section class="apertura" id="{cid}">
  {fondo}
  <div class="apertura-velo"></div>
  <div class="apertura-texto">
    <div class="apertura-num">Capítulo {html.escape(n)}</div>
    <h1>{html.escape(titulo)}</h1>
    {entr}
  </div>
  <div class="apertura-franja"></div>
</section>
<section class="capitulo" data-titulo="{html.escape(titulo)}">
<div class="titulo-corrido">{html.escape(titulo)}</div>
{contenido}
</section>'''


def palmas_svg():
    """Silueta original de palmeras y horizonte para el pie de la portada."""
    def palma(x, h, inc):
        top = (x + inc, 300 - h)
        tronco = f'<path d="M{x-4},300 Q{x+inc*0.4},{300-h*0.5} {top[0]-2},{top[1]} L{top[0]+3},{top[1]} Q{x+inc*0.4+6},{300-h*0.5} {x+5},300 Z"/>'
        hojas = ''
        for ang, l in ((-160, 70), (-130, 80), (-95, 60), (-60, 85), (-25, 72), (10, 60), (-200, 60)):
            import math
            a = math.radians(ang)
            ex, ey = top[0] + l * math.cos(a), top[1] + l * math.sin(a) + 25
            cx, cy = top[0] + l * 0.55 * math.cos(a), top[1] + l * 0.55 * math.sin(a) - 12
            hojas += f'<path d="M{top[0]},{top[1]} Q{cx:.0f},{cy:.0f} {ex:.0f},{ey:.0f} Q{cx:.0f},{cy+10:.0f} {top[0]},{top[1]+6} Z"/>'
        return tronco + hojas
    edif = ''
    import random
    r = random.Random(6)
    x = 150
    while x < 650:
        w = r.randint(18, 34); h = r.randint(40, 150)
        edif += f'<rect x="{x}" y="{300-h}" width="{w}" height="{h}"/>'
        x += w + r.randint(2, 8)
    return (f'<svg class="portada-palmas" viewBox="0 0 800 300" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">'
            f'<g fill="#2a1240" opacity=".75">{edif}</g><g fill="#120a24">{palma(70, 260, 30)}{palma(150, 200, -20)}'
            f'{palma(700, 280, -35)}{palma(760, 190, 15)}</g></svg>')


def portada():
    cfg = json.load(open(os.path.join(CONT, 'portada.json'), encoding='utf-8'))
    p = os.path.join(IMG, cfg['imagen'])
    img = ''
    if os.path.isfile(p):
        usadas.append(cfg['imagen'])
        img = f'<img class="portada-img" src="{html.escape(p)}" alt="">'
    t = html.escape(cfg['titulo'])
    capas = ''.join(f'<div class="capa {c}">{t}</div>' for c in ('sombra2', 'sombra', 'frente'))
    return f'''
<section class="portada">
  {img}
  <div class="portada-velo"></div>
  {palmas_svg()}
  <div class="portada-banda">
    <div class="portada-sup">{html.escape(cfg["antetitulo"])}</div>
    <div class="portada-titulo">{capas}</div>
    <div class="portada-sub">{html.escape(cfg["subtitulo"])}</div>
    <div class="portada-sub2">{html.escape(cfg["subtitulo2"])}</div>
  </div>
  <div class="portada-sello">{cfg["sello_html"]}</div>
  <div class="portada-aviso">{html.escape(cfg["aviso"])}</div>
  <div class="portada-pie">{cfg["pie_html"]}</div>
</section>'''


def indice(toc):
    filas = []
    for tipo, hid, n, t in toc:
        if tipo == 'cap':
            filas.append(f'<li class="toc-cap"><a href="#{hid}"><span class="toc-n">{html.escape(n)}</span>{html.escape(t)}</a></li>')
        else:
            filas.append(f'<li class="toc-sec"><a href="#{hid}">{html.escape(t)}</a></li>')
    return f'<section class="indice"><h1 class="indice-titulo">Índice</h1><ul class="toc">{"".join(filas)}</ul></section>'


def intro_html():
    ruta = os.path.join(CONT, 'intro.md')
    if not os.path.isfile(ruta):
        return ''
    _, cuerpo = leer_capitulo(ruta)
    md = markdown.Markdown(extensions=['tables', 'md_in_html', 'attr_list', 'sane_lists'])
    return f'<section class="intro">{md.convert(bloques(cuerpo))}</section>'


def fuentes_html():
    ruta = os.path.join(CONT, 'fuentes.md')
    if not os.path.isfile(ruta):
        return ''
    meta, cuerpo = leer_capitulo(ruta)
    md = markdown.Markdown(extensions=['tables', 'md_in_html', 'attr_list', 'sane_lists'])
    return f'<section class="fuentes" id="fuentes"><h1>Fuentes consultadas</h1>{md.convert(cuerpo)}</section>'


def main():
    solo_html = '--solo-html' in sys.argv
    sel = None
    if '--capitulos' in sys.argv:
        sel = sys.argv[sys.argv.index('--capitulos') + 1].split(',')
    caps, toc = [], []
    for ruta in sorted(glob.glob(os.path.join(CONT, '[0-9][0-9]-*.md'))):
        if sel and os.path.basename(ruta)[:2] not in sel:
            continue
        meta, cuerpo = leer_capitulo(ruta)
        caps.append(html_capitulo(meta, cuerpo, toc))
    if not sel or 'fuentes' in sel:
        toc.append(('cap', 'fuentes', '', 'Fuentes consultadas'))
    css = os.path.join(RAIZ, 'herramientas', 'estilo.css')
    doc = f'''<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<title>Guía ilustrada de GTA VI</title><link rel="stylesheet" href="{css}"></head><body>
{portada()}
{intro_html()}
{indice(toc)}
{''.join(caps)}
{fuentes_html()}
</body></html>'''
    os.makedirs(SAL, exist_ok=True)
    h = os.path.join(SAL, 'guia-gtavi.html')
    open(h, 'w', encoding='utf-8').write(doc)
    json.dump({'usadas': sorted(set(usadas)), 'faltan': sorted(set(faltan))},
              open(os.path.join(SAL, 'imagenes-usadas.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'HTML: {h} · imágenes usadas {len(set(usadas))} · faltan {len(set(faltan))}')
    if faltan:
        print('  Faltan:', ', '.join(sorted(set(faltan))[:20]))
    if solo_html:
        return
    from weasyprint import HTML
    pdf = os.path.join(SAL, 'guia-gtavi.pdf')
    d = HTML(h).render()
    d.write_pdf(pdf)
    print(f'PDF: {pdf} · {len(d.pages)} páginas')


if __name__ == '__main__':
    main()
