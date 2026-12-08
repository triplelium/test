import sys, re, json, html
from html.parser import HTMLParser
SKIP={'script','style','noscript','svg','nav','footer','header','aside','form','iframe','button'}
BLOCK={'p','li','h1','h2','h3','h4','h5','td','th','figcaption','blockquote','dt','dd'}
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.skip=0; s.out=[]; s.cur=[]; s.tag=None; s.imgs=[]; s.links=[]; s.stack=[]
    def handle_starttag(s,t,a):
        a=dict(a)
        if t in SKIP: s.skip+=1
        if s.skip: return
        if t in BLOCK: s.flush(); s.tag=t
        if t=='img':
            src=a.get('data-src') or a.get('data-lazy-src') or a.get('src') or ''
            ss=a.get('data-srcset') or a.get('srcset') or ''
            if ss: src=ss.split(',')[-1].strip().split(' ')[0] or src
            s.imgs.append({'src':src,'alt':a.get('alt',''),'w':a.get('width'),'h':a.get('height'),'pos':len(s.out)})
            s.out.append(f'[IMG {len(s.imgs)-1}] {a.get("alt","")}')
        if t=='a' and a.get('href'): s.links.append(a['href']); 
    def handle_endtag(s,t):
        if t in SKIP and s.skip: s.skip-=1; return
        if s.skip: return
        if t in BLOCK: s.flush()
    def handle_data(s,d):
        if not s.skip: s.cur.append(d)
    def flush(s):
        txt=re.sub(r'\s+',' ',''.join(s.cur)).strip()
        if txt:
            pre={'h1':'# ','h2':'## ','h3':'### ','h4':'#### ','li':'- '}.get(s.tag,'')
            s.out.append(pre+txt)
        s.cur=[]; s.tag=None
src,dst=sys.argv[1],sys.argv[2]
p=P(); p.feed(open(src,encoding=(sys.argv[3] if len(sys.argv)>3 else 'utf-8'),errors='replace').read()); p.flush()
open(dst+'.txt','w').write('\n'.join(p.out))
json.dump({'imgs':p.imgs,'links':p.links},open(dst+'.json','w'),ensure_ascii=False,indent=1)
print(dst, len(p.out),'bloques', len(p.imgs),'imgs', sum(len(x) for x in p.out),'chars')
