# Blog Writer Agent (LangGraph + FastAPI + Custom Web UI)

An agentic technical blog writing system powered by **LangGraph**, **FastAPI**, and a custom **HTML5/CSS3/JS Web UI**. It plans, researches, drafts, and compiles complete technical articles with a built-in **Human-in-the-Loop (HITL)** plan approval & interactive editing workflow.

## ✨ Features

* **No Streamlit Dependency**: Runs as a standalone, high-performance FastAPI web application with a sleek, responsive glassmorphic dark UI dashboard.
* **Intelligent Routing**: Determines if a topic is evergreen (closed-book planning) or requires real-time facts/examples (hybrid or open-book search).
* **Multi-Query Web Research**: Auto-generates search queries and retrieves targeted technical resources via Tavily.
* **Orchestrator Outline Planning**: Generates detailed section-by-section plans with word counts, goals, and constraints.
* **Interactive Plan Editor**: Review and edit metadata (title, audience, tone, type) and inline section titles/target word counts before approving drafting.
* **Human-in-the-Loop (HITL) approval**: Automatically pauses execution after the planning phase. Click **[Approve & Write Blog]** to resume, or **[Regenerate Plan]** to rebuild.
* **Map-Reduce Parallel Drafting**: Spawns concurrent worker nodes for each planned section to draft markdown details using LLM prompting.
* **Client-Side Markdown Preview**: Rendered with syntax highlighting, statistics (~words, reading time), and downloadable `.md` or `.zip` archives.
* **Dynamic Image & Diagram Generation**: Opt-in to diagram generation directly from the UI. The graph uses Google's Gemini API to create custom visual aids mapped to specific placeholders within the drafted article.
* **Past Blog Archive**: Sidebar gallery allows loading and reviewing previously generated markdown drafts directly in the Web UI.

---

## 🧰 Tech Stack

* **Backend & API**: FastAPI, Python
* **AI Orchestration**: LangGraph, LangChain
* **Language Models**: Groq (Llama-3.3-70b-versatile) for text generation and routing
* **Image Generation**: Google GenAI (Gemini-2.5-Flash) for Markdown diagrams
* **Web Search / RAG**: Tavily Search API
* **Frontend UI**: Vanilla HTML5, CSS3 (Glassmorphic Dark Theme), and JavaScript (ES6)

---

## 🛠️ Installation & Setup

### 1. Clone & Navigate
Ensure you are in the project folder:
```powershell
cd blog-writer-agent
```

### 2. Configure Your Virtual Environment
Activate the virtual environment containing all required packages:
```powershell
.\venv\Scripts\Activate.ps1
```

### 3. Setup Credentials (`.env`)
Create or edit your `.env` file in the root directory and add your API keys:
```env
GROQ_API_KEY=gsk_your_groq_api_key_here
TAVILY_API_KEY=tvly-your_tavily_api_key_here
GOOGLE_API_KEY=AIzaSy_your_google_api_key_here # Required if you use the 'Generate Diagrams' UI option

# Optional: LangSmith Tracing
LANGCHAIN_TRACING_V2=true
LANGCHAIN_API_KEY=lsv2_your_langsmith_api_key_here
LANGCHAIN_PROJECT=authograph-Blog-writing-agent
```

---

## 🚀 Running the Application

Start the FastAPI Web Dashboard:
```powershell
.\venv\Scripts\python.exe app.py
```

Then open your browser and navigate to:
👉 **[http://localhost:8000](http://localhost:8000)**

---

## 📁 File Structure

* [app.py](file:///c:/Users/Lenovo%20Thinkpad%20T14/Desktop/blog-writer-agent/app.py): FastAPI web server backend providing REST endpoints & state handling.
* [static/index.html](file:///c:/Users/Lenovo%20Thinkpad%20T14/Desktop/blog-writer-agent/static/index.html): HTML5 single-page application dashboard.
* [static/style.css](file:///c:/Users/Lenovo%20Thinkpad%20T14/Desktop/blog-writer-agent/static/style.css): Custom glassmorphic dark theme system.
* [static/app.js](file:///c:/Users/Lenovo%20Thinkpad%20T14/Desktop/blog-writer-agent/static/app.js): Application logic for live state polling, interactive editing, and markdown rendering.
* [backend.py](file:///c:/Users/Lenovo%20Thinkpad%20T14/Desktop/blog-writer-agent/backend.py): Defines the LangGraph state machine, nodes, schemas, and model definitions.
* [hitl.py](file:///c:/Users/Lenovo%20Thinkpad%20T14/Desktop/blog-writer-agent/hitl.py): Checkpoint helpers used for state inspection.
