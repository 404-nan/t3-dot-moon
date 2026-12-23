# 本物の空: 星は Yale Bright Star Catalogue、天の川は NASA SVS Deep Star Maps 2020
import gzip,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,map_coordinates
def stars():
    o=[]
    for l in gzip.open('bsc5.gz','rt',encoding='latin-1'):
        try: ra=(int(l[75:77])+int(l[77:79])/60+float(l[79:83])/3600)*15; de=(int(l[84:86])+int(l[86:88])/60+int(l[88:90])/3600)*(-1 if l[83]=='-' else 1); o.append((np.deg2rad(ra),np.deg2rad(de),float(l[102:107])))
        except ValueError: pass
    return np.array(o).T
MW=np.asarray(Image.open('mw4k.jpg').convert('L'),np.float32)
def basis(ra0,de0,roll):
    c=np.array([np.cos(de0)*np.cos(ra0),np.cos(de0)*np.sin(ra0),np.sin(de0)]); e=np.array([-np.sin(ra0),np.cos(ra0),0]); n=np.cross(c,e)
    r=-e; u=n; return c,np.cos(roll)*r+np.sin(roll)*u,-np.sin(roll)*r+np.cos(roll)*u   # 空は東が左
def view(w,h,fov,ra0,de0,roll,step=1):
    c,r,u=basis(*np.deg2rad([ra0,de0,roll])); f=w/4/np.tan(np.deg2rad(fov)/4)      # 平射図法
    ra,de,m=stars(); v=np.stack([np.cos(de)*np.cos(ra),np.cos(de)*np.sin(ra),np.sin(de)]); k=2*f/(1+c@v); x=w/2+k*(r@v); y=h/2-k*(u@v)
    ok=(c@v>-.2)&(x>-5)&(x<w+5)&(y>-5)&(y<h+5)
    X,Y=np.meshgrid((np.arange(0,w,step)+step/2-w/2)/(2*f),-(np.arange(0,h,step)+step/2-h/2)/(2*f)); s=X*X+Y*Y; d=1+s
    P=(c[:,None,None]*(1-s)+2*X*r[:,None,None]+2*Y*u[:,None,None])/d; R=np.arctan2(P[1],P[0]); D=np.arcsin(np.clip(P[2],-1,1)); H,W=MW.shape
    g=map_coordinates(MW,[(.5-D/np.pi)*H-.5,((.5-R/(2*np.pi))%1)*W-.5],order=1,mode='wrap'); return x[ok],y[ok],m[ok],g
if __name__=='__main__':
    out=[]
    for a in [(290,20,30),(275,-15,-60),(85,5,20),(310,45,-30),(130,-45,10),(280,-5,0)]:
        x,y,m,g=view(1904,900,120,*a,step=4); q=np.clip(g/np.percentile(g,99.5),0,1)**1.3*150
        for i,j,k in zip(x,y,m):
            if k<4.6 and 0<=i<1904 and 0<=j<900: s=1 if k>3 else 2; q[int(j/4)-s+1:int(j/4)+s,int(i/4)-s+1:int(i/4)+s]=255
        out.append(q.astype('u1'))
    Image.fromarray(np.vstack([np.hstack(out[i:i+3]) for i in (0,3)])).save('sky.png')
