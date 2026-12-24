#!/usr/bin/env python3
"""Draws the app icons in app/brand/: a moon made of dots. Below 64px it is a plain crescent. Needs pillow."""
import math,pathlib
from PIL import Image,ImageDraw
OUT=pathlib.Path(__file__).parent.parent/'app/brand'; INK,SKY=(238,236,229,255),(11,11,12,255); BIG=2048
def base():
    im=Image.new('RGBA',(BIG,BIG)); ImageDraw.Draw(im).rounded_rectangle((0,0,BIG-1,BIG-1),BIG*.225,fill=SKY); return im
def dots(rings=7,moon=.345,sun=(.80,-.42,.16)):
    im=base(); d=ImageDraw.Draw(im); R=BIG*moon; step=R/rings; l=math.hypot(*sun); c=BIG/2
    for k in range(rings+1):                      # rings, so the edge of the moon is round
        for m in range(6*k or 1):
            t=2*math.pi*m/(6*k or 1)+k*.26; x,y=k*step*math.cos(t),k*step*math.sin(t); q=min(.94,(k/rings)**2)
            lit=(x/R*sun[0]+y/R*sun[1]+math.sqrt(1-q)*sun[2])/l
            r=step*(.08+.40*min(1,max(0,lit)*1.2)**.6)
            d.ellipse((c+x-r,c+y-r,c+x+r,c+y+r),fill=INK if lit>.02 else (84,83,79,255))
    return im
def crescent(moon=.37):
    im=base(); d=ImageDraw.Draw(im); R=BIG*moon; c=BIG/2; s=R*.66
    d.ellipse((c-R,c-R,c+R,c+R),fill=INK); d.ellipse((c-R-s,c-R+s*.42,c+R-s,c+R+s*.42),fill=SKY); return im
at=lambda im,n:im.resize((n,n),Image.LANCZOS)
if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True); big,small=dots(),crescent()
    for name,n in (('icon-512x512',512),('icon-192x192',192),('apple-touch-icon',180)): at(big,n).save(OUT/f'{name}.png',optimize=True)
    for n in (16,32): at(small,n).save(OUT/f'favicon-{n}x{n}.png',optimize=True)
    at(small,48).save(OUT/'favicon.ico',sizes=[(16,16),(32,32),(48,48)])
