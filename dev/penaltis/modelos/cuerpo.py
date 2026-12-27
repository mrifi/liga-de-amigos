# Rehace el cuerpo de los jugadores: corrige grosores en la pose T, añade huesos de ayuda (medio giro en las articulaciones y reparto de la torsión)
# y calcula los pesos para que, en nuestras propias animaciones, la piel se comporte como una superficie suavizada que conserva el volumen (delta mush).
from lib import *
import numpy as np, sys, json
from scipy.sparse import csr_matrix, diags
from scipy.optimize import nnls
from scipy.spatial import cKDTree
CL={'kicker':{'run':'run','kick':'a_kick','cheer':'a_cheer','idle':'a_idle','sad':'a_sad'},'keeper':{'ready':'g_ready','high':'g_high','low':'g_low','pump':'g_pump'}}
qm=lambda a,b:np.stack([a[...,3]*b[...,0]+a[...,0]*b[...,3]+a[...,1]*b[...,2]-a[...,2]*b[...,1],a[...,3]*b[...,1]-a[...,0]*b[...,2]+a[...,1]*b[...,3]+a[...,2]*b[...,0],a[...,3]*b[...,2]+a[...,0]*b[...,1]-a[...,1]*b[...,0]+a[...,2]*b[...,3],a[...,3]*b[...,3]-a[...,0]*b[...,0]-a[...,1]*b[...,1]-a[...,2]*b[...,2]],-1)
qc=lambda q:q*np.array([-1,-1,-1,1.]);I4=np.array([0,0,0,1.])
def qn(q): return q/np.linalg.norm(q)
def slerp(a,b,t):
    d=a@b
    if d<0:b=-b;d=-d
    if d>.9995:return qn(a+(b-a)*t)
    o=np.arccos(d);return (np.sin((1-t)*o)*a+np.sin(t*o)*b)/np.sin(o)
def m3(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def M(t,q,s=(1,1,1)): r=np.eye(4);r[:3,:3]=m3(q)*np.array(s);r[:3,3]=t;return r
def twist(d,a): v=np.append(a*(d[:3]@a),d[3]);n=np.linalg.norm(v);return I4 if n<1e-6 else (v/n if v[3]>=0 else -v/n)
sm=lambda e0,e1,x:(lambda t:t*t*(3-2*t))(np.clip((x-e0)/(e1-e0),0,1))
PFX='mixamorig:'
# hueso de ayuda: (nombre, tipo, articulación c, padre p, eje hacia)
HELP=[]
for s in ('Left','Right'): HELP+=[(s+'ArmHalf','half',s+'Arm'),(s+'ArmRoll0','swing',s+'Arm',s+'ForeArm'),(s+'ElbowHalf','half',s+'ForeArm'),(s+'ForeTw1','tw',s+'Hand',.5),(s+'ForeTw2','tw',s+'Hand',1.),(s+'HipHalf','half',s+'UpLeg'),(s+'HipRoll0','swing',s+'UpLeg',s+'Leg'),(s+'KneeHalf','half',s+'Leg')]
class Rig:
    def __init__(s,g):
        s.g=g;d=g.d;s.nodes=d['nodes'];s.name=[n.get('name','').replace(PFX,'') for n in s.nodes];s.ix={n:i for i,n in enumerate(s.name)};s.par={}
        for i,n in enumerate(s.nodes):
            for c in n.get('children',[]): s.par[c]=i
        s.rt={i:np.array(n.get('translation',[0,0,0]),float) for i,n in enumerate(s.nodes)};s.rq={i:np.array(n.get('rotation',[0,0,0,1]),float) for i,n in enumerate(s.nodes)};s.rs={i:np.array(n.get('scale',[1,1,1]),float) for i,n in enumerate(s.nodes)}
        sk=d['skins'][0];s.J=[s.name[j] for j in sk['joints']];s.ibm=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float);s.ib={n:s.ibm[k] for k,n in enumerate(s.J)}
    def fk(s,Q=None,T=None):
        Q=Q or {};T=T or {};W={}
        def w(i):
            if i in W:return W[i]
            m=M(T.get(i,s.rt[i]),Q.get(i,s.rq[i]),s.rs[i]);W[i]=w(s.par[i])@m if i in s.par else m;return W[i]
        for i in range(len(s.nodes)):w(i)
        return W
    def helpers(s,W,Q):
        H={}
        for h in HELP:
            n,k,c=h[:3];i=s.ix[c];p=s.par[i];q=Q.get(i,s.rq[i]);r=s.rq[i]
            if k=='half': H[n]=W[p]@M(s.rt[i],slerp(r,q,.5))
            else:
                d=qm(q,qc(r));d=d if d[3]>=0 else -d
                if k=='swing':
                    a=m3(r)@s.rt[s.ix[h[3]]];a/=np.linalg.norm(a);sw=qm(d,qc(twist(d,a)));H[n]=W[p]@M(s.rt[i],qm(sw,r))
                else: a=s.rt[i]/np.linalg.norm(s.rt[i]);H[n]=W[p]@M([0,0,0],slerp(I4,twist(d,a),h[3]))
        return H
