from moon import *
def scene(w,h,R,ax,top,lat0,lon0,roll,light,ex,keep=.35,ss=1):
    # ax=月の一番高い所の x、top=その y（上から）
    xs=(np.arange(w*ss)+.5)/ss-ax; ys=(R+top)-(np.arange(h*ss)+.5)/ss
    X,Y=np.meshgrid(xs,ys); ok,a,nl,fl,z=shade(X,Y,R,*map(np.deg2rad,(lat0,lon0,roll)),light,ex)
    rel=nl/np.maximum(fl,.12)                      # 地形の影だけ
    g=np.where(ok,a*np.clip(rel,0,2.2)*np.clip(fl,0,1)**keep,0); return g,ok,z
if __name__=='__main__':
    rows=[]
    for (la,lo,ro) in [(22,-22,180),(18,-40,180),(-12,20,0),(30,-5,150),(-35,-20,20)]:
        g,ok,z=scene(1240,470,1200,960,34,la,lo,ro,(-.8,.45,.42),2.4); g=np.clip(g/np.percentile(g[ok],99.2),0,1)
        rows.append((g**.9*255).astype('u1')[::2,::2])
    a=np.vstack(rows[:3]); b=np.vstack(rows[3:]+[rows[0]*0]); Image.fromarray(np.hstack([a,b])).save('sk3.png')
