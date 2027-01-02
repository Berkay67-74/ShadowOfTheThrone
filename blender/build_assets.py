"""
Procedural low-poly assets for Shadow of the Throne — run headless:
  blender --background --python blender/build_assets.py
"""
import bpy # type: ignore
import math
import os
from mathutils import Vector # type: ignore

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models")
os.makedirs(OUT, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"


def mat(name: str, color, metallic=0.0, roughness=0.85):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return m


def link(obj, material):
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)


def export_glb(root: bpy.types.Object, filename: str):
    bpy.ops.object.select_all(action="DESELECT")
    to_export: list[bpy.types.Object] = [root]
    to_export.extend(list(root.children_recursive))
    has_mesh = False
    for o in to_export:
        o.select_set(True)
        if o.type == "MESH":
            has_mesh = True
    bpy.context.view_layer.objects.active = root
    if not has_mesh:
        raise RuntimeError(f"No MESH under {root.name} — export aborted")
    path = os.path.join(OUT, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_animations=False,
    )
    size = os.path.getsize(path)
    print(f"Exported {path} ({size} bytes)")
    if size < 800:
        raise RuntimeError(f"GLB too small, likely empty: {path}")


def build_player():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.28, location=(0, 0, 1.45))
    head = bpy.context.active_object
    head.name = "player_head"
    link(head, mat("player_skin", (0.83, 0.65, 0.45)))

    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.35, depth=0.9, location=(0, 0, 0.85))
    body = bpy.context.active_object
    body.name = "player_body"
    link(body, mat("player_armor", (0.29, 0.44, 0.65)))

    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.55, depth=0.7, location=(0, -0.1, 0.95))
    cloak = bpy.context.active_object
    cloak.rotation_euler.x = math.radians(12)
    cloak.name = "player_cloak"
    link(cloak, mat("player_cloak", (0.17, 0.09, 0.06)))

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.45, 0.2, 1.0))
    blade = bpy.context.active_object
    blade.scale = (0.08, 0.12, 0.6)
    blade.rotation_euler.z = math.radians(-25)
    blade.name = "player_weapon"
    link(blade, mat("player_blade", (0.72, 0.77, 0.82), metallic=0.5, roughness=0.35))

    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 0))
    root = bpy.context.active_object
    root.name = "player_mesh_root"
    for o in [body, cloak, head, blade]:
        o.parent = root

    return root


def build_thrall():
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 0))
    root = bpy.context.active_object
    root.name = "enemy_thrall"

    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.32, depth=1.0, location=(0, 0, 0.5))
    body = bpy.context.active_object
    link(body, mat("thrall_body", (0.36, 0.25, 0.2)))

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.25, location=(0, 0, 1.15))
    skull = bpy.context.active_object
    link(skull, mat("thrall_skull", (0.55, 0.45, 0.33)))

    for o in [body, skull]:
        o.parent = root
    return root


def build_knight():
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 0))
    root = bpy.context.active_object
    root.name = "enemy_knight"

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.65))
    body = bpy.context.active_object
    body.scale = (0.7, 0.5, 1.1)
    link(body, mat("knight_armor", (0.24, 0.24, 0.24), metallic=0.4))

    bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.35, depth=0.4, location=(0, 0, 1.35))
    helm = bpy.context.active_object
    link(helm, mat("knight_helm", (0.42, 0.42, 0.42), metallic=0.35))

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.5, 0, 0.9))
    axe = bpy.context.active_object
    axe.scale = (0.5, 0.15, 0.08)
    link(axe, mat("knight_axe", (0.29, 0.22, 0.16)))

    for o in [body, helm, axe]:
        o.parent = root
    return root


def build_throne():
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 0))
    root = bpy.context.active_object
    root.name = "throne_prop"

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.5))
    seat = bpy.context.active_object
    seat.scale = (2, 1.2, 2.5)
    link(seat, mat("throne_seat", (0.16, 0.12, 0.19)))

    bpy.ops.mesh.primitive_torus_add(major_radius=0.6, minor_radius=0.15, location=(0, 0, 3.2))
    crown = bpy.context.active_object
    crown.rotation_euler.x = math.radians(90)
    link(crown, mat("throne_crown", (0.79, 0.64, 0.15), metallic=0.7, roughness=0.25))

    for o in [seat, crown]:
        o.parent = root
    return root


def build_prop(kind: str):
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 0))
    root = bpy.context.active_object
    root.name = f"prop_{kind}"

    if kind == "rock":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.5, location=(0, 0, 0.25))
        m = bpy.context.active_object
        link(m, mat("rock", (0.35, 0.35, 0.35)))
        m.parent = root
    elif kind == "barrel":
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.36, depth=0.7, location=(0, 0, 0.35))
        m = bpy.context.active_object
        link(m, mat("barrel", (0.42, 0.27, 0.14)))
        m.parent = root
    elif kind == "torch":
        bpy.ops.mesh.primitive_cylinder_add(vertices=4, radius=0.05, depth=0.8, location=(0, 0, 0.4))
        pole = bpy.context.active_object
        link(pole, mat("torch_pole", (0.24, 0.16, 0.09)))
        bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.12, depth=0.25, location=(0, 0, 0.9))
        flame = bpy.context.active_object
        link(flame, mat("torch_flame", (1.0, 0.53, 0.2)))
        pole.parent = root
        flame.parent = root
    elif kind == "ruin":
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.3))
        block = bpy.context.active_object
        block.scale = (1.2, 1.0, 0.6)
        link(block, mat("ruin_a", (0.42, 0.4, 0.38)))
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0.5, 0, 0.7))
        pillar = bpy.context.active_object
        pillar.scale = (0.35, 0.35, 1.4)
        link(pillar, mat("ruin_b", (0.48, 0.45, 0.43)))
        block.parent = root
        pillar.parent = root

    return root


def main():
    builders = [
        ("player.glb", build_player),
        ("enemy_thrall.glb", build_thrall),
        ("enemy_knight.glb", build_knight),
        ("throne.glb", build_throne),
        ("prop_rock.glb", lambda: build_prop("rock")),
        ("prop_barrel.glb", lambda: build_prop("barrel")),
        ("prop_torch.glb", lambda: build_prop("torch")),
        ("prop_ruin.glb", lambda: build_prop("ruin")),
    ]
    for fname, fn in builders:
        reset_scene()
        root = fn()
        export_glb(root, fname)


if __name__ == "__main__":
    main()