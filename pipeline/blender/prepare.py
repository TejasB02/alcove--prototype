"""Turn a maker's file into a master GLB (web, Android) and USDZ (iOS).

Run by src/build-model.mjs:
  blender --background --factory-startup --python prepare.py -- <input> <output folder>
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

source, out = (Path(a) for a in sys.argv[sys.argv.index("--") + 1 :])
out.mkdir(parents=True, exist_ok=True)

IMPORTERS = {
    ".glb": bpy.ops.import_scene.gltf,
    ".gltf": bpy.ops.import_scene.gltf,
    ".fbx": bpy.ops.import_scene.fbx,
    ".obj": bpy.ops.wm.obj_import,
}

if source.suffix.lower() == ".blend":
    bpy.ops.wm.open_mainfile(filepath=str(source))
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    IMPORTERS[source.suffix.lower()](filepath=str(source))

# Stand the piece on the floor, centred on the origin, so placement is simple.
bpy.context.view_layer.update()
corners = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == "MESH" for c in o.bound_box]
low = Vector(min(c[i] for c in corners) for i in range(3))
high = Vector(max(c[i] for c in corners) for i in range(3))
shift = Vector((-(low.x + high.x) / 2, -(low.y + high.y) / 2, -low.z))
for obj in bpy.data.objects:
    if obj.parent is None:
        obj.matrix_world.translation += shift

bpy.ops.export_scene.gltf(filepath=str(out / "master.glb"), export_format="GLB", export_apply=True)
bpy.ops.wm.usd_export(filepath=str(out / "model.usdz"))
