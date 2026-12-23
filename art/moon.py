# NASA/GSFC SVS CGI Moon Kit (public domain) から、点だけの月を描く
import numpy as np, sys, time
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
Image.MAX_IMAGE_PIXELS=None
rng=np.random.default_rng(7)
W,H=5760,2880
alb=np.asarray(Image.open('c_w_5760_h_2880_fit_clip.jpg').convert('L'),np.float32)/255
hgt=np.asarray(Image.open('h_w_5760_h_2880_fit_clip.jpg').convert('L'),np.float32)
hgt=gaussian_filter(hgt,1.3,mode=('nearest','wrap'))*78.0      # 1段=約78m
KM=1737.4*np.pi/180/16*1000                                     # 1画素=約1.9km (赤道)
lat=np.deg2rad(90-(np.arange(H)+.5)/16)[:,None]
dlon=(np.roll(hgt,-1,1)-np.roll(hgt,1,1))/(2*KM*np.maximum(np.cos(lat),.15))   # 東向きの傾き
dlat=-np.gradient(hgt,axis=0)/KM                                               # 北向きの傾き
def sphere(xs,ys,R,lat0,lon0,roll):
    """画面の点 (x右, y上; 単位px) → 月面の緯度経度と、その場の東・北・上の向き"""
    x,y=xs/R,ys/R; r2=x*x+y*y; ok=r2<1; z=np.sqrt(np.clip(1-r2,0,1))
    c,s=np.cos(roll),np.sin(roll); x,y=c*x-s*y, s*x+c*y
    a,b=np.cos(lat0),np.sin(lat0)
    X=x; Y=a*y+b*z; Z=-b*y+a*z                      # Y=北極の向き
    la=np.arcsin(np.clip(Y,-1,1)); lo=np.arctan2(X,Z)+lon0
    return ok,la,lo,z
def shade(xs,ys,R,lat0,lon0,roll,light,exag,amb=.0):
    ok,la,lo,z=sphere(xs,ys,R,lat0,lon0,roll)
    u=(np.rad2deg(lo)+180)%360*16-.5; v=(90-np.rad2deg(la))*16-.5
    f=lambda A:map_coordinates(A,[v,u],order=1,mode='nearest')
    a,de,dn=f(alb),f(dlon)*exag,f(dlat)*exag
    # 月面の座標系での 上・東・北
    up=np.stack([np.cos(la)*np.sin(lo-lon0),np.sin(la),np.cos(la)*np.cos(lo-lon0)])
    ea=np.stack([np.cos(lo-lon0),0*lo,-np.sin(lo-lon0)]); no=np.stack([-np.sin(la)*np.sin(lo-lon0),np.cos(la),-np.sin(la)*np.cos(lo-lon0)])
    n=up-de*ea-dn*no; n/=np.linalg.norm(n,axis=0)
    # 光の向き(画面座標)を月面座標へ
    lx,ly,lz=np.array(light,float)/np.linalg.norm(light); c,s=np.cos(roll),np.sin(roll); lx,ly=c*lx-s*ly,s*lx+c*ly
    A,B=np.cos(lat0),np.sin(lat0); L=np.array([lx,A*ly+B*lz,-B*ly+A*lz])
    nl=np.clip((n*L[:,None] if n.ndim==2 else n*L[:,None,None]).sum(0),0,1); flat=np.clip((up*L[:,None] if up.ndim==2 else up*L[:,None,None]).sum(0),0,1)
    return ok,a,nl,flat,z
def stipple(rho,N,iters,scale=1.0):
    """明るさ rho(行=上から) の濃さで点を並べる（重みつきのならし）"""
    h,w=rho.shape; p=rho.ravel()/rho.sum(); idx=rng.choice(h*w,N,replace=False,p=p)
    P=np.c_[idx%w+rng.random(N),idx//w+rng.random(N)]
    m=rho.ravel()>rho.max()*1e-3; yy,xx=np.divmod(np.nonzero(m)[0],w); Q=np.c_[xx+.5,yy+.5]; wt=rho.ravel()[m]
    for i in range(iters):
        _,j=cKDTree(P).query(Q,workers=2); s=np.bincount(j,wt,N); k=s>0
        P[k,0]=np.bincount(j,wt*Q[:,0],N)[k]/s[k]; P[k,1]=np.bincount(j,wt*Q[:,1],N)[k]/s[k]
    return P
def draw(P,r,size,ss,al=None):
    """点を画像(アルファ)に描く。ss=何倍の細かさで持つか"""
    w,h=size[0]*ss,size[1]*ss; A=np.zeros((h,w),np.float32); al=np.ones(len(P)) if al is None else al
    for (x,y),q,o in zip(P*ss,r*ss,al):
        x0,x1,y0,y1=int(x-q-1),int(x+q+2),int(y-q-1),int(y+q+2)
        if x1<=0 or y1<=0 or x0>=w or y0>=h: continue
        x0,y0,x1,y1=max(x0,0),max(y0,0),min(x1,w),min(y1,h)
        d=np.hypot(np.arange(x0,x1)+.5-x,(np.arange(y0,y1)+.5-y)[:,None]); A[y0:y1,x0:x1]=np.maximum(A[y0:y1,x0:x1],np.clip(q-d+.5,0,1)*o)
    return A
