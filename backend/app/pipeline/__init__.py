"""Standalone classical capture-to-static-mesh pipeline."""
from .reconstruction import (
    Camera, Hull, Mesh, PipelineError, PoseResult, SegmentationResult,
    bake_texture_atlas, carve_visual_hull, detect_board_pose, export_mesh_glb,
    extract_silhouette, extract_surface, generate_marker_board_pdf,
    project_vertex_colors,
)

__all__ = [
    "Camera", "Hull", "Mesh", "PipelineError", "PoseResult", "SegmentationResult",
    "bake_texture_atlas", "carve_visual_hull", "detect_board_pose", "export_mesh_glb",
    "extract_silhouette", "extract_surface", "generate_marker_board_pdf",
    "project_vertex_colors",
]