def clip(rig,f):
    g=G(f+'.glb');a=g.d['animations'][0];nm=[n.get('name','').replace(PFX,'') for n in g.d['nodes']];tr=[]
    for c in a['channels']:
        p=c['target']['path'];n=nm[c['target']['node']]
        if n in rig.ix and (p=='rotation' or (p=='translation' and n=='Hips')): sp=a['samplers'][c['sampler']];tr.append((rig.ix[n],p,g.acc(sp['input'])[:,0].astype(float),g.acc(sp['output']).astype(float)))
    dur=max(t[2][-1] for t in tr)
    def at(t):
        Q,T={},{}
        for i,p,ti,v in tr:
            k=np.clip(np.searchsorted(ti,t)-1,0,len(ti)-2);u=np.clip((t-ti[k])/(ti[k+1]-ti[k]),0,1)
            if p=='rotation':Q[i]=slerp(v[k],v[k+1],u)
            else:T[i]=v[k]*(1-u)+v[k+1]*u
        return Q,T
    return dur,at
# Clavícula con recorrido humano: la altura depende de cuánto sube el brazo (de -14° a +28°) y el adelanto se frena en 22°. Las animaciones de origen la llevaban a 60-76° (hombros pegados al cuello) o a -35° (sin hombros). Las mismas cuentas que en jugador.js (paso).
def clav_ang(u,el,f): # u: seno de la elevación del brazo; el, f: elevación y adelanto que trae la animación (grados)
    c=(10*u+18*u*u if u>0 else 14*u);return c+np.clip(.3*(el-c),-3,6),22*np.tanh(f/22)
def clavicula(rig,Q):
    Q=dict(Q);U=rig.rt[rig.ix['Neck']]/np.linalg.norm(rig.rt[rig.ix['Neck']])
    for s in ('Left','Right'):
        c,a,f=rig.ix[s+'Shoulder'],rig.ix[s+'Arm'],rig.ix[s+'ForeArm'];qc0,qa=Q.get(c,rig.rq[c]),Q.get(a,rig.rq[a]);l=rig.rt[a]/np.linalg.norm(rig.rt[a]);La=m3(rig.rq[c])@l;La-=U*(La@U);La/=np.linalg.norm(La);Fw=np.cross(U,La)
        d=m3(qc0)@l;e=m3(qc0)@(m3(qa)@rig.rt[f]);u=np.clip(e@U/np.linalg.norm(e),-1,1);el,az=np.radians(clav_ang(u,np.degrees(np.arcsin(np.clip(d@U,-1,1))),np.degrees(np.arcsin(np.clip(d@Fw,-1,1)))))
        d2=U*np.sin(el)+Fw*np.sin(az);d2+=La*np.sqrt(max(0,1-d2@d2));R=qn(np.append(np.cross(d,d2),1+d@d2));n=qm(R,qc0);Q[a]=qm(qm(qc(n),qc0),qa);Q[c]=n
    return Q
def normals(X,F):
    n=np.zeros_like(X);a,b,c=X[F[:,0]],X[F[:,1]],X[F[:,2]];fn=np.cross(b-a,c-a)
    for k in range(3): np.add.at(n,F[:,k],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def frames(X,F,nb): # marco local por vértice (normal + dirección a un vecino fijo)
    n=normals(X,F);t=X[nb]-X;t-=n*(t*n).sum(1,keepdims=True);t/=np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1e-9);return np.stack([t,np.cross(n,t),n],-1)
def banda(m,y,q,h=.014):
    while True:
        b=m&(np.abs(y-q)<h)
        if b.sum()>=14 or h>.09: return b
        h*=1.5
