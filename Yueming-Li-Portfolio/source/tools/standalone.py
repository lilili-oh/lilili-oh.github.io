from pathlib import Path
from base64 import b64encode
import re
site=Path(__file__).resolve().parents[1]
out=site
def data(path):
    f=site/path
    mime={'.woff2':'font/woff2','.webp':'image/webp','.pdf':'application/pdf'}[f.suffix]
    return 'data:'+mime+';base64,'+b64encode(f.read_bytes()).decode()
html=(site/'index.html').read_text(encoding='utf-8')
css=(site/'style.css').read_text(encoding='utf-8')
css=re.sub(r'url\("(assets/[^"]+)"\)',lambda m:'url("'+data(m[1])+'")',css)
html=html.replace('<link rel="stylesheet" href="style.css">','<style>\n'+css+'\n</style>')
html=re.sub(r'(<img [^>]*?src=")(assets/[^"]+)(")',lambda m:m[1]+data(m[2])+m[3],html)
scripts=[]
for name in re.findall('<script src="([^"]+)" defer></script>',html):
    html=html.replace('  <script src="'+name+'" defer></script>\n','')
    s=(site/name).read_text(encoding='utf-8')
    assert '</script' not in s.lower()
    scripts.append(s)
# Blob URLs allow the PDF to open in an offline browser tab.
cv='assets/Yueming_Li_CV.pdf'
html=html.replace('href="'+cv+'"', 'href="#about"')
scripts.insert(0, """{
  const encoded = '"""+data(cv).split(',')[1]+"""';
  const contents = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  document.querySelector('.cv').href = URL.createObjectURL(new Blob([contents], {type:'application/pdf'}));
}
""")
licenses='\n'.join(f.read_text(encoding='utf-8') for f in sorted((site/'assets').rglob('*.txt')))
html=html.replace('</body>', '\n'.join('<script>\n'+s+'\n</script>' for s in scripts)+'\n<script type="text/plain" id="licenses">\n'+licenses+'</script>\n</body>')
assert not re.search(r'(?:url\("|(?:src|href)=")assets/',html)
single='Yueming-Li-3D.html'
(out/single).write_text(html,encoding='utf-8')
print(out/single)
