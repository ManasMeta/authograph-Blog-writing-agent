# Blog Writer Agent (LangGraph + Streamlit)

An agentic technical blog writing system powered by **LangGraph** and **Streamlit**. It plans, researches, drafts, and compiles complete technical articles with a built-in **Human-in-the-Loop (HITL)** plan approval workflow.

## ✨ Features

* **Intelligent Routing**: Determines if a topic is evergreen (closed-book planning) or requires real-time facts/examples (hybrid or open-book search).
* **Multi-Query Web Research**: Auto-generates search queries and retrieves targeted technical resources via Tavily.
* **Orchestrator Outline Planning**: Generates detailed section-by-section plans with word counts, goals, and constraints.
* **Human-in-the-Loop (HITL) approval**: Automatically pauses execution after the planning phase. Review the plan in the UI and click **[Approve & Write Blog]** to continue, or **[Regenerate Plan]** to try a different outline.
* **Map-Reduce Parallel Drafting**: Spawns concurrent worker nodes for each planned section to draft markdown details using LLM prompting.
* **Graceful Reductions & Markdown Compilation**: Combines all sections in order and outputs the final draft.
* **Image Generation (Optional)**: If the `GENERATE_IMAGES = True` flag is enabled in [backend.py](file:///c:/Users/Lenovo%20Thinkpad%20T14/Desktop/blog-writer-agent/backend.py), the reducer will automatically plan diagrams, insert placeholders, and generate them using the Gemini Imagen API.
* **Past Blog Archive**: Sidebar allows loading and reviewing previously generated markdown drafts directly in the UI.

---

## 🛠️ Installation & Setup

### 1. Clone & Navigate
Ensure you are in the project folder:
```powershell
cd blog-writer-agent
```

### 2. Configure Your Virtual Environment
Activate the pre-configured virtual environment containing all required packages:
```powershell
.\venv\Scripts\Activate.ps1
```
*(If script execution is blocked by PowerShell policy, run: `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process` first).*

### 3. Setup Credentials (`.env`)
Create or edit your `.env` file in the root directory and add the following keys:
```env
GROQ_API_KEY=gsk_your_groq_api_key_here
TAVILY_API_KEY=tvly-your_tavily_api_key_here

# Optional: LangSmith Tracing
LANGCHAIN_TRACING_V2=true
LANGCHAIN_API_KEY=lsv2_your_langsmith_api_key_here
LANGCHAIN_PROJECT=authograph-Blog-writing-agent
```

---

## 🚀 Running the Application

Start the interactive Streamlit dashboard:
```powershell
streamlit run frontend.py
```

### How to use:
1. Enter your desired **Topic** in the sidebar.
2. Select the **As-of date** (used for recency filtering on research results).
3. Click **🚀 Generate Blog**.
4. The agent will run through the Router, Research, and Orchestrator stages, and then pause.
5. Go to the **🧩 Plan** and **🔎 Evidence** tabs to inspect what the agent found.
6. Click **✅ Approve & Write Blog** to launch the writers, or **🔄 Regenerate Plan** to rebuild.
7. Once finished, download the compiled Markdown file or the complete `.zip` bundle (including any generated diagram images) under the **📝 Markdown Preview** tab.

---

## 📁 File Structure

* [backend.py]: Defines the LangGraph architecture, node schemas, states, and model definitions.
* [frontend.py]: Interactive Streamlit UI and dashboard integration.
* [hitl.py]: Checkpoint helpers used for pausing and resuming state.
* [quick_test.py]: Sandbox script for validating Groq client structured outputs.
* [requirements.txt]: Declared Python package dependencies.
* [visualize_graph.ipynb]: Jupyter notebook to render and inspect the system graph structure.
