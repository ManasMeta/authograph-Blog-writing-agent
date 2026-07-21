from __future__ import annotations

import json
import os
import re
import uuid
import zipfile
import threading
from datetime import date
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, Optional, List, Tuple

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.responses import HTMLResponse, FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Import compiled LangGraph app & schemas
from backend import app as graph_app, Plan, Task
from hitl import is_paused_for_approval, get_state_values


# -----------------------------
# FastAPI App Setup
# -----------------------------
api = FastAPI(title="Blog Writer Agent Server", version="2.0")

# Mount static directory for frontend assets and images
STATIC_DIR = Path(__file__).parent / "static"
STATIC_DIR.mkdir(exist_ok=True)
IMAGES_DIR = Path(__file__).parent / "images"
IMAGES_DIR.mkdir(exist_ok=True)

api.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
api.mount("/images", StaticFiles(directory=str(IMAGES_DIR)), name="images")


# -----------------------------
# In-Memory Session Storage
# -----------------------------
SESSIONS: Dict[str, Dict[str, Any]] = {}


def get_session(thread_id: str) -> Dict[str, Any]:
    if thread_id not in SESSIONS:
        SESSIONS[thread_id] = {
            "thread_id": thread_id,
            "run_state": "idle",  # idle, running_planner, paused_for_approval, running_workers, complete, error
            "inputs": None,
            "current_state": {},
            "last_out": None,
            "logs": [],
        }
    return SESSIONS[thread_id]


def log_event(thread_id: str, msg: str):
    sess = get_session(thread_id)
    sess["logs"].append(msg)


def safe_slug(title: str) -> str:
    s = title.strip().lower()
    s = re.sub(r"[^a-z0-9 _-]+", "", s)
    s = re.sub(r"\s+", "_", s).strip("_")
    return s or "blog"


def bundle_zip(md_text: str, md_filename: str, images_dir: Path) -> bytes:
    buf = BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr(md_filename, md_text.encode("utf-8"))
        if images_dir.exists() and images_dir.is_dir():
            for p in images_dir.rglob("*"):
                if p.is_file():
                    z.write(p, arcname=f"images/{p.name}")
    return buf.getvalue()


# -----------------------------
# Background Graph Runner
# -----------------------------
def run_graph_thread(thread_id: str, inputs: Optional[Dict[str, Any]], mode: str = "initial"):
    sess = get_session(thread_id)
    config = {"configurable": {"thread_id": thread_id}}

    if mode == "initial" or mode == "regenerate":
        sess["run_state"] = "running_planner"
        log_event(thread_id, f"🚀 Started graph execution ({mode})")
    else:
        sess["run_state"] = "running_workers"
        log_event(thread_id, "🚀 Resumed graph execution for drafting & reduction")

    try:
        last_node = None
        for step in graph_app.stream(inputs, config=config, stream_mode="updates"):
            node_name = None
            if isinstance(step, dict) and len(step) == 1 and isinstance(next(iter(step.values())), dict):
                node_name = next(iter(step.keys()))
                payload = next(iter(step.values()))
                sess["current_state"].update(payload)

            if node_name and node_name != last_node:
                log_event(thread_id, f"➡️ Active Node: {node_name}")
                last_node = node_name

            log_event(thread_id, f"[update] {json.dumps(step, default=str)[:300]}")

        # Get final state snapshot
        state_snap = graph_app.get_state(config)
        sess["current_state"].update(state_snap.values or {})
        sess["last_out"] = state_snap.values or {}

        if is_paused_for_approval(graph_app, thread_id):
            sess["run_state"] = "paused_for_approval"
            log_event(thread_id, "⏸️ Graph paused for Human-in-the-Loop plan approval.")
        else:
            sess["run_state"] = "complete"
            log_event(thread_id, "🎉 Graph execution completed successfully.")

    except Exception as e:
        sess["run_state"] = "error"
        log_event(thread_id, f"❌ Execution error: {e}")


# -----------------------------
# Request / Response Schemas
# -----------------------------
class GenerateRequest(BaseModel):
    topic: str
    as_of: Optional[str] = None
    generate_images: bool = False


class ApproveRequest(BaseModel):
    blog_title: Optional[str] = None
    audience: Optional[str] = None
    tone: Optional[str] = None
    blog_kind: Optional[str] = None
    tasks: Optional[List[Dict[str, Any]]] = None