def moldea(n,X,rig): # correcciones de forma en la pose T; X en metros ya a tamaño real
    X=X.copy();P=lambda b:np.linalg.inv(rig.ib[b])[:3,3]*rig.k
    for sd,sg in (('Left',1),('Right',-1)):
        A,E,H=P(sd+'Arm'),P(sd+'ForeArm'),P(sd+'Hand');x=X[:,0]*sg
        # antebrazo y brazo: sección redondeada
        def limb(a,b,sy,sz,m):
            t=np.clip((x-a[0]*sg)/((b[0]-a[0])*sg),-.3,1.3);c=a+(b-a)*np.clip(t,0,1)[:,None];y=np.interp(t,*sy);z=np.interp(t,*sz);X[m,1]=c[m,1]+(X[m,1]-c[m,1])*y[m];X[m,2]=c[m,2]+(X[m,2]-c[m,2])*z[m]
        ex,hx,ax=E[0]*sg,H[0]*sg,A[0]*sg
        if n=='kicker':
            limb(E,H,([0,.25,.6,1,1.15],[1.08,.98,1.0,1.04,1]),([0,.2,.45,.75,1,1.15],[1.05,1.30,1.32,1.18,1.06,1]),(x>ex)&(x<hx+.04)&(X[:,1]>1.2))
            limb(A,E,([0,.35,.7,1],[1,1,1.12,1.08]),([0,.35,.7,1],[1,1.03,1.10,1.05]),(x>ax+.03)&(x<=ex)&(X[:,1]>1.25))
        else: limb(E,H,([0,.3,1],[1.04,1.05,1]),([0,.3,1],[1.03,1.06,1]),(x>ex)&(x<hx)&(X[:,1]>1.2))
        # dedos: curvatura relajada (en la pose T iban rectos como una pala)
        kn=hx+(.085 if n=='kicker' else .095);m=(x>kn)&(X[:,1]>1.2);tot,Lf=(.95,.10) if n=='kicker' else (.55,.115)
        if m.any():
            u=x[m]-kn;yc=np.median(X[m,1]);h=X[m,1]-yc;R=Lf/tot;an=np.minimum(u,Lf*1.1)/R;ext=np.maximum(0,u-Lf*1.1);px=R*np.sin(an)+h*np.sin(an)+ext*np.cos(an);py=-R*(1-np.cos(an))+h*np.cos(an)-ext*np.sin(an);X[m,0]=sg*(kn+px);X[m,1]=yc+py
        # piernas
        K,Fo=P(sd+'Leg'),P(sd+'Foot');y=X[:,1];m=(x>0)&(y<.62)&(y>.12);t=np.clip((K[1]-y)/(K[1]-Fo[1]),0,1);cx=K[0]+(Fo[0]-K[0])*t;band=np.abs(X[:,0]-cx)<.14;m&=band
        cz=np.interp(y,[.12,.6],[np.median(X[m&(y<.2),2]) if (m&(y<.2)).any() else Fo[2],np.median(X[m&(y>.5),2])])
        # centro real de cada altura
        ys=np.linspace(.12,.62,26);cX=[];cZ=[]
        for q in ys:
            b=banda(m,y,q);cX.append((X[b,0].min()+X[b,0].max())/2);cZ.append((X[b,2].min()+X[b,2].max())/2)
        cX=np.interp(y,ys,cX);cZ=np.interp(y,ys,cZ)
        if n=='kicker': wx=np.interp(y,[.12,.2,.3,.4,.5,.62],[1,1.16,1.05,1.03,1.05,1]);wz=np.interp(y,[.12,.2,.3,.36,.42,.5,.62],[1,1.05,1.30,1.28,1.20,1.02,1])
        else: wx=np.interp(y,[.12,.2,.3,.4,.5,.62],[1,1.05,1.13,1.15,1.10,1]);wz=np.interp(y,[.12,.2,.3,.36,.42,.5,.62],[1,1.02,1.28,1.14,1.02,1.03,1])
        X[m,0]=cX[m]+(X[m,0]-cX[m])*wx[m];X[m,2]=cZ[m]+(X[m,2]-cZ[m])*wz[m]
    # tronco: cintura con fondo y un poco más estrecha que el pecho
    y=X[:,1];m=(np.abs(X[:,0])<.26)&(y>.86)&(y<1.42)&~((np.abs(X[:,0])>.19)&(y>1.27));ys=np.linspace(.86,1.42,29);dep=[];cz=[]
    for q in ys: b=banda(m,y,q);dep.append(np.ptp(X[b,2]));cz.append((X[b,2].min()+X[b,2].max())/2)
    dep=np.array(dep);cz=np.convolve(np.pad(cz,3,'edge'),np.ones(7)/7,'valid');obj=np.interp(ys,[.86,.95,1.05,1.12,1.25,1.42],[.235,.235,.218,.212,.236,.232]);f=np.clip(obj/dep,.92,1.30);f=np.convolve(np.pad(f,2,'edge'),np.ones(5)/5,'valid');fx=np.interp(ys,[.86,.96,1.06,1.14,1.24,1.36,1.42],[1,1,.955,.945,.985,1.02,1])
    fz=np.interp(y,ys,f);cc=np.interp(y,ys,cz);X[m,2]=cc[m]+(X[m,2]-cc[m])*fz[m];X[m,0]*=np.interp(y,ys,fx)[m];return X
