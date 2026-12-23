# 1枚の絵にまとめる（全部2倍の細かさ。幅1904）: 上から 月の地平線 470 / メーター用の満月 208 / 本物の空 900
from t4 import tone
from t2 import *
import sky,os
W0,H0,HM,HS=1904,470,208,900
cache='horizon.npy'
if os.path.exists(cache): A=np.load(cache)
else:
    g,ok,z=scene(W0,H0,1200,952,8,-12,20,0,(-.55,.80,.20),3.0,keep=.9); q=tone(g,ok)
    P=stipple(np.where(ok,q+.0012,0),62000,14); v=q[np.clip(P[:,1].astype(int),0,H0-1),np.clip(P[:,0].astype(int),0,W0-1)]
    A=draw(P,.42+.62*v**.5,(W0,H0),2,.36+.64*v**.45); np.save(cache,A)
# メーター用: 104px を4倍で描く。等倍の画面でも点に見えるよう、点は大きめ・少なめ
S=104; k=4; xs=(np.arange(S*k)+.5)/k-S/2; X,Y=np.meshgrid(xs,-xs)
ok2,a,nl,fl,z2=shade(X,Y,S/2-1.2,np.deg2rad(4),np.deg2rad(-3),0,(-.25,.25,1),1.2)
g2=np.where(ok2,a*np.clip(nl,0,1),0); g2=np.clip(g2/np.percentile(g2[ok2],98.5),0,1); m=gaussian_filter(g2,k*5)/np.maximum(gaussian_filter(ok2.astype(np.float32),k*5),1e-3); g2=np.clip(m+(g2-m)*1.7,0,1)*ok2
P2=stipple(np.where(ok2,g2**1.5+.02,0),900,14)/k; v2=g2[np.clip((P2[:,1]*k).astype(int),0,S*k-1),np.clip((P2[:,0]*k).astype(int),0,S*k-1)]
M=draw(P2,.5+.72*v2,(S,S),k,.45+.55*v2)
# 空: 天の川は細かい点、星は等級で大きさを変える
x,y,mag,mw=sky.view(W0,HS,118,*[float(t) for t in os.environ.get('SKY','118,-2,24').split(',')])
d=np.clip((mw-np.percentile(mw,45))/(np.percentile(mw,99.6)-np.percentile(mw,45)),0,1)**1.35
i=rng.choice(d.size,23000,replace=False,p=d.ravel()/d.sum()); mp=np.c_[i%W0+rng.random(23000),i//W0+rng.random(23000)]; dv=d.ravel()[i]
sk=draw(mp,np.full(len(mp),.42),(W0,HS),2,.2+.5*dv)
r=np.interp(mag,[0,1,2,3,4,5,6.5],[2.5,2.1,1.65,1.2,.85,.6,.42]); al=np.interp(mag,[0,3,4.5,6.5],[1,.95,.7,.3])
sk=np.maximum(sk,draw(np.c_[x,y],r,(W0,HS),2,al))
sk*=np.clip((HS*2-np.arange(HS*2))/160,0,1)[:,None]      # 月に近い下の端は、だんだん消す
sheet=np.zeros(((H0+HM+HS)*2,W0*2),np.float32); sheet[:H0*2]=A; sheet[H0*2:H0*2+S*k,:S*k]=M; sheet[(H0+HM)*2:]=sk
u=(sheet*255).round().astype('u1'); im=np.dstack([np.full_like(u,255)]*3+[u]); Image.fromarray(im,'RGBA').save('sheet.webp',lossless=True,quality=60,method=3)
print(sheet.shape,os.path.getsize('sheet.webp'))
