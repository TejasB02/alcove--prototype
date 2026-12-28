"""Photograph a piece in a soft studio light, on a transparent background with its own shadow.

Run by src/photo.mjs:
  blender --background --factory-startup --python photo.py -- <model file> <output png>
"""
import sys
from math import radians, tan
from pathlib import Path

import bpy
from mathutils import Vector

source, out = (Path(a) for a in sys.argv[sys.argv.index("--") + 1 :])
WIDTH, HEIGHT = 960, 720
# From the front, a little to one side and above. Pieces face -Y in Blender.
VIEW = Vector((0.62, -1.0, 0.5)).normalized()

IMPORTERS = {
    ".glb": bpy.ops.import_scene.gltf,
    ".gltf": bpy.ops.import_scene.gltf,
    ".fbx": bpy.ops.import_scene.fbx,
    ".obj": bpy.ops.wm.obj_import,
}
if source.suffix.lower() == ".blend":
    bpy.ops.wm.open_mainfile(filepath=str(source))
    for extra in [o for o in bpy.data.objects if o.type in {"LIGHT", "CAMERA"}]:
        bpy.data.objects.remove(extra)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    IMPORTERS[source.suffix.lower()](filepath=str(source))

scene = bpy.context.scene
bpy.context.view_layer.update()
corners = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == "MESH" for c in o.bound_box]
low = Vector(min(c[i] for c in corners) for i in range(3))
high = Vector(max(c[i] for c in corners) for i in range(3))
middle = (low + high) / 2
reach = (high - low).length


def look_at(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()


def softbox(direction, size, power):
    light = bpy.data.lights.new("softbox", "AREA")
    light.size = size * reach
    light.energy = power * reach * reach
    obj = bpy.data.objects.new("softbox", light)
    obj.location = middle + Vector(direction).normalized() * reach * 2
    scene.collection.objects.link(obj)
    look_at(obj, middle)


softbox((-1.0, -0.8, 1.3), 1.4, 95)
softbox((1.4, -0.6, 0.7), 1.8, 32)
softbox((0.2, 1.0, 1.4), 1.2, 40)
scene.world = bpy.data.worlds.new("studio")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (1, 0.98, 0.95, 1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.55

bpy.ops.mesh.primitive_plane_add(size=reach * 12, location=(middle.x, middle.y, low.z))
bpy.context.object.is_shadow_catcher = True

camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.angle = radians(24)
scene.collection.objects.link(camera)
scene.camera = camera
scene.render.resolution_x, scene.render.resolution_y = WIDTH, HEIGHT
camera.location = middle + VIEW * reach * 3
look_at(camera, middle)
bpy.context.view_layer.update()

# Move back until every corner is in the picture, with some air round it.
axes = camera.matrix_world.to_3x3()
right, up = axes @ Vector((1, 0, 0)), axes @ Vector((0, 1, 0))
across = camera.data.angle_x / 2
sideways, upright = tan(across), tan(across) * HEIGHT / WIDTH
distance = max(
    max(abs((c - middle).dot(right)) / sideways, abs((c - middle).dot(up)) / upright) + (c - middle).dot(VIEW)
    for c in (Vector((x, y, z)) for x in (low.x, high.x) for y in (low.y, high.y) for z in (low.z, high.z))
)
camera.location = middle + VIEW * distance * 1.1

scene.render.engine = "CYCLES"
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = str(out)
bpy.ops.render.render(write_still=True)