# Músculo por debajo de la ropa (medidas en metros sobre la pose T): caja torácica, deltoides, trapecio, dorsal y pectoral. En cada postura empuja la piel hacia fuera donde la malla se hundía.
def musculos(n,rig):
    P=lambda b:np.linalg.inv(rig.ib[b])[:3,3]*rig.k;V=[];g=n=='keeper'
    for s,sg in (('Left',1),('Right',-1)):
        A=P(s+'Arm');v=lambda x,y,z:np.array([sg*x,A[1]+y,A[2]+z]);h=abs(A[0])
        V.append(('e',s+'ArmRoll0',v(h+.040,-.014,0),np.array([.105,.0585,.066] if g else [.095,.056,.062])));V.append(('c',s+'ArmHalf',v(h-.015,.008,-.002),.046 if g else .043,s+'ArmRoll0',v(h+.13,-.030,-.004),.050 if g else .046))
        V.append(('c','Spine2',v(.05,.030,-.01),.046 if g else .042,s+'Shoulder',v(h-.03,.012,0),.050 if g else .046))
        V.append(('c','Spine2',v(.120,-.20,-.012),.048,s+'ArmRoll0',v(h+.075,-.030,-.008),.040))
        V.append(('c','Spine2',v(.055,-.095,.062),.045,s+'ArmHalf',v(h+.03,-.020,.018),.042))
    c=P('Spine2');V.append(('e','Spine2',np.array([0,P('LeftArm')[1]-.175,c[2]+.012]),np.array([.172,.215,.112] if g else [.165,.21,.108])));return V
def campo(X,V,B,col,k): # distancia (negativa dentro) a la unión suave de los músculos en una postura; X en metros
    D=[]
    for m in V:
        if m[0]=='e': b=B[col[m[1]]];q=(X/k-b[:,3])@np.linalg.inv(b[:,:3]).T*k-m[2];a=np.linalg.norm(q/m[3],axis=1);D.append(a*(a-1)/np.maximum(np.linalg.norm(q/m[3]**2,axis=1),1e-6))
        else:
            w=lambda b,p:(B[col[b]][:,:3]@(p/k)+B[col[b]][:,3])*k;a,b=w(m[1],m[2]),w(m[4],m[5]);ba=b-a;t=np.clip((X-a)@ba/(ba@ba),0,1);D.append(np.linalg.norm(X-a-t[:,None]*ba,axis=1)-(m[3]+(m[6]-m[3])*t))
    D=np.array(D);h=.026;mn=D.min(0);return mn-h*np.log(np.exp(-(D-mn)/h).sum(0))*.6
def rellena(Y,F,L,V,B,col,k,mk):
    X=Y*k;ii=np.nonzero(mk>0)[0];tot=np.zeros_like(X)
    for it in range(3):
        Z=X+tot;nr=normals(Z,F)[ii];z=Z[ii];d=campo(z,V,B,col,k);e=.002;gr=np.stack([campo(z+e*np.eye(3)[a],V,B,col,k)-d for a in range(3)],1);gr/=np.maximum(np.linalg.norm(gr,axis=1,keepdims=True),1e-9)
        u=np.zeros_like(X);u[ii]=gr*(np.clip(.004-d,0,.05)*sm(.05,.55,(gr*nr).sum(1))*mk[ii])[:,None]
        for _ in range(5): u=.5*u+.5*(L@u)
        tot+=u
    return (X+tot)/k
