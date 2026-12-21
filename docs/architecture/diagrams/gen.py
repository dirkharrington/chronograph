"""Writes the five .drawio files in this folder (sequence-several-timers since B16). Edit the diagrams here, not in the generated files.

Usage, from the repository root:
  python3 -I docs/architecture/diagrams/gen.py docs/architecture/diagrams
Then export each PNG again with draw.io and check it by eye (macOS path shown; use -s 2 for architecture):
  /Applications/draw.io.app/Contents/MacOS/draw.io -x -f png -s 1.5 -o <name>.png <name>.drawio
"""
import html, sys, os
OUT = sys.argv[1]
def esc(s): return html.escape(s, quote=True)
class D:
    def __init__(s, name): s.name=name; s.cells=[]; s.n=2
    def id(s): s.n+=1; return f"c{s.n}"
    def box(s, label, x, y, w, h, style, parent="1"):
        i=s.id(); s.cells.append(f'<mxCell id="{i}" value="{esc(label)}" style="{style}html=1;" vertex="1" parent="{parent}"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>'); return i
    def edge(s, a, b, label="", style="endArrow=block;endFill=1;", pts=None):
        i=s.id(); g='<mxGeometry relative="1" as="geometry"/>'
        if pts: g='<mxGeometry relative="1" as="geometry">'+''.join(f'<mxPoint x="{x}" y="{y}" as="{k}"/>' for k,(x,y) in pts.items())+'</mxGeometry>'
        src=f' source="{a}"' if a else ''; tgt=f' target="{b}"' if b else ''
        s.cells.append(f'<mxCell id="{i}" value="{esc(label)}" style="{style}html=1;fontSize=11;" edge="1" parent="1"{src}{tgt}>{g}</mxCell>'); return i
    def xml(s):
        return f'<mxfile host="Chronograph"><diagram name="{esc(s.name)}"><mxGraphModel adaptiveColors="auto" grid="1" gridSize="10"><root><mxCell id="0"/><mxCell id="1" parent="0"/>{"".join(s.cells)}</root></mxGraphModel></diagram></mxfile>'
    def save(s, fn): open(os.path.join(OUT, fn), "w").write(s.xml())

# ---------- Architecture ----------
a=D("Architecture")
GRP="rounded=1;whiteSpace=wrap;verticalAlign=top;align=left;spacingLeft=8;fontStyle=1;fontSize=13;"
BOX="rounded=1;whiteSpace=wrap;fontSize=11;"
cols={"host":"fillColor=#f5f5f5;strokeColor=#666666;","ui":"fillColor=#dae8fc;strokeColor=#6c8ebf;","st":"fillColor=#d5e8d4;strokeColor=#82b366;",
      "dom":"fillColor=#fff2cc;strokeColor=#d6b656;","svc":"fillColor=#ffe6cc;strokeColor=#d79b00;","plat":"fillColor=#e1d5e7;strokeColor=#9673a6;","br":"fillColor=#f8cecc;strokeColor=#b85450;"}
def group(d,label,x,y,w,h,c): return d.box(label,x,y,w,h,GRP+cols[c])
def items(d,c,x,y,w,labels,h=34,gap=10,fill="fillColor=#ffffff;"):
    return [d.box(l,x,y+i*(h+gap),w,h,BOX+fill+cols[c].split(';')[1]+';') for i,l in enumerate(labels)]
