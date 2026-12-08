"""Descarga las imágenes listadas en los .json de fuentes/texto a imagenes/.

uso: python3 -I imagenes.py carpeta_texto carpeta_imagenes
Escribe un registro imagenes.tsv con: estado, archivo, url, ancho x alto.
"""
import sys, os, json, time, glob, io, urllib.request, ssl
from PIL import Image

txt_dir, img_dir = sys.argv[1], sys.argv[2]
solo = sys.argv[3] if len(sys.argv) > 3 else '*'
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE') or '/root/.ccr/ca-bundle.crt')
proxy = urllib.request.ProxyHandler()
opener = urllib.request.build_opener(proxy, urllib.request.HTTPSHandler(context=ctx))
opener.addheaders = [('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'),
                     ('Accept', 'image/avif,image/webp,image/jpeg,image/png,*/*')]
registro = open(os.path.join(img_dir, f'registro-{solo}.tsv'), 'a')
hechas = {}
for js in sorted(glob.glob(os.path.join(txt_dir, solo, '*.json'))):
    sitio = os.path.basename(os.path.dirname(js))
    slug = os.path.basename(js)[:-5]
    datos = json.load(open(js))
    os.makedirs(os.path.join(img_dir, sitio), exist_ok=True)
    cambiado = False
    for im in datos['imagenes']:
        if im.get('archivo') or im.get('error'):
            continue
        url = im['src']
        if url in hechas:
            im['archivo'] = hechas[url]; cambiado = True
            continue
        rel = os.path.join(sitio, f'{slug}-{im["n"]:02d}.jpg')
        destino = os.path.join(img_dir, rel)
        try:
            with opener.open(url, timeout=40) as r:
                data = r.read()
            img = Image.open(io.BytesIO(data))
            img = img.convert('RGB')
            if img.width > 1200:
                img = img.resize((1200, round(img.height * 1200 / img.width)), Image.LANCZOS)
            if img.width < 300 or img.height < 150:
                raise ValueError(f'demasiado pequeña {img.width}x{img.height}')
            img.save(destino, 'JPEG', quality=82, optimize=True)
            im['archivo'] = rel; im['tam'] = [img.width, img.height]
            hechas[url] = rel
            registro.write(f'OK\t{rel}\t{url}\t{img.width}x{img.height}\n')
        except Exception as e:
            im['error'] = str(e)[:200]
            registro.write(f'ERROR\t{rel}\t{url}\t{str(e)[:200]}\n')
        registro.flush()
        cambiado = True
        time.sleep(0.4)
    if cambiado:
        json.dump(datos, open(js, 'w'), ensure_ascii=False, indent=1)
print('FIN')
