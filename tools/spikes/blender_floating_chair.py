"""Prova usa e getta per l'ADR-011: il caso "sedia sospesa" in Blender headless.

Uso: python -m venv .venv, pip install bpy, poi python tools/spikes/blender_floating_chair.py
Richiede circa 1 GB di spazio. Non fa parte dell'engine e non viene mantenuta.
Contiene anche un'implementazione dell'hash indipendente da quella TypeScript.
"""
import time,sys; t0=time.perf_counter()
import bpy,json,hashlib,math,os,tempfile
from mathutils import Vector
import bmesh
print('avvio import bpy: %.2f s'%(time.perf_counter()-t0),'| versione',bpy.app.version_string)
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','examples','')
OUT=tempfile.gettempdir()
scene=json.load(open(R+'floating_chair.scene.json')); delta=json.load(open(R+'lower_chair.delta.json'))
# hash: implementazione Python indipendente (contratti 1.2)
def q(x):
    v=math.floor(x*1e6+0.5)/1e6; return 0 if v==0 else v
def num(x):
    x=q(x); return str(int(x)) if x==int(x) else repr(x)
def canon(v):
    if isinstance(v,bool) or v is None or isinstance(v,str): return json.dumps(v,ensure_ascii=False)
    if isinstance(v,(int,float)): return num(v)
    if isinstance(v,list): return '['+','.join(map(canon,v))+']'
    return '{'+','.join(json.dumps(k)+':'+canon(v[k]) for k in sorted(v))+'}'
def state_hash(s):
    b=lambda a:sorted(a,key=lambda e:e['id'])
    return 'sha256:'+hashlib.sha256(canon({'schema_version':s['schema_version'],'seed':s['seed'],'bounds':s['bounds'],'environment':s['environment'],'materials':b(s['materials']),'entities':b(s['entities']),'lights':b(s['lights']),'cameras':b(s['cameras'])}).encode()).hexdigest()
print('hash base uguale a TypeScript:',state_hash(scene)==delta['base_state_hash'])
Y2Z=lambda p:Vector((p[0],-p[2],p[1]))
def build(s):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for e in s['entities']:
        me=bpy.data.meshes.new(e['id']); bm=bmesh.new()
        if e['mesh']['primitive']=='cube': bmesh.ops.create_cube(bm,size=1)
        else: bmesh.ops.create_grid(bm,x_segments=1,y_segments=1,size=.5)
        bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(e['id'],me); bpy.context.collection.objects.link(o)
        sx,sy,sz=e['transform']['scale']; o.scale=(sx,sz,sy); o.location=Y2Z(e['transform']['position'])
        m=next(m for m in s['materials'] if m['id']==e['material_id']); mat=bpy.data.materials.new(m['id']); mat.diffuse_color=(*m['base_color'],1); mat.use_nodes=True
        b=mat.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value=(*m['base_color'],1); me.materials.append(mat); o.pass_index=len(bpy.data.objects)
    c=s['cameras'][0]; cd=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cd); bpy.context.collection.objects.link(co); cd.angle=math.radians(c['fov_y_deg']); co.location=Y2Z(c['position']); co.rotation_euler=(Y2Z(c['target'])-co.location).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=co
    l=bpy.data.lights.new('sun','SUN'); l.energy=2; lo=bpy.data.objects.new('sun',l); bpy.context.collection.objects.link(lo); lo.rotation_euler=Y2Z(s['lights'][0]['direction']).to_track_quat('-Z','Y').to_euler(); bpy.context.view_layer.update()
def gap(a,b):
    dg=bpy.context.evaluated_depsgraph_get(); A,B=bpy.data.objects[a],bpy.data.objects[b]; best=None; inv=B.matrix_world.inverted()
    for v in A.data.vertices:
        p=A.matrix_world@v.co; ok,loc,_,_=B.ray_cast(inv@p,(inv.to_3x3()@Vector((0,0,-1))).normalized())
        if ok:
            d=(p-B.matrix_world@loc).length; best=d if best is None else min(best,d)
    return best
t=time.perf_counter(); build(scene); print('costruzione scena: %.0f ms'%((time.perf_counter()-t)*1e3)); print('distanza sedia-pavimento:',gap('chair_01','floor_01'))
for o in delta['operations']: next(e for e in scene['entities'] if e['id']==o['entity_id'])['transform']['position']['xyz'.index(o['axis'])]+=o['value']
print('hash finale uguale a TypeScript:',state_hash(scene)=='sha256:206065beaf3fcd676fc977e91db99fe861d1c1428bc2846b77f399e8ed127f6e')
build(scene); print('distanza dopo il delta:',gap('chair_01','floor_01'))
r=bpy.context.scene; r.render.resolution_x=r.render.resolution_y=512; r.render.image_settings.file_format='PNG'
r.render.engine='CYCLES'; r.cycles.device='CPU'; r.cycles.samples=16; r.cycles.seed=42; r.cycles.use_denoising=False
hs=[]
for i in range(2):
    r.render.filepath=os.path.join(OUT,f'dreamforge_blender_{i}.png'); t=time.perf_counter(); bpy.ops.render.render(write_still=True); dt=time.perf_counter()-t
    im=bpy.data.images.load(r.render.filepath); hs.append(hashlib.sha256(bytes(bytearray(int(x*255+.5) for x in im.pixels[:]))).hexdigest()[:16]); print('render Cycles CPU 512x512, 16 campioni: %.2f s'%dt)
print('pixel identici tra due render:',hs[0]==hs[1])