group(a,"GitHub Pages (static, base /chronograph/)",20,20,1180,80,"host")
html_=a.box("index.html + CSP meta tag",40,52,220,34,BOX+"fillColor=#ffffff;")
sw=a.box("Service worker (vite-plugin-pwa precache)",280,52,260,34,BOX+"fillColor=#ffffff;")
upd=a.box("watchForUpdates (registration.update)",560,52,260,34,BOX+"fillColor=#ffffff;")
a.box("Deploy: CI → Pages, 5 jobs incl. live-site check",840,52,340,34,BOX+"fillColor=#ffffff;dashed=1;")
group(a,"React 19 UI  (src/components)",20,120,280,560,"ui")
ui=items(a,"ui",40,150,240,["App + AppServicesProvider","TopBar (Focus view, Settings)","CountdownBlock","CommandBar","Recents area, Rename and Clear dialogs","SettingsDialog","TimesUpAlert","FocusView","LiveAnnouncer","Background"],h=40,gap=11)
group(a,"Input  (src/input)",20,700,280,80,"ui")
sc=a.box("useGlobalShortcuts → resolveShortcut (pure)",40,730,240,34,BOX+"fillColor=#ffffff;")
group(a,"Stores  (useSyncExternalStore)",340,120,260,330,"st")
st=items(a,"st",360,150,220,["TimerController (set of up to 4)<br>actions in, snapshots out","RecentsStore (recents + pins)","PresetsStore","SettingsStore","FocusViewStore"],h=42,gap=14)
group(a,"Pure domain  (src/domain)",340,470,260,310,"dom")
dm=items(a,"dom",360,500,220,["parseDuration","timerReducer / restoreTimer","timerSet (B16): addTimer, updateTimer, tickTimers, mergeTimers","recents rules (add, rename, clear)","presets rules"],h=38,gap=13)
group(a,"Services",640,120,260,330,"svc")
sv=items(a,"svc",660,150,220,["Alarm<br>update(ringing) via onRingingChange","AudioService + SoundCheck","Notifier + TitleFlasher","startKeepAwake (B26)","startTabIndicator (B6)"],h=42,gap=14)
group(a,"Injected platform ports  (src/platform)",640,470,260,310,"plat")
pl=items(a,"plat",660,500,220,["Clock / Scheduler / Visibility","AppStorage (chronograph.timers + 6 keys)","FullscreenPort","WakeLockPort (B26)","AudioSessionPort","DeviceTraits"],h=34,gap=10)
group(a,"Browser APIs",940,120,260,670,"br")
br=items(a,"br",960,500,220,["visibilitychange / pageshow","localStorage + storage event","Fullscreen API","Screen Wake Lock API","navigator.audioSession (iOS)","User-agent hints"],h=34,gap=10)+items(a,"br",960,150,220,["Web Audio","Notification API"],h=42,gap=20)+[a.box("Cache Storage (service worker precache)",960,270,220,40,BOX+"fillColor=#ffffff;")]
E="endArrow=block;endFill=1;edgeStyle=orthogonalEdgeStyle;rounded=1;fontStyle=2;labelBackgroundColor=default;"
a.edge(html_,ui[0],"loads",E); a.edge(upd,sw,"",E)
a.edge(ui[0],st[0],"",E+"exitX=1;exitY=0.5;entryX=0;entryY=0.5;")
a.edge(sc,st[0],"shortcut actions",E+"exitX=1;exitY=0.5;entryX=0;entryY=0.8;")
a.edge(st[4],dm[0],"pure rules",E+"exitX=0.5;exitY=1;entryX=0.5;entryY=0;")
a.edge(st[0],sv[0],"",E+"exitX=1;exitY=0.5;entryX=0;entryY=0.5;")
a.edge(st[4],sv[3],"on / off",E+"exitX=1;exitY=0.5;entryX=0;entryY=0.5;")
a.edge(sv[1],br[6],"",E+"exitX=1;exitY=0.5;entryX=0;entryY=0.5;"); a.edge(sv[2],br[7],"",E+"exitX=1;exitY=0.5;entryX=0;entryY=0.5;")
a.edge(st[3],pl[1],"read / write keys",E+"exitX=1;exitY=0.7;entryX=0;entryY=0.5;")
for p,b in zip(pl,br[:6]): a.edge(p,b,"",E+"exitX=1;exitY=0.5;entryX=0;entryY=0.5;")
a.save("architecture.drawio")

