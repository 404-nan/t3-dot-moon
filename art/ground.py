# 月の縁の地形を、縁に沿って巻き取った帯に焼く → app/captains/ground.png
# 横=縁に沿った100度、縦=縁からの深さ（半径の36%）。赤=明るさ、緑=縁へ向かう傾き、青=縁に沿った傾き
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
Image.MAX_IMAGE_PIXELS=None
NP,NR,SPAN,RMIN,TOP=800,160,100,.64,(-62,-10)     # TOP=縁のてっぺんに来る地点の緯度と経度
W,H=5760,2880; S=3; d=np.pi/180
alb=np.asarray(Image.open('c_w_5760_h_2880_fit_clip.jpg').convert('L'),np.float32)/255
hgt=gaussian_filter(np.asarray(Image.open('h_w_5760_h_2880_fit_clip.jpg').convert('L'),np.float32),1.2,mode=('nearest','wrap'))*78.0
KM=1737.4*np.pi/180/16*1000
lat=np.deg2rad(90-(np.arange(H)+.5)/16)[:,None]
de=(np.roll(hgt,-1,1)-np.roll(hgt,1,1))/(2*KM*np.maximum(np.cos(lat),.1))
dn=-np.gradient(hgt,axis=0)/KM
# 画面の向き: 上=縁のてっぺん、手前=そこから90度離れた地点
la,lo=TOP[0]*d,TOP[1]*d; up=np.array([np.cos(la)*np.sin(lo),np.sin(la),np.cos(la)*np.cos(lo)])
z=np.cross(up,[0,1.,0]); z/=np.linalg.norm(z); x=np.cross(up,z)
P,Q=np.meshgrid(((np.arange(NP*S)+.5)/(NP*S)-.5)*SPAN*d,1-(np.arange(NR*S)+.5)/(NR*S)*(1-RMIN)); Z=np.sqrt(1-Q*Q)
ax=lambda X,Y,W_:X[None]*x[:,None,None]+Y[None]*up[:,None,None]+W_[None]*z[:,None,None]
N=ax(Q*np.sin(P),Q*np.cos(P),Z); Tr=ax(Z*np.sin(P),Z*np.cos(P),-Q); Tp=ax(np.cos(P),-np.sin(P),0*P)
la=np.arcsin(np.clip(N[1],-1,1)); lo=np.arctan2(N[0],N[2])
u=(np.rad2deg(lo)+180)%360*16-.5; w=(90-np.rad2deg(la))*16-.5
f=lambda A:map_coordinates(A,[w,u],order=1,mode='nearest')
g=f(de)*np.stack([np.cos(lo),0*lo,-np.sin(lo)])+f(dn)*np.stack([-np.sin(la)*np.sin(lo),np.cos(la),-np.sin(la)*np.cos(lo)])
box=lambda A:A.reshape(NR,S,NP,S).mean((1,3))
al=box(f(alb)); lo_,hi=np.percentile(al,[1,99.5])
slope=lambda T:np.clip(box((g*T).sum(0))/.32+.5,0,1)
Image.fromarray((np.stack([np.clip((al-lo_)/(hi-lo_),0,1),slope(Tr),slope(Tp)],-1)*255+.5).astype('u1')).save('../app/captains/ground.png')