# -----------------------------
# REST API Endpoints
# -----------------------------
@api.get("/", response_class=HTMLResponse)
def read_root():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="index.html not found in static/")
    return index_file.read_text(encoding="utf-8")


@api.post("/api/generate")
def api_generate(req: GenerateRequest, background_tasks: BackgroundTasks):
    topic = req.topic.strip()
    if not topic:
        raise HTTPException(status_code=400, detail="Topic cannot be empty")

    thread_id = str(uuid.uuid4())
    as_of_date = req.as_of or date.today().isoformat()

    inputs = {
        "topic": topic,
        "mode": "",
        "needs_research": False,
        "queries": [],
        "evidence": [],
        "plan": None,
        "as_of": as_of_date,
        "recency_days": 7,
        "sections": [],
        "merged_md": "",
        "md_with_placeholders": "",
        "image_specs": [],
        "final": "",
        "generate_images": req.generate_images,
    }

    sess = get_session(thread_id)
    sess["inputs"] = inputs

    background_tasks.add_task(run_graph_thread, thread_id, inputs, "initial")

    return {"thread_id": thread_id, "status": "started"}


@api.get("/api/state/{thread_id}")
def api_get_state(thread_id: str):
    sess = get_session(thread_id)
    cur = sess.get("current_state", {})
    out = sess.get("last_out") or cur

    plan_obj = out.get("plan")
    plan_dict = None
    if plan_obj:
        if hasattr(plan_obj, "model_dump"):
            plan_dict = plan_obj.model_dump()
        elif isinstance(plan_obj, dict):
            plan_dict = plan_obj

    evidence = [e.model_dump() if hasattr(e, "model_dump") else e for e in out.get("evidence", [])]
    specs = [s.model_dump() if hasattr(s, "model_dump") else s for s in out.get("image_specs", [])]

    return {
        "thread_id": thread_id,
        "run_state": sess.get("run_state", "idle"),
        "is_paused": sess.get("run_state") == "paused_for_approval",
        "mode": out.get("mode", ""),
        "topic": cur.get("topic") or (sess.get("inputs") or {}).get("topic", ""),
        "evidence": evidence,
        "plan": plan_dict,
        "image_specs": specs,
        "final_md": out.get("final", ""),
        "logs": sess.get("logs", [])[-60:],
    }


@api.post("/api/approve/{thread_id}")
def api_approve(thread_id: str, req: Optional[ApproveRequest], background_tasks: BackgroundTasks):
    sess = get_session(thread_id)
    if sess.get("run_state") != "paused_for_approval":
        raise HTTPException(status_code=400, detail="Session is not paused for approval")

    config = {"configurable": {"thread_id": thread_id}}

    # If user submitted edited plan data, update graph state
    if req and req.tasks:
        try:
            cur_plan = (sess.get("last_out") or {}).get("plan")
            orig_tasks = []
            if cur_plan:
                if hasattr(cur_plan, "tasks"):
                    orig_tasks = [t.model_dump() if hasattr(t, "model_dump") else t for t in cur_plan.tasks]
                elif isinstance(cur_plan, dict):
                    orig_tasks = cur_plan.get("tasks", [])

            task_models = []
            for idx, r in enumerate(req.tasks):
                t_id = int(r.get("id", idx + 1))
                orig_item = orig_tasks[idx] if idx < len(orig_tasks) else {}
                orig_bullets = orig_item.get("bullets") or [
                    "Explain fundamental concepts clearly.",
                    "Include implementation or architectural details.",
                    "Summarize key takeaway for readers.",
                ]
                orig_tags = orig_item.get("tags") or []
                orig_goal = orig_item.get("goal") or f"Cover {r.get('title', '')}"

                task_models.append(
                    Task(
                        id=t_id,
                        title=str(r.get("title", f"Section {t_id}")),
                        goal=orig_goal,
                        bullets=orig_bullets,
                        target_words=int(r.get("target_words", 300)),
                        tags=orig_tags,
                        requires_research=bool(r.get("requires_research", False)),
                        requires_citations=bool(r.get("requires_citations", False)),
                        requires_code=bool(r.get("requires_code", False)),
                    )
                )

            new_plan = Plan(
                blog_title=req.blog_title or "Untitled Blog",
                audience=req.audience or "Technical Readers",
                tone=req.tone or "Informative & Professional",
                blog_kind=req.blog_kind or "explainer",
                constraints=[],
                tasks=task_models,
            )

            graph_app.update_state(config, {"plan": new_plan})
            log_event(thread_id, "✅ Plan outline updated from interactive user edits")
        except Exception as e:
            log_event(thread_id, f"⚠️ Plan update warning: {e}")

    background_tasks.add_task(run_graph_thread, thread_id, None, "resume")

    return {"status": "resumed"}