# ---------- Sequences ----------
def seq(name, parts, msgs, fn, notes=()):
    d=D(name); W=150; G=30; top=20; x0=20
    xs={}; ids={}
    n=len(msgs); H=90+n*44+40*len(notes)
    for i,(k,l) in enumerate(parts):
        x=x0+i*(W+G); xs[k]=x+W/2
        ids[k]=d.box(l,x,top,W,H,"shape=umlLifeline;perimeter=lifelinePerimeter;container=1;collapsible=0;recursiveResize=0;size=44;whiteSpace=wrap;fontSize=11;fillColor=#dae8fc;strokeColor=#6c8ebf;")
    y=top+70
    for m in msgs:
        if m[0]=="note":
            _,a_,b_,t=m; xa=min(xs[a_],xs[b_])-80; xb=max(xs[a_],xs[b_])+80
            d.box(t,xa,y,xb-xa,30,"shape=note;size=10;whiteSpace=wrap;fillColor=#fff2cc;strokeColor=#d6b656;fontSize=10;"); y+=56; continue
        f,t,l,kind=m
        st_="endArrow=block;endFill=1;" if kind=="call" else "endArrow=open;dashed=1;"
        if f==t:
            d.edge(None,None,l,st_+"rounded=0;align=left;",{"sourcePoint":(xs[f],y),"targetPoint":(xs[f],y+20)} )
            d.cells[-1]=d.cells[-1].replace('<mxPoint x="%s" y="%s" as="targetPoint"/>'%(xs[f],y+20),'<mxPoint x="%s" y="%s" as="targetPoint"/><Array as="points"><mxPoint x="%s" y="%s"/><mxPoint x="%s" y="%s"/></Array>'%(xs[f],y+20,xs[f]+40,y,xs[f]+40,y+20))
            y+=44; continue
        d.edge(None,None,l,st_+"verticalAlign=bottom;",{"sourcePoint":(xs[f],y),"targetPoint":(xs[t],y)}); y+=44
    d.save(fn)

seq("Start and ring a timer",
 [("U","User"),("Bar","CommandBar"),("Rec","RecentsStore"),("TC","TimerController"),("S","AppStorage"),("Sch","Scheduler"),("Al","Alarm"),("Au","AudioService")],
 [("U","Bar","types “tea 4m”, Enter","call"),("Bar","Bar","parseDuration → TimerSpec","call"),
  ("U","Au","same gesture: unlock() (session, silent buffer, resume)","call"),
  ("Bar","TC","start(spec): added beside any others (max 4)","call"),("TC","S","re-read, write chronograph.timers","call"),
  ("TC","Sch","one deadline: earliest endsAtMs − now","call"),
  ("TC","Bar","{status: 'started', id}, or 'full' (refused)","ret"),
  ("Bar","Rec","add(spec), only when started","call"),("Rec","S","write chronograph.recents","call"),
  ("note","TC","Sch","One display tick for all timers, only while visible; wake forces a tick and a re-read"),
  ("Sch","TC","deadline fires","ret"),("TC","TC","tickTimers → tea ringing","call"),
  ("TC","S","re-read, write chronograph.timers","call"),("TC","Al","onRingingChange([tea])","call"),
  ("Al","Au","startLoop(sound, volume)","call"),
  ("U","TC","Stop (alert, tile or Esc)","call"),("TC","S","re-read; remove the key if none left","call"),
  ("TC","Al","onRingingChange([])","call"),("Al","Au","stop()","call")],
 "sequence-start-timer.drawio")

