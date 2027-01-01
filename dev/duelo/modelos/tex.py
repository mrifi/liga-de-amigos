# Texturas de los boxeadores: la tela (camiseta verde, pantalón azul, guantes magenta) pasa a gris y una máscara (R camiseta, G pantalón, B guantes) dice qué se tiñe.
# El entrenador: R chándal, G pantalón, B gorra.
# Uso: python3 tex.py <carpeta con los glb de Meshy> <carpeta de salida>
import sys,json,struct,io,numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage as nd
IN,OUT=sys.argv[1:3]
for n in('cresta','bigote','mister'):
    b=open(f'{IN}/{n}.glb','rb').read();l=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+l]);v=j['bufferViews'][j['images'][0]['bufferView']];o=28+l+v.get('byteOffset',0)
    im=Image.open(io.BytesIO(b[o:o+v['byteLength']])).convert('RGB');a=np.asarray(im).astype(float)/255;print(n,im.size)
    r,g,bl=a[...,0],a[...,1],a[...,2];mx=a.max(2);mn=a.min(2);s=(mx-mn)/np.maximum(mx,.02)
    R=(g>r*1.35)&(g>bl*1.35)&(s>.45);G=(bl>r*1.5)&(bl>g*1.25)&(s>.45);B=(r>g*1.5)&(bl>g*1.5)&(bl>r*.62)&(s>.38)
    M=[]
    for k in(R,G,B):
        k=nd.binary_opening(k,iterations=1);k=nd.binary_closing(k,iterations=3);lab,c=nd.label(k);z=nd.sum(k,lab,range(1,c+1));k=np.isin(lab,1+np.where(z>120)[0]);M.append(nd.binary_dilation(k,iterations=2))
    M[1]&=~M[0];M[2]&=~(M[0]|M[1]);gris=a.copy()
    for k,m in enumerate(M):
        lum=mx[m];ref=np.percentile(lum,60);val=np.clip(mx/ref*.72,0,1);print('  zona',k,round(m.mean()*100,1),'% ref',round(ref,2));gris[m]=np.repeat(val[...,None],3,2)[m]
    # las telas se rellenan un poco hacia fuera para que no asome el verde en las costuras
    todo=M[0]|M[1]|M[2];borde=nd.binary_dilation(todo,iterations=3)&~todo&((s>.5)&((g>r*1.2)|(bl>r*1.3)));gris[borde]=mx[borde][...,None]*.7
    Image.fromarray((gris*255).astype('uint8')).resize((1536,1536),3).save(f'{OUT}/{n}_c.webp',quality=86,method=6)
    Image.fromarray((np.stack(M,2)*255).astype('uint8')).resize((1024,1024),Image.BOX).save(f'{OUT}/{n}_m.webp',quality=90,method=6)
