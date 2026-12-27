import json,struct,numpy as np,io
from PIL import Image
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,f):
        b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.d=json.loads(b[20:20+n]);s.b=b[20+n+8:]
    def acc(s,i):
        a=s.d['accessors'][i];v=s.d['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);t=CT[a['componentType']];n=NC[a['type']];sz=np.dtype(t).itemsize*n;st=v.get('byteStride') or sz
        r=np.frombuffer(s.b,np.uint8,count=st*(a['count']-1)+sz,offset=o)
        if st==sz: return np.frombuffer(r.tobytes(),t).reshape(a['count'],n)
        idx=np.arange(a['count'])[:,None]*st+np.arange(sz);return np.frombuffer(r[idx].tobytes(),t).reshape(a['count'],n)
    def img(s,i):
        im=s.d['images'][i];v=s.d['bufferViews'][im['bufferView']];o=v.get('byteOffset',0);return Image.open(io.BytesIO(s.b[o:o+v['byteLength']]))
