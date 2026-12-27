"""Make a stand-in sofa so the pipeline can run before real maker files arrive.

  blender --background --factory-startup --python make_sample_sofa.py -- <output.glb>
"""
import sys

import bpy

output = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
fabric = bpy.data.materials.new("fabric")
fabric.use_nodes = True
fabric.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.16, 0.13, 1)

# name, centre (x, y, z), size (x, y, z), in metres; Blender's -y becomes the front
PARTS = [
    ("base", (0, 0, 0.21), (2.1, 0.9, 0.42)),
    ("back", (0, 0.34, 0.61), (2.1, 0.22, 0.42)),
    ("arm_left", (-0.95, 0, 0.42), (0.2, 0.9, 0.42)),
    ("arm_right", (0.95, 0, 0.42), (0.2, 0.9, 0.42)),
    ("cushion_left", (-0.425, -0.1, 0.49), (0.84, 0.66, 0.18)),
    ("cushion_right", (0.425, -0.1, 0.49), (0.84, 0.66, 0.18)),
]
for name, centre, size in PARTS:
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
    part = bpy.context.object
    part.name = name
    part.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = part.modifiers.new("bevel", "BEVEL")
    bevel.width = 0.04
    bevel.segments = 12
    bpy.ops.object.shade_smooth()
    part.data.materials.append(fabric)

bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_apply=True)
