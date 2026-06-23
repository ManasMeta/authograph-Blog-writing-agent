from typing import Any, Dict, Optional, Tuple
from langgraph.checkpoint.memory import MemorySaver

def get_state(app: Any, thread_id: str) -> Any:
    """
    Retrieves the current state snapshot for the given thread_id.
    """
    config = {"configurable": {"thread_id": thread_id}}
    return app.get_state(config)

def get_state_values(app: Any, thread_id: str) -> Dict[str, Any]:
    """
    Retrieves the values dictionary from the current state snapshot.
    """
    snapshot = get_state(app, thread_id)
    return snapshot.values if snapshot else {}

def is_paused_for_approval(app: Any, thread_id: str) -> bool:
    """
    Returns True if the graph is paused at the interrupt point before the workers.
    """
    snapshot = get_state(app, thread_id)
    if not snapshot:
        return False
    # Next nodes contain 'worker' (or it is waiting for an update/input)
    return "worker" in snapshot.next