def haz(n):
    g=G(n+'.glb');rig=Rig(g);p=g.d['meshes'][0]['primitives'][0];a=p['attributes'];P0=g.acc(a['POSITION']).astype(float);rig.k=(1.82 if n=='kicker' else 1.91)/P0[:,1].max();F0=g.acc(p['indices']).reshape(-1,3).astype(int);J0=g.acc(a['JOINTS_0']).astype(int);W0=g.acc(a['WEIGHTS_0']).astype(float);W0/=W0.sum(1,keepdims=True)
    # soldar vértices repetidos por las costuras de la textura
    _,first,inv=np.unique(np.round(P0*2e4).astype(int),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();X=P0[first];N=len(X);F=inv[F0];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];print(n,len(P0),'->',N,'vértices')
    ed={};
    for f in F:
        for a_,b_ in ((f[0],f[1]),(f[1],f[2]),(f[2],f[0])): ed[(a_,b_)]=1
    lib_={b_:a_ for (a_,b_) in ed if (b_,a_) not in ed};nuevos=[];vis=set()
    for s0 in list(lib_):
        if s0 in vis: continue
        lp=[s0];vis.add(s0);q=lib_.get(s0)
        while q is not None and q not in vis and len(lp)<40: lp.append(q);vis.add(q);q=lib_.get(q)
        if q==s0 and 3<=len(lp)<=24: nuevos+=[(lp[0],lp[i],lp[i+1]) for i in range(1,len(lp)-1)]
    nuevos=np.array(nuevos,int).reshape(-1,3);print('  agujeros tapados con',len(nuevos),'triángulos')
    F=np.r_[F,nuevos];names=rig.J+[h[0] for h in HELP];nb0=len(rig.J);col={m:i for i,m in enumerate(names)};W=np.zeros((N,len(names)));
    for k in range(4): np.add.at(W,(np.arange(N),J0[first,k]),W0[first,k])
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);A=csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(N,N));A.data[:]=1;L=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    nb=np.array([A.indices[A.indptr[i]] if A.indptr[i+1]>A.indptr[i] else i for i in range(N)])
    Xr=moldea(n,X*rig.k,rig)/rig.k
    # los huesos sin peso útil (puntas) fuera; torsión repartida a lo largo del hueso
    Ws=W.copy()
    for _ in range(14): Ws=.5*Ws+.5*(L@Ws)
    keep=(W[:,col['Head']]>.6)|((W[:,col['LeftHand']]+W[:,col['RightHand']])>.9)|((W[:,col['LeftFoot']]+W[:,col['RightFoot']]+W[:,col['LeftToeBase']]+W[:,col['RightToeBase']])>.9);Ws[keep]=W[keep]
    pos={m:np.linalg.inv(rig.ib[m])[:3,3] for m in rig.J}
    Xm=X*rig.k;pr=(Xm[:,1]>.45)&(Xm[:,1]<.99)&(np.abs(Xm[:,0])<.3);mg=(np.abs(Xm[:,0])>.25)&(np.abs(Xm[:,0])<.52)&(Xm[:,1]>1.2);BL=[]
    for m,rd,sg in ((pr,.075,.034),(mg,.05,.022)):
        ii=np.nonzero(m)[0];T=cKDTree(Xm[ii]);nn=T.query_ball_point(Xm[ii],rd);ro,co,va=[],[],[]
        for k,q in enumerate(nn):
            q=np.array(q);j=ii[q];d2=((Xm[j]-Xm[ii[k]])**2).sum(1);g_=np.exp(-d2/(2*sg*sg))
            if sg>.03: g_*=np.exp(-np.maximum(0,-(Xm[j,0]*np.sign(Xm[ii[k],0])))/.012) # sin mezclar una pierna con la otra
            ro+=[k]*len(j);co+=j.tolist();va+=(g_/g_.sum()).tolist()
        BL.append((ii,csr_matrix((va,(ro,co)),shape=(len(ii),N))))
    def capas(w):
        for ii,B in BL: w[ii]=B@w
        return w
    Ws=capas(Ws)
    def along(b,c): v=pos[c]-pos[b];return ((X-pos[b])@v)/(v@v)
    for s in ('Left','Right'):
        t=along(s+'ForeArm',s+'Hand');w=Ws[:,col[s+'ForeArm']].copy();t2=np.clip(t,0,1)*2;Ws[:,col[s+'ForeArm']]=w*np.clip(1-t2,0,1);Ws[:,col[s+'ForeTw1']]+=w*np.where(t2<1,t2,2-t2);Ws[:,col[s+'ForeTw2']]+=w*np.clip(t2-1,0,1)
        for b,c,h in ((s+'Arm',s+'ForeArm',s+'ArmRoll0'),(s+'UpLeg',s+'Leg',s+'HipRoll0')): t=np.clip(along(b,c)/.75,0,1);w=Ws[:,col[b]].copy();Ws[:,col[b]]=w*t;Ws[:,col[h]]+=w*(1-t)
    R0=rig.fk();ib=[rig.ib[m] for m in rig.J];H0=rig.helpers(R0,{});arm=None
    # la matriz de reposo de los ayudantes se expresa en el mismo espacio que las inversas del modelo
    chk=np.abs(R0[rig.ix['LeftHand']]@rig.ib['LeftHand']-R0[rig.ix['Hips']]@rig.ib['Hips']).max();print('  reposo coherente',round(chk,5));base=R0[rig.ix['Hips']]@rig.ib['Hips'];hib=[np.linalg.inv(H0[h[0]])@base for h in HELP];IB=np.array(ib+hib)
    def smooth(X,it=16):
        for _ in range(it): X=.45*X+.55*(L@X)
        return X
    S0=smooth(Xr);D0=np.einsum('nij,ni->nj',frames(S0,F,nb),Xr-S0);Xh=np.c_[Xr,np.ones(N)]
    HB=np.zeros(N)
    for s in ('Left','Right'): d=np.linalg.norm((X-pos[s+'Arm']-np.array([0,.02,0])/rig.k)*rig.k,axis=1);HB=np.maximum(HB,.85*(1-sm(.075,.17,d)))
    HC=np.zeros(N)
    for s in ('Left','Right'): d=np.linalg.norm((X-pos[s+'Arm'])*rig.k-np.array([0,.03,0]),axis=1);HC=np.maximum(HC,.8*(1-sm(.09,.19,d)))
    def baja(WM): e=[(WM[rig.ix[s+'ForeArm']][1,3]-WM[rig.ix[s+'Arm']][1,3]) for s in ('Left','Right')];ln=np.linalg.norm(pos['LeftForeArm']-pos['LeftArm']);v=[np.clip(-q/ln*1.3,0,1) for q in e];return np.where(X[:,0]>0,v[0],v[1])[:,None]
    Ms=[];Y=[];PH=[];MU=musculos(n,rig);ay=pos['LeftArm'][1]*rig.k;mk=sm(ay-.50,ay-.36,Xm[:,1])*(1-sm(.40,.50,np.abs(Xm[:,0])))*(1-(1-sm(.085,.13,np.abs(Xm[:,0])))*sm(ay+.0,ay+.045,Xm[:,1]));mk[keep]=0;Ut=rig.rt[rig.ix['Neck']];Ut=Ut/np.linalg.norm(Ut);La_=m3(rig.rq[rig.ix['LeftShoulder']])@rig.rt[rig.ix['LeftArm']];La_-=Ut*(La_@Ut);Fz=np.cross(La_/np.linalg.norm(La_),Ut)
    for cn,f in CL[n].items():
        dur,at=clip(rig,f);paso={'idle':.9,'sad':.28,'ready':.4}.get(cn,.075 if cn in('run','kick') else .13)
        for t in np.arange(0,min(dur,5),paso):
            Q,T=at(t);Q=clavicula(rig,Q);WM=rig.fk(Q,T);HM=rig.helpers(WM,Q);B=np.array([WM[rig.ix[m]] for m in rig.J]+[HM[h[0]] for h in HELP])@IB;Ms.append(B[:,:3]);xl=np.einsum('nb,bij,nj->ni',Ws,B[:,:3],Xh,optimize=True);S=smooth(xl);y_=S+np.einsum('nij,nj->ni',frames(S,F,nb),D0);z_=smooth(y_,22);yf=rellena(y_+(z_-y_)*HB[:,None]*baja(WM),F,L,MU,B[:,:3],col,rig.k,mk);Y.append(yf+(smooth(yf,10)-yf)*HC[:,None]);f_=[]
            for s in ('Left','Right'): e_=m3(Q.get(rig.ix[s+'Shoulder'],rig.rq[rig.ix[s+'Shoulder']]))@(m3(Q.get(rig.ix[s+'Arm'],rig.rq[rig.ix[s+'Arm']]))@rig.rt[rig.ix[s+'ForeArm']]);u_=e_@Ut/np.linalg.norm(e_);f_+=[max(0,u_),max(0,-u_),e_@Fz/np.linalg.norm(e_)]
            PH.append(f_)
    Ms=np.array(Ms);Y=np.array(Y);print('  poses',len(Ms))
    # ajuste: por vértice, los 4 huesos que mejor reproducen la superficie suavizada
    comp={}
    for s in ('Left','Right'): comp[s+'Arm']=comp[s+'ArmRoll0']=[s+'Shoulder',s+'Arm',s+'ArmRoll0',s+'ArmHalf','Spine2',s+'ElbowHalf',s+'ForeArm'];comp[s+'Shoulder']=['Spine2','Spine1',s+'ArmHalf',s+'Arm',s+'ArmRoll0','Neck'];comp[s+'ForeArm']=comp[s+'ForeTw1']=[s+'Arm',s+'ElbowHalf',s+'ForeArm',s+'ForeTw1',s+'ForeTw2'];comp[s+'ForeTw2']=[s+'ForeTw1',s+'Hand',s+'ForeArm'];comp[s+'UpLeg']=comp[s+'HipRoll0']=['Hips',s+'HipHalf',s+'HipRoll0',s+'UpLeg',s+'KneeHalf','Spine'];comp[s+'Leg']=[s+'UpLeg',s+'KneeHalf',s+'Leg',s+'Foot']
    comp['Hips']=['Spine','LeftHipHalf','RightHipHalf'];comp['Spine']=['Hips','Spine1'];comp['Spine1']=['Spine','Spine2'];comp['Spine2']=['Spine1','LeftShoulder','RightShoulder','LeftArmHalf','RightArmHalf','Neck']
    out=np.zeros_like(Ws);np_=len(Ms);cen=(Y-0).mean((0,1));PX=np.einsum('pbij,nj->nbpi',Ms,Xh,optimize=True) if N*len(names)*np_<1.2e8 else None;wS=30.;err0=err1=0
    for v in range(N):
        if keep[v]: out[v]=Ws[v];continue
        c=set(np.nonzero(Ws[v]>.02)[0]);
        for b in list(c): c|={col[q] for q in comp.get(names[b],[])}
        c=sorted(c);x=np.einsum('pbij,j->pib',Ms[:,c],Xh[v]).reshape(-1,len(c));y=Y[:,v].reshape(-1);o=x.mean();A_=np.vstack([x,wS*np.ones(len(c)),.055*np.sqrt(np_)*np.eye(len(c))*.02]);y_=np.concatenate([y,[wS],Ws[v,c]*.055*np.sqrt(np_)*.02]);w,_=nnls(A_,y_)
        if (w>1e-4).sum()>4: k=np.argsort(-w)[:4];w2,_=nnls(A_[:,k],y_);w=np.zeros(len(c));w[k]=w2
        out[v,c]=w/max(w.sum(),1e-9)
    # un pellizco de suavizado para que no haya saltos entre vecinos, y otra vez 4 huesos
    for _ in range(3): q=.6*out+.4*(L@out);out[~keep]=q[~keep]
    capas(out)
    idx=np.argsort(-out,1)[:,:4];w4=np.take_along_axis(out,idx,1);w4/=w4.sum(1,keepdims=True);W4=np.zeros_like(out);np.put_along_axis(W4,idx,w4,1)
    e=[np.linalg.norm(np.einsum('nb,bij,nj->ni',q,Ms[i],Xh,optimize=True)-Y[i],axis=1).mean()*rig.k*1000 for q in (Ws,W4) for i in range(0,np_,6)];h=len(e)//2;print('  distancia media a la superficie buena (mm): antes %.1f, ahora %.1f'%(np.mean(e[:h]),np.mean(e[h:])))
    # correcciones de forma según la elevación de cada brazo (sube / baja): lo que los pesos solos no pueden dar
    PH=np.array(PH);lad=sm(-.03,.03,Xm[:,0]);ii=np.nonzero(mk>.01)[0];dP=np.zeros((N,3,3));dN=np.zeros((N,3,3));nr0=normals(Xr,F);r0=r1=0;NY=np.array([normals(q,F) for q in Y])
    for v in ii:
        mz=np.einsum('b,pbij->pij',W4[v],Ms);ma=mz[:,:,:3];inv_=np.linalg.solve(np.einsum('pki,pkj->pij',ma,ma)+.03*np.eye(3),ma.transpose(0,2,1));f=PH[:,3:]*(1-lad[v])+PH[:,:3]*lad[v];e_=Y[:,v]-np.einsum('pij,j->pi',mz,Xh[v]);q=np.einsum('pij,pj->pi',inv_,e_);nb_=np.einsum('pij,pj->pi',inv_,NY[:,v]);nb_/=np.maximum(np.linalg.norm(nb_,axis=1,keepdims=True),1e-9);H=f.T@f+.01*np_*np.eye(3)*.6
        dP[v]=np.linalg.solve(H,f.T@q)*mk[v];dN[v]=np.linalg.solve(H,f.T@(nb_-nr0[v]))*mk[v]
    for _ in range(4): dP=(.5*dP.reshape(N,-1)+.5*(L@dP.reshape(N,-1))).reshape(N,3,3);dN=(.6*dN.reshape(N,-1)+.4*(L@dN.reshape(N,-1))).reshape(N,3,3)
    ho=ii[(np.abs(Xm[ii,0])>.09)&(Xm[ii,1]>ay-.25)];ea=[];eb=[]
    for p_ in range(np_):
        mz=np.einsum('nb,bij->nij',W4[ho],Ms[p_]);f=PH[p_,3:]*(1-lad[ho])[:,None]+PH[p_,:3]*lad[ho][:,None];b0=np.einsum('nij,nj->ni',mz,Xh[ho]);b1=b0+np.einsum('nij,nj->ni',mz[:,:,:3],np.einsum('nk,nkj->nj',f,dP[ho]));ea.append(np.linalg.norm(b0-Y[p_,ho],axis=1));eb.append(np.linalg.norm(b1-Y[p_,ho],axis=1))
    print('  hombros (mm, media y p95): solo pesos %.1f / %.1f, con corrección %.1f / %.1f; máx. corrección %.1f'%tuple(np.array([np.mean(ea),np.percentile(ea,95),np.mean(eb),np.percentile(eb,95),np.linalg.norm(dP,axis=2).max()])*rig.k*1000))
    bs=np.ptp(Xr,axis=0);cor=np.clip(dP/bs*8,-1,1)[inv];cno=np.clip(dN/2,-1,1)[inv]
    tm=np.load(n+'_tela.npy');uv=g.acc(a['TEXCOORD_0']).astype(float);px=np.clip((uv*tm.shape[0]).astype(int),0,tm.shape[0]-1);tela=tm[px[:,1],px[:,0]].astype(float);tw=np.zeros(N);cn_=np.bincount(inv,minlength=N);tw=np.bincount(inv,tela,N)/np.maximum(cn_,1);tw=.6*tw+.4*(L@tw);Fx=np.r_[F0,first[nuevos]]
    nr=normals(Xr,F);np.savez(n+'_cuerpo.npz',pos=Xr[inv].astype(np.float32),nor=nr[inv].astype(np.float32),j=idx[inv].astype(np.uint16),w=w4[inv].astype(np.float32),ib=IB.transpose(0,2,1).reshape(-1,16).astype(np.float32))
    help_=[]
    for h in HELP: i=rig.ix[h[2]];ax=(m3(rig.rq[i])@rig.rt[rig.ix[h[3]]]) if h[1]=='swing' else rig.rt[i];ax=ax/np.linalg.norm(ax);help_.append(dict(a=ax.tolist(),r=rig.rq[i].tolist(),n=h[0],k=h[1],c=h[2],p=rig.name[rig.par[i]],to=h[3] if h[1]=='swing' else None,f=h[3] if h[1]=='tw' else .5,t=[0,0,0] if h[1]=='tw' else rig.rt[i].tolist(),q=[0,0,0,1] if h[1]=='tw' else rig.rq[i].tolist()))
    d=np.load(n+'_cuerpo.npz');json.dump(dict(idx=Fx.ravel().tolist(),tela=tw[inv].round(3).tolist(),sube=cor[:,0].ravel().round(5).tolist(),baja=cor[:,1].ravel().round(5).tolist(),ade=cor[:,2].ravel().round(5).tolist(),nade=cno[:,2].ravel().round(4).tolist(),nsube=cno[:,0].ravel().round(4).tolist(),nbaja=cno[:,1].ravel().round(4).tolist(),help=help_,pos=d['pos'].ravel().round(6).tolist(),nor=d['nor'].ravel().round(4).tolist(),j=d['j'].ravel().tolist(),w=d['w'].ravel().round(5).tolist(),ib=d['ib'].ravel().round(7).tolist(),names=names),open(n+'_cuerpo.json','w'))
if __name__=='__main__':
    for n in sys.argv[1:] or ['kicker','keeper']: haz(n)
