from t2 import *
t=time.time(); outs=[]
def tone(g,ok,s=14,k=1.9,p=2.0):
    m=gaussian_filter(np.where(ok,g,0),s)/np.maximum(gaussian_filter(ok.astype(np.float32),s),1e-3)
    q=np.clip(m+(g-m)*k,0,None)*ok; q=q/np.percentile(q[ok],98.8); return np.clip(q,0,1)**p
if __name__!="__main__": V=[]
else: V=[((-12,20,0),(-.55,.80,.20),3.0),((-12,20,0),(-.15,.90,.22),3.0),((20,-28,176),(-.35,.88,.24),2.6)]
for (vp,li,ex) in V:
    g,ok,z=scene(1240,470,1200,960,34,*vp,li,ex,keep=.9); q=tone(g,ok)
    N=int(46000*q.sum()/q[ok].size/.18) if 0 else 42000
    P=stipple(np.where(ok,q+.0015,0),N,12); v=q[np.clip(P[:,1].astype(int),0,469),np.clip(P[:,0].astype(int),0,1239)]
    r=.42+.62*v**.5; al=.38+.62*v**.45; A=draw(P,r,(1240,470),2,al); outs.append(A); print(round(time.time()-t,1),'s')
if __name__=="__main__":
    bg=np.array([11,11,12]); fg=np.array([240,238,231])
    im=[Image.fromarray((bg+(fg-bg)*A[...,None]).astype('u1')).resize((1240,470),Image.LANCZOS) for A in outs]
    o=Image.new('RGB',(1240,1430)); [o.paste(x,(0,i*480)) for i,x in enumerate(im)]; o.save('st4.png')