@api.post("/api/regenerate/{thread_id}")
def api_regenerate(thread_id: str, background_tasks: BackgroundTasks):
    sess = get_session(thread_id)
    inputs = sess.get("inputs")
    if not inputs:
        raise HTTPException(status_code=400, detail="No inputs found to regenerate")

    new_thread_id = str(uuid.uuid4())
    new_sess = get_session(new_thread_id)
    new_sess["inputs"] = inputs

    background_tasks.add_task(run_graph_thread, new_thread_id, inputs, "regenerate")

    return {"thread_id": new_thread_id, "status": "regenerating"}


@api.get("/api/past-blogs")
def api_past_blogs():
    cwd = Path(".")
    files = [p for p in cwd.glob("*.md") if p.is_file() and p.name != "readme.md"]
    files.sort(key=lambda p: p.stat().st_mtime, reverse=True)

    res = []
    for p in files[:50]:
        content = p.read_text(encoding="utf-8", errors="replace")
        title = p.stem
        for line in content.splitlines():
            if line.startswith("# "):
                title = line[2:].strip()
                break
        res.append({"filename": p.name, "title": title, "mtime": p.stat().st_mtime})
    return res


@api.get("/api/past-blogs/{filename}")
def api_get_past_blog(filename: str):
    p = Path(filename).resolve()
    if not p.exists() or not p.is_file() or p.suffix.lower() != ".md":
        raise HTTPException(status_code=404, detail="File not found")
    content = p.read_text(encoding="utf-8", errors="replace")
    title = p.stem
    for line in content.splitlines():
        if line.startswith("# "):
            title = line[2:].strip()
            break
    return {"filename": p.name, "title": title, "content": content}


@api.get("/api/download/md/{thread_id_or_filename}")
def download_md(thread_id_or_filename: str):
    if thread_id_or_filename.endswith(".md"):
        p = Path(thread_id_or_filename).resolve()
        if not p.exists():
            raise HTTPException(status_code=404, detail="Markdown file not found")
        return FileResponse(path=str(p), media_type="text/markdown", filename=p.name)

    sess = SESSIONS.get(thread_id_or_filename)
    if not sess or not sess.get("last_out", {}).get("final"):
        raise HTTPException(status_code=404, detail="No markdown content found for thread")

    final_md = sess["last_out"]["final"]
    plan = sess["last_out"].get("plan")
    title = getattr(plan, "blog_title", None) if plan else "blog"
    fname = f"{safe_slug(str(title))}.md"

    return Response(
        content=final_md.encode("utf-8"),
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@api.get("/api/download/bundle/{thread_id_or_filename}")
def download_bundle(thread_id_or_filename: str):
    final_md = ""
    title = "blog"

    if thread_id_or_filename.endswith(".md"):
        p = Path(thread_id_or_filename).resolve()
        if not p.exists():
            raise HTTPException(status_code=404, detail="Markdown file not found")
        final_md = p.read_text(encoding="utf-8", errors="replace")
        title = p.stem
    else:
        sess = SESSIONS.get(thread_id_or_filename)
        if not sess or not sess.get("last_out", {}).get("final"):
            raise HTTPException(status_code=404, detail="No markdown content found for thread")
        final_md = sess["last_out"]["final"]
        plan = sess["last_out"].get("plan")
        if plan:
            title = getattr(plan, "blog_title", "blog") if hasattr(plan, "blog_title") else plan.get("blog_title", "blog")

    fname = f"{safe_slug(str(title))}.md"
    zip_bytes = bundle_zip(final_md, fname, IMAGES_DIR)

    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{safe_slug(str(title))}_bundle.zip"'},
    )


if __name__ == "__main__":
    import uvicorn

    print("Launching Blog Writer Agent Server on http://localhost:8000")
    uvicorn.run("app:api", host="0.0.0.0", port=8000, reload=True)
