"""Tests for the standalone reconstruction pipeline; optional dependencies skip cleanly."""
import numpy as np
import pytest

from app.pipeline import Camera, Hull, Mesh, PipelineError, bake_texture_atlas, carve_visual_hull, detect_board_pose, export_mesh_glb, extract_silhouette, extract_surface, project_vertex_colors


def camera(w=32, h=24, t=(0., 0., 4.)):
    return Camera(np.array([[20.,0,w/2],[0,20.,h/2],[0,0,1.]]), np.eye(3), np.array(t), w, h)


def test_camera_contract_rejects_invalid_intrinsics():
    with pytest.raises(PipelineError):
        Camera(np.eye(2), np.eye(3), np.zeros(3), 10, 10)


def test_synthetic_all_foreground_views_produce_bounded_hull():
    cams=[camera(),camera(t=(.1,0.,4.))]
    masks=[np.ones((24,32),np.uint8) for _ in cams]
    result=carve_visual_hull(cams,masks,((-1,-1,0),(1,1,2)),resolution=8,max_voxels=512)
    assert result.occupied.shape==(8,8,8)
    assert result.occupied.any()
    assert result.occupied.all()
    assert result.voxel_size==pytest.approx(.25)


def test_visual_hull_carves_out_pixels_outside_mask():
    cams=[camera(),camera(t=(.1,0.,4.))]
    masks=[np.zeros((24,32),np.uint8) for _ in cams]
    masks[0][10:14,14:18]=1
    masks[1][10:14,14:18]=1
    result=carve_visual_hull(cams,masks,((-1,-1,0),(1,1,2)),resolution=12,max_voxels=1728)
    assert result.occupied.any()
    assert result.occupied.sum()<12**3


def test_resolution_bound_checked_before_grid_allocation():
    with pytest.raises(PipelineError,match="max_voxels"):
        carve_visual_hull([camera(),camera()],[np.ones((24,32))]*2,((-1,-1,0),(1,1,2)),resolution=100,max_voxels=1000)


def test_mask_dimension_mismatch_rejected():
    with pytest.raises(PipelineError,match="match its camera"):
        carve_visual_hull([camera(),camera()],[np.ones((2,2)),np.ones((24,32))],((-1,-1,0),(1,1,2)),resolution=4)


def test_missing_markers_never_return_fake_pose():
    cv2=pytest.importorskip("cv2")
    if not hasattr(cv2,"aruco"):
        pytest.skip("opencv-contrib ArUco module unavailable")
    with pytest.raises(PipelineError,match="No board markers"):
        detect_board_pose(np.full((200,200,3),255,np.uint8),40.)


def test_markerless_photo_relief_fallback_exports_a_glb_from_any_view(tmp_path):
    pytest.importorskip("cv2")
    trimesh=pytest.importorskip("trimesh")
    from app.pipeline.runner import _export_photo_relief

    photos=[np.full((40,60,3),[10,80,240],dtype=np.uint8)]
    path=tmp_path/"photo-relief.glb"
    _export_photo_relief(photos,path)
    loaded=trimesh.load(path,force="mesh",process=False)
    assert path.read_bytes().startswith(b"glTF")
    assert len(loaded.vertices)>1000
    assert len(loaded.faces)>1000


def test_silhouette_requires_explicit_input_or_fallback():
    cv2=pytest.importorskip("cv2")
    with pytest.raises(PipelineError,match="Provide background"):
        extract_silhouette(np.zeros((20,20,3),np.uint8))


def test_background_difference_synthetic_foreground():
    pytest.importorskip("cv2")
    bg=np.zeros((32,32,3),np.uint8)
    image=bg.copy(); image[10:20,12:18]=255
    result=extract_silhouette(image,background=bg,threshold=10,min_area=1)
    assert result.method=="background_difference"
    assert result.mask.sum()==60


def test_glb_export_converts_board_z_up_to_gltf_y_up(tmp_path):
    trimesh=pytest.importorskip("trimesh")
    vertices=np.array([[0,0,0],[2,0,0],[0,4,0],[0,0,6]],dtype=np.float32)
    faces=np.array([[0,1,2],[0,3,1],[0,2,3],[1,3,2]],dtype=np.int32)
    mesh=Mesh(vertices,faces,np.zeros_like(vertices),np.full((4,3),127,dtype=np.uint8))
    path=export_mesh_glb(mesh,tmp_path/"axis-test.glb")
    loaded=trimesh.load(path,force="mesh",process=False)
    assert loaded.extents==pytest.approx([2,6,4])


def test_marching_cubes_extracts_surface_from_bounded_synthetic_hull():
    occupied=np.zeros((12,12,12),dtype=bool)
    occupied[3:9,3:9,3:9]=True
    hull=Hull(occupied,np.zeros(3),1/6,((0,0,0),(2,2,2)))
    mesh=extract_surface(hull,smoothing_iterations=1)
    assert mesh.vertices.ndim==2 and mesh.vertices.shape[1]==3
    assert mesh.faces.ndim==2 and mesh.faces.shape[1]==3
    assert np.isfinite(mesh.normals).all()


def test_color_projection_samples_front_facing_camera_pixels():
    cam=camera()
    mesh=Mesh(np.array([[0.,0.,0.],[.1,0.,0.]]),np.array([[0,1,0]]),np.array([[0.,0.,-1.],[0.,0.,-1.]]))
    image=np.zeros((cam.height,cam.width,3),dtype=np.uint8)
    image[:]=[0,0,255]
    colors=project_vertex_colors(mesh,[cam],[image])
    assert colors.tolist()==[[255,0,0],[255,0,0]]


def test_uv_atlas_bakes_photo_pixels_and_exports_textured_glb(tmp_path):
    trimesh=pytest.importorskip("trimesh")
    cam=camera()
    vertices=np.array([[-.2,-.2,0.],[.2,-.2,0.],[0.,.2,0.]])
    faces=np.array([[0,1,2]])
    mesh=Mesh(vertices,faces,np.tile([0.,0.,-1.],(3,1)))
    image=np.zeros((cam.height,cam.width,3),dtype=np.uint8); image[:]=[0,0,255]
    mesh.uv,mesh.texture=bake_texture_atlas(mesh,[cam],[image],tile_size=16)
    assert mesh.uv.shape==(3,2)
    assert mesh.texture.shape==(16,16,3)
    assert np.any(np.all(mesh.texture==[255,0,0],axis=2))
    path=export_mesh_glb(mesh,tmp_path/"textured.glb")
    loaded=trimesh.load(path,force="mesh",process=False)
    assert loaded.visual.kind=="texture"
    assert loaded.visual.material.baseColorTexture is not None
