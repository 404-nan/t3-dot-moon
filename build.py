#!/usr/bin/env python3
"""src/ の CSS・書体・絵から、T3 Code に入れる dist/<id>.json と .webp を作る"""
import base64,json,pathlib,re,shutil
ID,NAME='dot-moon','Dot Moon'
R=pathlib.Path(__file__).parent; css=(R/'src/theme.css').read_text()
b64=base64.b64encode((R/'src/doto.woff2').read_bytes()).decode()
# 絵のファイルが無い入れ方（設定画面から .json だけ足す）でも、メーターの月は出るようにする
meter=base64.b64encode((R/'src/meter.webp').read_bytes()).decode()
meter='data:image/svg+xml;base64,'+base64.b64encode(f'<svg xmlns="http://www.w3.org/2000/svg" width="1904" height="1578"><image y="470" width="208" height="208" href="data:image/webp;base64,{meter}"/></svg>'.encode()).decode()
at=lambda n:f'[style*="max({n}%"]'
css=css.replace('__DOTO__',b64).replace('__METER__',meter).replace('__LATE__',','.join(at(n) for n in range(51,101)))
ctx='[data-thread-details-block-id="context"]'
css+='\n/* 使った割合を数字で受け取る。背景は10段階（100行にすると、字が1つ増えるたびの計算が3倍重くなる） */\n'+''.join(f'[data-slot="tooltip-trigger"]:has(>span>{at(n)}){{--used:{n}}}\n' for n in range(1,101))
css+=''.join(f'[data-workspace-area="conversation"]:has(~[data-workspace-area="details"] {ctx} :is({",".join(at(n) for n in range(max(d,1),d+10+(d==90)))}))~[data-chat-composer-overlay]::after{{--used:{d+5}}}\n' for d in range(0,100,10))
# 絵の1点を、画面の点のちょうど何個分かに合わせる（合わないと、点の並びに縞が出る）
css+=':root{--dot:2px}\n'+''.join(f'@media (min-resolution:{z-.01:.3f}dppx) and (max-resolution:{z+.01:.3f}dppx){{:root{{--dot:{int(2*z+.5)/z:.4f}px}}}}\n' for z in (.67,.75,.8,.9,1.1,1.2,1.25,1.3333,1.4,1.65,1.75,1.875,2.2,2.25,2.625,2.75))
css=re.sub(r'\n +',' ',css)
def mix(a,b,p):
    A,B=(bytes.fromhex(x[1:]) for x in (a,b)); return '#'+''.join(f'{round(x+(y-x)*p):02x}' for x,y in zip(A,B))
def pal(ink,sky,panel,mut,you,bad,youink):
    """白黒2色から全部の役を決める。決め忘れると T3 の元の色(ピンク)が出る"""
    m=lambda p:mix(sky,ink,p)
    return dict(chrome=sky,toolbar=sky,toolbarForeground=ink,toolbarBorder=m(.07),toolbarControl=m(.06),toolbarControlForeground=ink,toolbarControlHover=m(.11),
     surface=panel,surfaceRaised=panel,surfaceOverlay=panel,text=ink,textMuted=mut,border=m(.11),input=m(.14),focus=m(.55),accentForeground=sky,
     secondary=m(.08),secondaryForeground=ink,muted=m(.07),mutedForeground=mut,placeholder=mix(mut,sky,.18),secondaryLabel=mut,iconMuted=mut,
     error=bad,errorForeground=bad,errorSurface=mix(sky,bad,.14),warning=you,warningForeground=you,warningSurface=mix(sky,you,.14),update=ink,updateForeground=ink,updateSurface=m(.09),
     accentSurface=m(.09),accentSurfaceForeground=ink,messageSurface=m(.085),messageForeground=ink,messageAction=m(.13),messageActionForeground=ink,messageActionHover=m(.2),
     codeBackground=m(.035),codeForeground=ink,searchMatchBackground=mix(sky,you,.3),searchMatchForeground=ink,searchMatchActiveBackground=you,searchMatchActiveForeground=youink,
     sidebar=sky,sidebarForeground=ink,sidebarMutedForeground=mut,sidebarControlSurface=m(.08),sidebarRowHover=m(.055),sidebarRowActive=m(.09),sidebarRowSelected=m(.09),sidebarBorder=m(.09),
     terminalBackground=sky,terminalForeground=ink,terminalCursor=ink,terminalSelection=m(.22),terminalScrollbar=m(.2),terminalScrollbarHover=m(.32))
D=pal('#eeece5','#0b0b0c','#131314','#98968f','#ffb649','#ff8273','#241600'); L=pal('#191917','#f5f4f0','#fcfbf8','#6c6a63','#9a5b00','#b93824','#ffffff')
t={'name':NAME,'appearance':'dark','canvas':'#0b0b0c','accent':'#eeece5','colors':D,'variants':{'light':{'canvas':'#f5f4f0','accent':'#191917',**L}},'css':css}
assert len(css)<100_000,len(css)
(R/'dist').mkdir(exist_ok=True); (R/f'dist/{ID}.json').write_text(json.dumps(t,ensure_ascii=False,indent=1)); shutil.copy(R/'src/moon.webp',R/f'dist/{ID}.webp'); print(ID,'css',len(css),'webp',(R/'src/moon.webp').stat().st_size)
