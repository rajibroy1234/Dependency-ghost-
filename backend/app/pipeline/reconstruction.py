"""Classical, non-AI multi-view reconstruction primitives.

Camera extrinsics use OpenCV's world-to-camera convention: X_cam = R X_world + t.
Intrinsic fallback in ``detect_board_pose`` assumes square pixels, zero skew/distortion,
and focal length equal to the larger image dimension. Such a pose is approximate.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional, Sequence
import math

import numpy as np


class PipelineError(ValueError):
    """Invalid input or an explicitly unsupported pipeline result."""


@dataclass(frozen=True)
class Camera:
    K: np.ndarray
    R: np.ndarray
    t: np.ndarray
    width: int
    height: int
    def __post_init__(self):
        K, R, t = np.asarray(self.K, float), np.asarray(self.R, float), np.asarray(self.t, float).reshape(-1)
        if K.shape != (3,3) or R.shape != (3,3) or t.shape != (3,) or self.width <= 0 or self.height <= 0:
            raise PipelineError("Camera requires K/R 3x3, t length 3, and positive image dimensions")
        if not np.isfinite(K).all() or not np.isfinite(R).all() or not np.isfinite(t).all() or K[0,0] <= 0 or K[1,1] <= 0:
            raise PipelineError("Camera parameters must be finite with positive focal lengths")
        for name, val in (("K",K),("R",R),("t",t)):
            val.setflags(write=False); object.__setattr__(self,name,val)


@dataclass
class PoseResult:
    camera: Camera
    marker_ids: tuple[int, ...]
    reprojection_error_px: float
    diagnostics: list[str] = field(default_factory=list)


@dataclass
class SegmentationResult:
    mask: np.ndarray
    method: str
    diagnostics: list[str] = field(default_factory=list)


def _cv2(aruco=False):
    try:
        import cv2
    except ImportError as exc:
        raise RuntimeError("OpenCV is optional; install opencv-contrib-python for this operation") from exc
    if aruco and not hasattr(cv2, "aruco"):
        raise RuntimeError("OpenCV ArUco module is unavailable; install opencv-contrib-python")
    return cv2


def generate_marker_board_pdf(output_path: str | Path, *, marker_mm: float = 40., gap_mm: float = 10., margin_mm: float = 8., page_mm: tuple[float,float] = (210.,297.), pixels: int = 800) -> Path:
    """Write a printable 4x4 DICT_4X4_50 marker board (IDs 0..15) to PDF.

    Marker side and gaps are physical millimetres; preserve 100% print scale.
    Requires opencv-contrib-python and reportlab. White paper surrounds each marker.
    """
    if min(marker_mm,gap_mm,margin_mm) <= 0 or pixels < 100: raise PipelineError("Board dimensions must be positive; pixels must be >=100")
    page_w,page_h=page_mm
    board=4*marker_mm+3*gap_mm
    if board+2*margin_mm > min(page_w,page_h): raise PipelineError("Board does not fit page with requested margin")
    cv2=_cv2(True)
    from reportlab.pdfgen import canvas
    from reportlab.lib.units import mm
    from reportlab.lib.utils import ImageReader
    import io
    aruco=cv2.aruco; dictionary=aruco.getPredefinedDictionary(aruco.DICT_4X4_50)
    out=Path(output_path); out.parent.mkdir(parents=True,exist_ok=True)
    c=canvas.Canvas(str(out), pagesize=(page_w*mm,page_h*mm))
    for ident in range(16):
        try: img=aruco.generateImageMarker(dictionary,ident,pixels)
        except AttributeError: img=aruco.drawMarker(dictionary,ident,pixels)
        ok,data=cv2.imencode('.png',img)
        if not ok: raise RuntimeError("Could not encode marker image")
        row,col=divmod(ident,4)
        x=margin_mm*mm+col*(marker_mm+gap_mm)*mm
        y=(page_h-margin_mm-marker_mm-row*(marker_mm+gap_mm))*mm
        c.drawImage(ImageReader(io.BytesIO(data.tobytes())),x,y,width=marker_mm*mm,height=marker_mm*mm)
        c.setFont("Helvetica",7); c.drawCentredString(x+marker_mm*mm/2,y-3*mm,str(ident))
    c.setFont("Helvetica",8); c.drawString(margin_mm*mm,5*mm,"4x4 ArUco board | IDs 0-15 | print at 100% scale")
    c.showPage(); c.save(); return out


def detect_board_pose(image: np.ndarray, marker_mm: float, *, K: Optional[np.ndarray] = None, distortion: Optional[np.ndarray] = None, min_markers: int = 2, max_reprojection_error_px: float = 3.) -> PoseResult:
    """Detect board markers and estimate board-to-camera pose with solvePnP.

    Board origin is its top-left outer marker corner. Each marker is marker_mm square,
    with marker_mm/4 inter-marker gaps (the default PDF generator's 10 mm gap for
    40 mm markers). Marker IDs map row-major onto 4x4 positions.
    Missing detections, duplicate IDs, too few markers, degenerate PnP and excessive
    reprojection error raise PipelineError; no fabricated pose is returned.
    """
    cv2=_cv2(True)
    im=np.asarray(image)
    if im.ndim not in (2,3) or im.shape[0]<2 or im.shape[1]<2 or marker_mm<=0: raise PipelineError("Expected non-empty image and positive marker_mm")
    h,w=im.shape[:2]
    if K is None:
        f=float(max(w,h)); K=np.array([[f,0,w/2],[0,f,h/2],[0,0,1]],float)
        diag=[f"Approximate intrinsics: fx=fy=max(width,height)={f:g}px; principal point at image center; zero skew and distortion assumed"]
    else:
        K=np.asarray(K,float); diag=[]
        if K.shape!=(3,3) or not np.isfinite(K).all() or min(K[0,0],K[1,1])<=0: raise PipelineError("K must be finite 3x3 with positive focal lengths")
    d=np.zeros(5) if distortion is None else np.asarray(distortion,float)
    aruco=cv2.aruco; dictionary=aruco.getPredefinedDictionary(aruco.DICT_4X4_50)
    gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY) if im.ndim==3 else im
    try:
        corners,ids,_=aruco.ArucoDetector(dictionary).detectMarkers(gray)
    except AttributeError:
        corners,ids,_=aruco.detectMarkers(gray,dictionary)
    if ids is None or len(ids)==0: raise PipelineError("No board markers detected")
    ids=np.asarray(ids).reshape(-1).astype(int)
    if len(set(ids.tolist()))!=len(ids): raise PipelineError("Ambiguous duplicate marker IDs detected")
    if np.any((ids<0)|(ids>=16)): raise PipelineError("Detected marker ID is outside board IDs 0..15")
    if len(ids)<min_markers: raise PipelineError(f"Need at least {min_markers} markers; detected {len(ids)}")
    step=marker_mm*1.25
    obj=[]; imgpts=[]
    for ident, quad in zip(ids,corners):
        row,col=divmod(int(ident),4); x=col*step; y=row*step
        obj.extend([[x,y,0],[x+marker_mm,y,0],[x+marker_mm,y+marker_mm,0],[x,y+marker_mm,0]])
        imgpts.extend(np.asarray(quad).reshape(4,2))
    obj=np.asarray(obj,np.float32); imgpts=np.asarray(imgpts,np.float32)
    result=cv2.solvePnP(obj,imgpts,K,d,flags=cv2.SOLVEPNP_ITERATIVE)
    if not result[0]: raise PipelineError("solvePnP failed; camera pose is unavailable")
    ok,rvec,tvec=result[:3]
    projected,_=cv2.projectPoints(obj,rvec,tvec,K,d)
    err=float(np.sqrt(np.mean(np.sum((projected.reshape(-1,2)-imgpts)**2,axis=1))))
    if not np.isfinite(err) or err>max_reprojection_error_px: raise PipelineError(f"Pose reprojection error {err:.2f}px exceeds limit {max_reprojection_error_px:.2f}px")
    R,_=cv2.Rodrigues(rvec)
    return PoseResult(Camera(K,R,tvec.reshape(3),w,h),tuple(map(int,ids)),err,diag)


def extract_silhouette(image: np.ndarray, *, background: Optional[np.ndarray]=None, foreground_rect: Optional[tuple[int,int,int,int]]=None, threshold: int=24, min_area: int=64, fallback: str="raise") -> SegmentationResult:
    """Classical background-difference silhouette; optional Otsu fallback.

    A supplied background uses per-pixel max-channel absolute difference and the
    explicit threshold. Otherwise foreground_rect seeds GrabCut when available.
    ``fallback='otsu'`` provides a documented global-threshold fallback; ``raise``
    is the default. Returned mask is bool and diagnostics identify the method.
    """
    cv2=_cv2(); im=np.asarray(image)
    if im.ndim not in (2,3) or im.shape[0]<2 or im.shape[1]<2: raise PipelineError("image must be a non-empty grayscale or color array")
    gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY) if im.ndim==3 else im.astype(np.uint8)
    diagnostics=[]
    if background is not None:
        bg=np.asarray(background)
        if bg.shape!=im.shape: raise PipelineError("background shape must match image")
        delta=np.max(np.abs(im.astype(np.int16)-bg.astype(np.int16)),axis=2) if im.ndim==3 else np.abs(gray.astype(np.int16)-bg.astype(np.int16))
        mask=delta>=threshold; method="background_difference"
    elif foreground_rect is not None:
        x,y,w,h=map(int,foreground_rect)
        if w<=0 or h<=0 or x<0 or y<0 or x+w>im.shape[1] or y+h>im.shape[0]: raise PipelineError("foreground_rect must lie inside image")
        gc=np.zeros(gray.shape,np.uint8); gc[y:y+h,x:x+w]=cv2.GC_PR_FGD
        gc[:y,:]=gc[y+h:,:]=cv2.GC_BGD; gc[:,:x]=cv2.GC_BGD; gc[:,x+w:]=cv2.GC_BGD
        try:
            bgr=cv2.cvtColor(im,cv2.COLOR_GRAY2BGR) if im.ndim==2 else im
            cv2.grabCut(bgr,gc,None,None,None,5,cv2.GC_INIT_WITH_MASK)
            mask=(gc==cv2.GC_FGD)|(gc==cv2.GC_PR_FGD); method="grabcut_rectangle"
        except cv2.error as e:
            if fallback!="otsu": raise PipelineError(f"GrabCut failed: {e}")
            _,m=cv2.threshold(gray,0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU); mask=m>0
            method="otsu_fallback"; diagnostics.append("GrabCut failed; used global Otsu threshold, polarity may be wrong")
    elif fallback=="otsu":
        _,m=cv2.threshold(gray,0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU); mask=m>0; method="otsu"
        diagnostics.append("No background or rectangle supplied; global Otsu can select the wrong polarity")
    else: raise PipelineError("Provide background or foreground_rect; set fallback='otsu' to request global Otsu")
    if min_area>0:
        n,labels,stats,_=cv2.connectedComponentsWithStats(mask.astype(np.uint8),8)
        mask=np.isin(labels,[i for i in range(1,n) if stats[i,cv2.CC_STAT_AREA]>=min_area])
    if not mask.any(): diagnostics.append("Segmentation is empty after filtering")
    return SegmentationResult(mask.astype(bool),method,diagnostics)


@dataclass
class Hull:
    occupied: np.ndarray
    origin: np.ndarray
    voxel_size: float
    bounds: tuple[tuple[float,float,float],tuple[float,float,float]]
    diagnostics: list[str] = field(default_factory=list)


def carve_visual_hull(cameras: Sequence[Camera], masks: Sequence[np.ndarray], bounds: tuple[Sequence[float],Sequence[float]], *, resolution: int=64, max_voxels: int=2_000_000) -> Hull:
    """Carve an axis-aligned coarse visual hull using silhouette masks and K[R|t].

    Every mask must match its camera dimensions. Resolution is the per-axis count;
    the cubic grid is bounded by max_voxels before allocation. Silhouettes are
    binary; camera calibration and common world coordinates are caller-owned.
    """
    if len(cameras)<2 or len(cameras)!=len(masks): raise PipelineError("At least two paired calibrated cameras and masks are required")
    if resolution<2 or max_voxels<8 or resolution**3>max_voxels: raise PipelineError("resolution must be >=2 and resolution^3 <= max_voxels")
    lo,hi=np.asarray(bounds[0],float),np.asarray(bounds[1],float)
    if lo.shape!=(3,) or hi.shape!=(3,) or not np.isfinite([*lo,*hi]).all() or np.any(hi<=lo): raise PipelineError("bounds must contain finite 3D min/max with max > min")
    for c,m in zip(cameras,masks):
        a=np.asarray(m)
        if a.shape!=(c.height,c.width): raise PipelineError("Each 2D mask must match its camera dimensions")
    step=(hi-lo)/resolution
    axes=[lo[i]+(np.arange(resolution)+.5)*step[i] for i in range(3)]
    xx,yy,zz=np.meshgrid(*axes,indexing='ij'); points=np.column_stack([xx.ravel(),yy.ravel(),zz.ravel()])
    keep=np.ones(len(points),bool)
    for c,m in zip(cameras,masks):
        q=(c.R@points.T+c.t[:,None]); z=q[2]
        uv=c.K@q; u=np.rint(uv[0]/np.where(abs(z)>1e-12,z,1)).astype(int); v=np.rint(uv[1]/np.where(abs(z)>1e-12,z,1)).astype(int)
        valid=(z>1e-8)&(u>=0)&(u<c.width)&(v>=0)&(v<c.height)
        inside=np.zeros(len(points),bool); ids=np.flatnonzero(valid)
        # Avoid indexing outside the image and normalize any nonzero mask value to foreground.
        mask=np.asarray(m)>0; inside[ids]=mask[v[ids],u[ids]]
        keep &= inside
    return Hull(keep.reshape((resolution,)*3),lo.copy(),float(np.min(step)),(tuple(lo),tuple(hi)),[f"Grid contains {resolution**3} cell centers; voxel dimensions are {tuple(step)}"])


@dataclass
class Mesh:
    vertices: np.ndarray
    faces: np.ndarray
    normals: np.ndarray
    colors: Optional[np.ndarray]=None
    uv: Optional[np.ndarray]=None
    texture: Optional[np.ndarray]=None


def extract_surface(hull: Hull, *, smoothing_iterations: int=0) -> Mesh:
    """Extract a triangular surface using marching cubes; optionally Taubin-free Laplacian smoothing."""
    if smoothing_iterations<0 or smoothing_iterations>100: raise PipelineError("smoothing_iterations must be between 0 and 100")
    try:
        from skimage.measure import marching_cubes
    except ImportError as exc: raise RuntimeError("scikit-image is optional; install scikit-image for surface extraction") from exc
    vol=np.asarray(hull.occupied,dtype=np.uint8)
    if vol.ndim!=3 or min(vol.shape)<2 or not vol.any() or vol.all(): raise PipelineError("Hull must be a non-empty 3D volume with both occupied and empty cells")
    spacing=tuple((np.asarray(hull.bounds[1])-np.asarray(hull.bounds[0]))/np.asarray(vol.shape))
    verts,faces,normals,_=marching_cubes(vol,level=.5,spacing=spacing)
    verts+=np.asarray(hull.bounds[0]); normals=normals.astype(float)
    if smoothing_iterations:
        adjacency=[set() for _ in verts]
        for tri in faces:
            for a,b in ((tri[0],tri[1]),(tri[1],tri[2]),(tri[2],tri[0])): adjacency[int(a)].add(int(b)); adjacency[int(b)].add(int(a))
        for _ in range(smoothing_iterations):
            updated=verts.copy()
            for i,neigh in enumerate(adjacency):
                if neigh: updated[i]=.5*verts[i]+.5*np.mean(verts[list(neigh)],axis=0)
            verts=updated
        # Recompute normals from face area vectors.
        normals=np.zeros_like(verts)
        for tri in faces:
            a,b,c=tri; nn=np.cross(verts[b]-verts[a],verts[c]-verts[a]); normals[[a,b,c]]+=nn
        n=np.linalg.norm(normals,axis=1); normals/=np.maximum(n[:,None],1e-12)
    return Mesh(verts.astype(np.float32),faces.astype(np.int32),normals.astype(np.float32))


def project_vertex_colors(mesh: Mesh, cameras: Sequence[Camera], images: Sequence[np.ndarray]) -> np.ndarray:
    """Assign each vertex the color from the in-frame camera with best-facing normal.

    Surface normals and camera poses must use the same world frame; only front-facing
    observations are eligible. Colors are returned as uint8 RGB; no texture synthesis.
    """
    if len(cameras)!=len(images) or not cameras: raise PipelineError("Provide paired camera/image views")
    v=np.asarray(mesh.vertices,float); n=np.asarray(mesh.normals,float)
    if v.ndim!=2 or v.shape[1]!=3 or n.shape!=v.shape: raise PipelineError("Mesh vertices and normals must have shape (N,3)")
    best=np.full(len(v),-np.inf); colors=np.zeros((len(v),3),np.uint8)
    for c,image in zip(cameras,images):
        im=np.asarray(image)
        if im.shape[:2]!=(c.height,c.width) or im.ndim!=3 or im.shape[2]<3: raise PipelineError("Color image dimensions/channels must match camera")
        cam_pts=(c.R@v.T+c.t[:,None]); z=cam_pts[2]
        uv=c.K@cam_pts; u=np.rint(uv[0]/np.where(abs(z)>1e-12,z,1)).astype(int); y=np.rint(uv[1]/np.where(abs(z)>1e-12,z,1)).astype(int)
        center=-(c.R.T@c.t); toward=center[None,:]-v; toward/=np.maximum(np.linalg.norm(toward,axis=1)[:,None],1e-12)
        facing=np.sum(n*toward,axis=1)
        valid=(z>1e-8)&(u>=0)&(u<c.width)&(y>=0)&(y<c.height)&(facing>0)&(facing>best)
        ids=np.flatnonzero(valid); colors[ids]=im[y[ids],u[ids],:3][:,::-1]; best[ids]=facing[ids]
    if np.any(best==-np.inf): raise PipelineError(f"No front-facing source view covers {int(np.sum(best==-np.inf))} mesh vertices")
    return colors


def bake_texture_atlas(mesh: Mesh, cameras: Sequence[Camera], images: Sequence[np.ndarray], *, tile_size: int=16, max_texture_size: int=4096) -> tuple[np.ndarray,np.ndarray]:
    """Bake source-photo colors into a bounded per-triangle UV atlas.

    Each triangle receives a dedicated UV tile. Its texels are projected into the
    best front-facing input view. This simple atlas avoids a heavyweight unwrap
    dependency, at the cost of seams and a modest effective texture resolution.
    """
    if len(cameras)!=len(images) or not cameras: raise PipelineError("Provide paired camera/image views")
    if tile_size<8 or max_texture_size<tile_size: raise PipelineError("tile_size must be >=8 and fit within max_texture_size")
    vertices=np.asarray(mesh.vertices,float); faces=np.asarray(mesh.faces,int); normals=np.asarray(mesh.normals,float)
    if vertices.ndim!=2 or vertices.shape[1]!=3 or faces.ndim!=2 or faces.shape[1]!=3 or faces.size==0 or faces.min()<0 or faces.max()>=len(vertices): raise PipelineError("Mesh must contain valid triangular faces")
    if normals.shape!=vertices.shape or not np.isfinite(vertices).all() or not np.isfinite(normals).all(): raise PipelineError("Mesh vertices/normals must be finite (N,3) arrays")
    for camera,image in zip(cameras,images):
        if np.asarray(image).shape[:2]!=(camera.height,camera.width) or np.asarray(image).ndim!=3 or np.asarray(image).shape[2]<3: raise PipelineError("Color image dimensions/channels must match camera")
    count=len(faces); grid=math.ceil(math.sqrt(count)); size=grid*tile_size
    if size>max_texture_size: raise PipelineError(f"Texture atlas would be {size}px; reduce mesh faces or raise the {max_texture_size}px limit")
    atlas=np.zeros((size,size,3),dtype=np.uint8); uv=np.zeros((count*3,2),dtype=np.float32)
    pad=1; extent=tile_size-1-2*pad
    tri_pixels=np.array([[pad,pad],[tile_size-pad-1,pad],[tile_size/2,pad+extent]],dtype=float)
    a,b,c=tri_pixels; denom=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    ys,xs=np.mgrid[pad:tile_size-pad,pad:tile_size-pad]; px=xs.ravel().astype(float); py=ys.ravel().astype(float)
    w0=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(py-c[1]))/denom
    w1=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(py-c[1]))/denom
    w2=1-w0-w1; inside=(w0>=-1e-6)&(w1>=-1e-6)&(w2>=-1e-6)
    bary=np.column_stack((w0[inside],w1[inside],w2[inside]))
    for face_index,face in enumerate(faces):
        tri=vertices[face]; center=tri.mean(axis=0); normal=normals[face].mean(axis=0); normal/=max(np.linalg.norm(normal),1e-12)
        selected=None; best=-np.inf; center_pixel=None
        for camera,image in zip(cameras,images):
            center_cam=camera.R@center+camera.t
            if center_cam[2]<=1e-8: continue
            projected=camera.K@center_cam; x=int(np.rint(projected[0]/projected[2])); y=int(np.rint(projected[1]/projected[2]))
            if not (0<=x<camera.width and 0<=y<camera.height): continue
            camera_center=-(camera.R.T@camera.t); toward=camera_center-center; toward/=max(np.linalg.norm(toward),1e-12)
            facing=float(np.dot(normal,toward))
            if facing>best:
                best=facing; selected=(camera,image); center_pixel=(x,y)
        if selected is None or best<=0: raise PipelineError(f"No front-facing source view covers face {face_index}")
        camera,image=selected; world=bary@tri; cam_pts=camera.R@world.T+camera.t[:,None]; depth=cam_pts[2]
        projected=camera.K@cam_pts; sx=np.rint(projected[0]/np.where(depth>1e-8,depth,1)).astype(int); sy=np.rint(projected[1]/np.where(depth>1e-8,depth,1)).astype(int)
        valid=(depth>1e-8)&(sx>=0)&(sx<camera.width)&(sy>=0)&(sy<camera.height)
        fallback=image[center_pixel[1],center_pixel[0],:3][::-1]
        rgb=np.tile(fallback,(len(bary),1)); rgb[valid]=image[sy[valid],sx[valid],:3][:,::-1]
        row,col=divmod(face_index,grid); atlas_y=row*tile_size; atlas_x=col*tile_size
        atlas[atlas_y:atlas_y+tile_size,atlas_x:atlas_x+tile_size]=fallback
        atlas[atlas_y+ys.ravel()[inside],atlas_x+xs.ravel()[inside]]=rgb
        corners=np.column_stack(((atlas_x+tri_pixels[:,0])/(size-1),1-(atlas_y+tri_pixels[:,1])/(size-1)))
        uv[face_index*3:face_index*3+3]=corners
    return uv,atlas


def export_mesh_glb(mesh: Mesh, output_path: str | Path) -> Path:
    """Export static geometry as GLB with a baked UV texture or vertex-color fallback."""
    try: import trimesh
    except ImportError as exc: raise RuntimeError("trimesh is optional; install trimesh for GLB export") from exc
    vertices=np.asarray(mesh.vertices,float); faces=np.asarray(mesh.faces)
    if vertices.ndim!=2 or vertices.shape[1]!=3 or faces.ndim!=2 or faces.shape[1]!=3 or not np.isfinite(vertices).all() or faces.size==0 or faces.min()<0 or faces.max()>=len(vertices): raise PipelineError("Mesh must have finite (N,3) vertices and valid triangular faces")
    if mesh.uv is not None or mesh.texture is not None:
        uv=np.asarray(mesh.uv,float) if mesh.uv is not None else None
        texture=np.asarray(mesh.texture) if mesh.texture is not None else None
        if uv is None or texture is None or uv.shape!=(len(faces)*3,2) or texture.ndim!=3 or texture.shape[2]!=3 or not np.isfinite(uv).all(): raise PipelineError("Texture export requires finite per-face-corner UVs and an RGB atlas")
        # Per-face UV tiles require split vertices at every triangle seam.
        board_vertices=vertices[faces].reshape(-1,3)
        gltf_vertices=np.column_stack((board_vertices[:,0],board_vertices[:,2],-board_vertices[:,1]))
        obj=trimesh.Trimesh(vertices=gltf_vertices,faces=np.arange(len(gltf_vertices)).reshape(-1,3),process=False)
        from PIL import Image
        from trimesh.visual.material import PBRMaterial
        from trimesh.visual.texture import TextureVisuals
        material=PBRMaterial(name="Photo projection",baseColorTexture=Image.fromarray(np.clip(texture,0,255).astype(np.uint8)),metallicFactor=0.,roughnessFactor=.9)
        obj.visual=TextureVisuals(uv=uv,material=material)
    else:
        # Board coordinates use +Z as up; glTF/Three.js uses +Y as up.
        gltf_vertices=np.column_stack((vertices[:,0],vertices[:,2],-vertices[:,1]))
        obj=trimesh.Trimesh(vertices=gltf_vertices,faces=faces,process=False)
    if mesh.colors is not None and mesh.uv is None:
        col=np.asarray(mesh.colors)
        if col.shape!=(len(vertices),3) or not np.isfinite(col).all(): raise PipelineError("Vertex colors must have shape (N,3)")
        obj.visual.vertex_colors=np.column_stack([np.clip(col,0,255).astype(np.uint8),np.full(len(col),255,np.uint8)])
    path=Path(output_path)
    if path.suffix.lower()!=".glb": raise PipelineError("Output path must use .glb extension")
    path.parent.mkdir(parents=True,exist_ok=True); obj.export(str(path),file_type="glb"); return path
