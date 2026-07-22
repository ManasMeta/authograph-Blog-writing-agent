# Blog Writer Agent Architecture Graph

Here is the complete visual graph of your application's architecture, showing how the frontend UI interacts with the FastAPI backend, and how the LangGraph state machine handles routing, human-in-the-loop pausing, and parallel map-reduce drafting!

```mermaid
stateDiagram-v2
    direction TB
    
    %% Frontend Interaction
    [*] --> UI_Generate_Click: User clicks "Generate Blog"
    UI_Generate_Click --> API_Generate: POST /api/generate
    
    %% Phase 1: Planning
    state "Phase 1: Planning (LangGraph)" as Phase1 {
        API_Generate --> router_node
        
        state route_decision <<choice>>
        router_node --> route_decision: Decides Mode
        
        route_decision --> research_node: needs_research = True\n(Hybrid / Open Book)
        route_decision --> orchestrator_node: needs_research = False\n(Closed Book)
        
        research_node --> orchestrator_node: Tavily Web Scrape
        
        orchestrator_node --> HITL_Interrupt: Creates Plan\ninterrupt_before=["worker"]
    }
    
    %% Phase 2: HITL
    HITL_Interrupt --> UI_Paused: API polling detects pause
    
    state "Phase 2: Human-in-the-Loop" as Phase2 {
        UI_Paused --> UI_Edit_Plan: User edits target words / sections
        UI_Edit_Plan --> API_Approve: Click "Approve & Write Blog"\nPOST /api/approve
    }
    
    %% Phase 3: Parallel Execution & Reducer
    state "Phase 3: Map-Reduce Drafting (LangGraph)" as Phase3 {
        API_Approve --> fanout_edge: Graph Resumes
        
        state fanout_edge <<fork>>
        fanout_edge --> worker_node_1: Section 1
        fanout_edge --> worker_node_2: Section 2
        fanout_edge --> worker_node_N: Section N
        
        state "Reducer Subgraph" as Reducer {
            worker_node_1 --> merge_content
            worker_node_2 --> merge_content
            worker_node_N --> merge_content
            
            merge_content --> decide_images: Check UI Flag
            decide_images --> generate_and_place_images: Gemini API (if requested)
        }
    }
    
    generate_and_place_images --> [*]: Status = Complete\nSaved to .md file
```
