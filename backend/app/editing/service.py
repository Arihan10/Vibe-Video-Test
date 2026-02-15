"""
Editing service - orchestrates the video editing pipeline.

Takes sequence results, converts to editor format, and calls Claude Opus 4.5
for intelligent editing decisions.

Usage:
    from app.editing.service import edit_sequence
    result = await edit_sequence(sequence_result, anthropic_key)
"""
from __future__ import annotations

from typing import BinaryIO

from fastapi.concurrency import run_in_threadpool

from app.sequencing.models import SequenceResult
from app.sequencing.service import analyze_sequence
from .converter import convert_sequence_to_editor_input
from .claude import edit_with_claude, refine_with_claude, ClaudeEditingError
from .models import EditResult, RefineRequest, SequencingResult

__all__ = ["edit_sequence", "edit_clips", "refine_edit", "EditingError", "EditResult", "RefineRequest"]


class EditingError(RuntimeError):
    """Raised when editing fails."""
    pass


async def edit_sequence(
    sequence_result: SequenceResult,
    *,
    anthropic_api_key: str,
) -> EditResult:
    """
    Edit a sequence of analyzed clips.
    
    Args:
        sequence_result: Result from analyze_sequence
        anthropic_api_key: Anthropic API key for Claude
    
    Returns:
        EditResult with sequencing (Claude's decisions) and metadata (raw SequenceResult)
    
    Raises:
        EditingError: If editing fails
    """
    # Convert sequence result to editor input format for Claude
    editor_input = convert_sequence_to_editor_input(sequence_result)
    
    if not editor_input.clips:
        raise EditingError("No successfully analyzed clips to edit")
    
    # Call Claude for editing decisions
    try:
        sequencing_result = await run_in_threadpool(
            edit_with_claude,
            anthropic_api_key,
            editor_input,
        )
        # Return combined result with sequencing and raw metadata
        return EditResult(
            sequencing=sequencing_result,
            metadata=sequence_result.model_dump(),
        )
    except ClaudeEditingError as e:
        raise EditingError(f"Claude editing failed: {e}")


async def edit_clips(
    clips: list[tuple[str, BinaryIO, str]],
    *,
    assemblyai_api_key: str,
    gemini_api_key: str,
    anthropic_api_key: str,
    max_concurrent: int | None = None,
) -> EditResult:
    """
    Full pipeline: analyze clips and then edit them.
    
    Args:
        clips: List of (clip_id, file_obj, filename) tuples
        assemblyai_api_key: AssemblyAI API key
        gemini_api_key: Google Gemini API key
        anthropic_api_key: Anthropic API key
        max_concurrent: Max concurrent analyses
    
    Returns:
        EditResult with sequencing and metadata
    
    Raises:
        EditingError: If any step fails
    """
    # Step 1: Analyze all clips in parallel
    sequence_result = await analyze_sequence(
        clips,
        assemblyai_api_key=assemblyai_api_key,
        gemini_api_key=gemini_api_key,
        max_concurrent=max_concurrent,
    )
    
    if sequence_result.successful == 0:
        raise EditingError("All clip analyses failed")
    
    # Step 2: Edit the sequence
    return await edit_sequence(
        sequence_result,
        anthropic_api_key=anthropic_api_key,
    )


async def refine_edit(
    refine_request: RefineRequest,
    *,
    anthropic_api_key: str,
) -> EditResult:
    """
    Refine an existing edit based on user feedback.
    
    Continues the conversation with Claude, providing the original clip data,
    the previous editing decisions, and the user's refinement request.
    
    Args:
        refine_request: Contains sequencing, metadata, and user_request
        anthropic_api_key: Anthropic API key for Claude
    
    Returns:
        EditResult with updated sequencing and same metadata
    
    Raises:
        EditingError: If refinement fails
    """
    # Convert metadata back to SequenceResult for the converter
    sequence_result = SequenceResult(**refine_request.metadata)
    
    # Convert to editor input format
    editor_input = convert_sequence_to_editor_input(sequence_result)
    
    if not editor_input.clips:
        raise EditingError("No clips in metadata")
    
    # Call Claude with conversation history
    try:
        new_sequencing = await run_in_threadpool(
            refine_with_claude,
            anthropic_api_key,
            editor_input,
            refine_request.sequencing,
            refine_request.user_request,
        )
        # Return updated result with same metadata
        return EditResult(
            sequencing=new_sequencing,
            metadata=refine_request.metadata,
        )
    except ClaudeEditingError as e:
        raise EditingError(f"Claude refinement failed: {e}")