seq("Focus view and keep awake (B9, B26)",
 [("U","User"),("TB","TopBar / Shortcut"),("FV","FocusViewStore"),("KA","startKeepAwake"),("WL","WakeLockPort"),("FS","FullscreenPort"),("TC","TimerController")],
 [("U","TB","click Focus view or Alt+Shift+F","call"),("TB","FV","enter()","call"),
  ("FV","KA","notify: on = true (same gesture)","call"),("KA","WL","acquire(), before fullscreen","call"),
  ("FV","FS","request()","call"),("FS","FV","true, or false → in-window view","ret"),
  ("note","FV","FS","Announce “Focus view on”; top bar, command bar and recents hidden"),
  ("U","FV","Esc","call"),("FV","FV","keysInFocusView → leave, never stop","call"),
  ("FV","FS","exit()","call"),("FV","KA","notify: on = false","call"),("KA","WL","release()","call"),
  ("note","TC","TC","Timer keeps running; Esc stops it only outside focus view"),
  ("U","KA","later, in focus view again: tab hidden, then visible","call"),("KA","WL","onWake: acquire() if not held","call")],
 "sequence-focus-view.drawio")

seq("Several timers ring (B16)",
 [("U","User"),("TA","TimesUpAlert"),("TC","TimerController"),("S","AppStorage"),("Al","Alarm"),("Au","AudioService"),("T2","Other tab")],
 [("TC","TC","deadline: rice rings (tea still running)","call"),("TC","S","re-read, write chronograph.timers","call"),
  ("S","T2","storage event: adopt, no write back","ret"),
  ("TC","Al","onRingingChange([rice])","call"),("Al","Au","startLoop","call"),("TC","TA","snapshot: one row, focus on Stop","ret"),
  ("TC","TC","next deadline: tea rings","call"),("TC","Al","onRingingChange([rice, tea])","call"),
  ("note","Al","Au","Loop keeps playing; title “Time's up: 2 timers”"),
  ("TC","TA","row appended below; focus stays; “tea: time's up. 2 timers finished.”","ret"),
  ("U","TA","Stop all","call"),("TA","TC","stopRinging([rice, tea]) (ids shown)","call"),
  ("TC","S","one write; key removed when none left","call"),("TC","Al","onRingingChange([])","call"),("Al","Au","stop()","call")],
 "sequence-several-timers.drawio")

# ---------- Class diagram ----------
c=D("Classes")
CL="swimlane;fontStyle=1;childLayout=stackLayout;horizontal=1;startSize=26;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;marginBottom=0;whiteSpace=wrap;fontSize=12;"
def cls(name,x,y,w,members,fill):
    h=26+len(members)*20+8
    p=c.box(name,x,y,w,h,CL+fill)
    for i,m in enumerate(members):
        c.box(m,0,26+i*20,w,20,"text;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;spacingLeft=6;fontSize=11;whiteSpace=wrap;",parent=p)
    return p
