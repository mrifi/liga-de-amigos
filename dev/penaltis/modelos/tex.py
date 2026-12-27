from lib import *
import cv2
from scipy.ndimage import distance_transform_edt,gaussian_filter,map_coordinates
OUT=1536;R=2048
CFG={'kicker':dict(hem=.500,sh=.350,sk=.292,bt=.078,nk=.848,arm=.196),'keeper':dict(hem=.462,sh=.330,sk=.300,bt=.086,nk=.850,arm=.384)}
for n,c in CFG.items():
    g=G(n+'.glb');p=g.d['meshes'][0]['primitives'][0];a=p['attributes']
    P=g.acc(a['POSITION']).astype(np.float64);UV=g.acc(a['TEXCOORD_0']).astype(np.float64);I=g.acc(p['indices']).reshape(-1,3)
    assert g.d['accessors'][a['TEXCOORD_0']]['componentType']==5126
    H=P[:,1].max();img=np.asarray(g.img(1).convert('RGB')).astype(np.float32)
    # mapa UV -> posición en la pose T
    pos=np.full((R,R,3),np.nan,np.float32);px=UV*R-.5
    for t in I:
        q=px[t];lo=np.maximum(np.floor(q.min(0)).astype(int),0);hi=np.minimum(np.ceil(q.max(0)).astype(int),R-1)
        if (hi<lo).any(): continue
        x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        A,B,C=q;d=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1])
        if abs(d)<1e-9: continue
        u=((B[1]-C[1])*(x-C[0])+(C[0]-B[0])*(y-C[1]))/d;v=((C[1]-A[1])*(x-C[0])+(A[0]-C[0])*(y-C[1]))/d;w=1-u-v
        m=(u>=-.02)&(v>=-.02)&(w>=-.02)
        if m.any(): pos[y[m],x[m]]=u[m][:,None]*P[t[0]]+v[m][:,None]*P[t[1]]+w[m][:,None]*P[t[2]]
    ok=~np.isnan(pos[...,0]);print(n,'cubierto',ok.mean().round(3))
    idx=distance_transform_edt(~ok,return_distances=False,return_indices=True);pos=pos[idx[0],idx[1]]
    X=np.abs(pos[...,0]);Y=pos[...,1]/H
    r,gg,b=img[...,0],img[...,1],img[...,2];mx=img.max(-1);mn=img.min(-1);sat=(mx-mn)/np.maximum(mx,1)
    hsv=cv2.cvtColor(img.astype(np.uint8),cv2.COLOR_RGB2HSV);h=hsv[...,0]*2.
    skin=((h<33)|(h>345))&(sat>.17)&(mx>60)
    if n=='keeper': skin&=~((h>30)&(sat>.6))
    dark=(mx<62)
    lum=img@np.array([.299,.587,.114],np.float32)
    shirt=(Y>c['hem'])&(Y<c['nk'])&(X<c['arm'])&~skin
    if n=='keeper':
        glove=(X>.36)&(sat<.16)&(mx>95); shirt&=~glove; shirt&=~((X>.375)&(mx<120)&(sat<.3)); shirt|=(Y>.78)&(Y<.862)&(sat<.25)&(mx>62)&(X<.12)&~skin
    shirt&=~((Y>.80)&dark)
    # la frontera camiseta/pantalón y la del bajo del pantalón se sacan del color original, no de una altura fija
    azul=(b>r+22)&(b>gg-4)&(((h>185)&(h<250)))
    shorts=((Y<=c['hem'])&(Y>c['sh'])&(X<.2)&~skin)|(azul&(Y>.303)&(Y<c['hem']+.055)&(X<.2))
    nc,lb,st_,_=cv2.connectedComponentsWithStats((shorts&ok).astype(np.uint8));chico=(st_[:,4]<2500)[lb]&(Y<c['sh']+.03);shorts&=~chico
    verde=(gg>r+18)&(gg>b+6);shorts&=~(verde&(Y>c['hem']-.045));shirt=(shirt|(verde&(Y>c['hem']-.045)&(Y<=c['hem'])&(X<.2)))&~shorts
    socks=(Y<=c['sk'])&(Y>c['bt'])&(X<.2)&~skin&(~dark|(Y>.128))
    if n=='kicker': trim=shirt&(b>gg+15)&(((Y>.79)&(X<.056))|(X>.150))
    else: trim=np.zeros_like(shirt)
    prim=shirt&~trim;sec=shorts|trim
    # bordes limpios: cada punto toma la clase que manda a su alrededor en 3D (los trozos de textura están troceados, en 2D no se ve)
    lab=np.zeros((R,R),np.int8);lab[prim]=1;lab[sec]=2;lab[socks]=3;k3=(1.82 if n=='kicker' else 1.91)/H;q=pos[ok]*k3;vx=.004;o=q.min(0)-.03;ij=((q-o)/vx).astype(int);sh=ij.max(0)+10;l0=lab[ok];vt=np.zeros((4,len(q)),np.float32)
    for k in range(4): v=np.zeros(sh,np.float32);np.add.at(v,tuple(ij.T),(l0==k).astype(np.float32));vt[k]=map_coordinates(gaussian_filter(v,1.5),((q-o)/vx-.5).T,order=1)
    vt[l0,np.arange(len(q))]*=1.12;l1=vt.argmax(0);print('puntos reasignados',round(float((l0!=l1).mean()),4));era=np.zeros((R,R),bool);era[ok]=(l0>0)&(l1==0);lab[ok]=l1;prim=(lab==1);sec=(lab==2);socks=(lab==3);trim=sec&(Y>c['hem']+.06);shorts=sec&~trim
    out=img.copy();L=np.zeros((R,R),np.float32)
    def shade(mask,main):
        if not mask.any(): return
        med=np.median(lum[mask&main]);l=np.where(mask&main,np.clip(lum/med,.80,1.15),1.)
        L[mask]=l[mask]
    green=(gg>r+20)&(gg>b-5);blue=(b>r+40)&(b>=gg)
    shade(prim,green);shade(sec,blue);shade(socks,blue if n=='kicker' else (sat<.15)&(mx>190))
    kit=prim|sec|socks
    # sin restos de logotipos: la sombra de la tela solo a gran escala
    princ=(prim&green)|((sec|socks)&(blue if n=='kicker' else ((blue)|((sat<.2)&(mx>150)))));logo=kit&ok&~princ;nl,ll,sl,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(logo.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5))));gr=(sl[:,4]>25);gr[0]=False
    cerca=cv2.GaussianBlur(cv2.dilate((gr[ll]).astype(np.uint8),np.ones((25,25))).astype(np.float32),(0,0),8);cerca=np.clip(cerca*1.6,0,1);Lfino=cv2.GaussianBlur(np.where(princ,np.clip(L,.86,1.10),1.).astype(np.float32),(0,0),1.5);print('zona de logotipos',round(float((cerca[kit&ok]>.5).mean()),3))
    km=(kit&ok).astype(np.float32);Lc=np.clip(L,.9,1.08)*km
    L=cv2.GaussianBlur(Lc,(0,0),14)/np.maximum(cv2.GaussianBlur(km,(0,0),14),1e-3);L=np.where(kit,np.clip(L,.88,1.08)*cerca+Lfino*(1-cerca),0)
    for k in range(3): out[...,k][kit]=np.clip(L[kit]*200,0,255)
    # orilla de piel/pelo sin halo verde o azul
    left=ok&~kit&((green)|(blue)|era)
    print('restos de tela sin clasificar',round(float(left.sum()/ok.sum()),4))
    if left.any():
        good=ok&~kit&~left;ii=distance_transform_edt(~good,return_distances=False,return_indices=True);out[left]=out[ii[0][left],ii[1][left]]
    pier=ok&(Y>c['sk'])&(Y<=c['sh'])&~shorts&(X<.2);malo=pier&(~skin|(chico&~shorts))&~kit
    if malo.any():
        malo=cv2.dilate(malo.astype(np.uint8),np.ones((9,9)))>0;malo&=pier;g2=pier&skin&~malo;ii=distance_transform_edt(~g2,return_distances=False,return_indices=True);out[malo]=out[ii[0][malo],ii[1][malo]];print('piel arreglada',malo.sum())
    bl=~kit&((b>r+14)|(gg>r+18))&(Y<.12);out[bl]=(lum[bl]*.45)[:,None]
    M=np.stack([prim,sec,socks],-1).astype(np.uint8)*255;np.save(n+'_tela.npy',(prim|sec).astype(np.uint8))
    Image.fromarray(out.astype(np.uint8)).resize((OUT,OUT),Image.LANCZOS).save(n+'_c.webp',quality=84,method=6)
    Image.fromarray(M).resize((1024,1024),Image.BOX).save(n+'_m.webp',quality=80,method=6)
    nm=np.asarray(g.img(0).convert('RGB').resize((R,R),Image.LANCZOS)).astype(np.float32);nb=np.stack([cv2.GaussianBlur(nm[...,q]*km,(0,0),9)/np.maximum(cv2.GaussianBlur(km,(0,0),9),1e-3) for q in range(3)],-1);mz=(nb*cerca[...,None]+nm*(1-cerca[...,None]));nm[kit]=mz[kit]
    Image.fromarray(np.clip(nm,0,255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS).save(n+'_n.webp',quality=86,method=6)