I="fillColor=#d5e8d4;strokeColor=#82b366;"; P="fillColor=#e1d5e7;strokeColor=#9673a6;"; Dm="fillColor=#fff2cc;strokeColor=#d6b656;"; R="fillColor=#dae8fc;strokeColor=#6c8ebf;"
svc=cls("«interface» AppServices",460,20,300,["holds every store and port:","clock, scheduler, visibility","storage: AppStorage","settings, recents, presets","timer: TimerController","audio: AudioService","notifier, device","focusView: FocusViewStore","announce(message)"],R)
tc=cls("«interface» TimerController",20,20,300,["start(spec): started | duplicate | full (max 4)","pause / resume / togglePause / reset / stop(id)","stopRinging(ids), addMinute, dismissMissed(id)","adjust(id, deltaMs), clearLabel(id)","getSnapshot(): TimersSnapshot, subscribe","deps: Clock, Scheduler, AppStorage, newId","onRingingChange(ringing) → Alarm.update"],I)
tv=cls("«interface» TimersSnapshot",20,220,300,["timers: TimerView[] (in start order)","missed: MissedEntry[] (each with id)","refusedStarts, lastDropAtMs","newerVersionOwnsTimers"],Dm)
vw=cls("«interface» TimerView",20,360,300,["id (lower-case UUID)","state: ActiveTimerState","remainingMs, progress (0..1)","lateRing (never persisted)"],Dm)
ts=cls("TimerSet + timerReducer (pure)",20,500,300,["TimerSet: ActiveTimer[] {id, state}, max 4","state: running | paused | ringing","timerReducer(state, event), restoreTimer","addTimer, updateTimer, tickTimers, mergeTimers","restoreTimers, nextDeadline, legacyTimerId","leadTimer, ringingTimers, timerNames"],Dm)
cp=cls("Clock / Scheduler / VisibilitySource",20,680,300,["now()","setTimeout / clearTimeout","onVisible / onWake"],P)
fv=cls("«interface» FocusViewStore",460,240,300,["getSnapshot(): {on, fullscreen}","enter(), leave(): boolean","keysInFocusView(): boolean"],I)
fs=cls("«interface» FullscreenPort",460,400,300,["available(), isActive()","request(): Promise of boolean","exit(), onChange(listener)"],P)
wl=cls("«interface» WakeLockPort (B26)",460,540,300,["available(), isHeld()","acquire(): Promise of boolean","release(): Promise of void"],P)
rs=cls("«interface» RecentsStore",900,20,300,["getSnapshot(): RecentCard[]","add(spec), remove(id)","pin(id), unpin(id), rename(id, label)","canClear(), clear()"],I)
ps=cls("«interface» PresetsStore",900,150,300,["add(spec), edit(id, spec)","remove(id), restoreDefaults()"],I)
ss=cls("«interface» SettingsStore",900,250,300,["getSnapshot(): Settings","update(patch)"],I)
st=cls("«interface» AppStorage",900,370,300,["status: ok | unavailable","read, write, remove, forceRemove","ownedByNewer(key) (B16)","onExternalChange(key, listener)"],P)
cls("«interface» Alarm",1260,270,300,["update(ringing: RingingTimer[])","RingingTimer: {id, timer: TimerSpec}","one loop from first ring to last Stop","replaces ring / silence (B16)"],I)
au=cls("«interface» AudioService",1260,20,300,["getStatus(): locked | ready | unsupported","unlock(), preview(id, volume)","startLoop(id, volume), stop()","setVolume(v), setArmed(armed)"],I)
ses=cls("«interface» AudioSessionPort",1260,170,300,["claim(), release()","policy: on-sound | while-armed"],P)
U="endArrow=open;dashed=1;edgeStyle=orthogonalEdgeStyle;rounded=1;labelBackgroundColor=default;fontStyle=2;"
c.edge(tc,tv,"produces",U+"exitX=0.5;exitY=1;entryX=0.5;entryY=0;")
c.edge(tv,vw,"timers",U+"exitX=0.5;exitY=1;entryX=0.5;entryY=0;")
c.edge(vw,ts,"state",U+"exitX=0.5;exitY=1;entryX=0.5;entryY=0;")
c.edge(tc,cp,"uses",U+"exitX=0;exitY=0.5;entryX=0;entryY=0.5;")
c.edge(fv,fs,"uses",U+"exitX=0.5;exitY=1;entryX=0.5;entryY=0;")
c.edge(fv,wl,"startKeepAwake subscribes",U+"exitX=1;exitY=0.5;entryX=1;entryY=0.5;")
for t in (rs,ps,ss): c.edge(t,st,"",U+"exitX=1;exitY=0.5;entryX=1;entryY=0.5;")
c.edge(au,ses,"uses",U+"exitX=0.5;exitY=1;entryX=0.5;entryY=0;")
c.edge(svc,tc,"",U+"endArrow=diamondThin;endFill=1;startArrow=none;dashed=0;exitX=0;exitY=0.1;entryX=1;entryY=0.1;")
c.edge(svc,rs,"",U+"endArrow=diamondThin;endFill=1;dashed=0;exitX=1;exitY=0.1;entryX=0;entryY=0.1;")
c.edge(svc,fv,"",U+"endArrow=diamondThin;endFill=1;dashed=0;exitX=0.5;exitY=1;entryX=0.5;entryY=0;")
c.save("class-diagram.drawio")
print("ok")
